/* Gợi ý nhãn câu hỏi: nhãn có sẵn (BUILT_IN_LABELS của shared), nhãn mọi key của các loại đơn đang có và trong kho nhãn (SavedKeyLabels), gom nhóm (label-groups.ts),
   tìm nhãn gần giống bằng pg_trgm. Ghi kho nhãn lúc lưu, xóa loại đơn. */
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { BUILT_IN_LABELS, LABEL_SUGGESTIONS_MAX, evidenceKeySlots, normalizeCiteText, type FormSection, type LabelSuggestionsRequest } from '@ulaw/shared';
import { PrismaService } from '../common/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { groupLabels, rankGroups, type GroupedLabel } from './label-groups';

/** Nhãn không còn loại đơn nào dùng thì giữ trong kho bấy nhiêu ngày. */
export const LABEL_KEEP_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Chữ đang gõ: giống từ mức này là gợi ý, đủ để gõ sai một, hai chữ vẫn ra (vd 'diem tih' và 'diem thi': 0,67). */
const TYPED_CLOSENESS = 0.5;

/** Chưa gõ gì, tìm theo nhãn key đang có: phải gần như nằm trọn trong nhau (vd 'Điểm trung bình' và 'Điểm'), để không hiện nhãn chẳng liên quan. */
const OWN_LABEL_CLOSENESS = 0.9;

/** @returns  nhãn trong kho dùng lần cuối trước lúc này là quá hạn */
const keepSince = (): Date => new Date(Date.now() - LABEL_KEEP_DAYS * DAY_MS);

/**
 * List nhãn của từng key trong một phiên bản loại đơn.
 * @param sections  các phần của phiên bản
 * @returns         mỗi key một list nhãn
 */
const keyLabelsOf = (sections: readonly FormSection[]): string[][] =>
  sections
    .flatMap(({ questions }) => questions)
    .flatMap((question) => (question.type === 'info' ? [] : evidenceKeySlots(question)))
    .flatMap(({ key }) => (key ? [key.labels] : []));

@Injectable()
export class LabelSuggestionsService {
  /** @param prisma  kết nối database */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tìm các nhóm nhãn gợi ý cho một key.
   * @param typed   chữ đang gõ; trống thì tìm theo các nhãn key đang có
   * @param labels  các nhãn key đang có; nhóm key đã có đủ thì không gợi ý
   * @returns       các nhóm nhãn, hợp nhất trước; không có gì hợp: []
   */
  async suggest({ typed, labels }: LabelSuggestionsRequest): Promise<string[][]> {
    const isTyping = typed.trim() !== '';
    const searchTexts = (isTyping ? [typed] : labels).map(normalizeCiteText).filter(Boolean);
    if (!searchTexts.length) return [];
    const groups = groupLabels(await this.savedKeyLabels());
    const closeness = await this.closenessTo(searchTexts, groups.flat(), isTyping ? TYPED_CLOSENESS : OWN_LABEL_CLOSENESS);
    return rankGroups(groups, closeness, labels, LABEL_SUGGESTIONS_MAX);
  }

  /**
   * Ghi nhãn vào kho, và dọn nhãn quá hạn. Gọi lúc lưu, xóa loại đơn, trong cùng transaction.
   * @param transaction   transaction đang lưu / xóa loại đơn
   * @param sectionsList  nội dung các phiên bản có nhãn cần ghi: bản vừa lưu, và bản mới nhất trước đó (nhãn bị gỡ thì bắt đầu tính hạn từ lúc này)
   */
  async remember(transaction: Prisma.TransactionClient, sectionsList: readonly FormSection[][]): Promise<void> {
    const lastUsedAt = new Date();
    const labelsById = new Map(
      sectionsList.flatMap(keyLabelsOf).filter((labels) => labels.length).map((labels) => [createHash('sha256').update(JSON.stringify(labels)).digest('hex'), labels]),
    );
    // Ghi theo thứ tự mã: hai người lưu cùng lúc không khóa chéo nhau
    for (const [id, labels] of [...labelsById].sort(([a], [b]) => (a < b ? -1 : 1))) {
      await transaction.savedKeyLabels.upsert({ where: { id }, create: { id, labels, lastUsedAt }, update: { lastUsedAt } });
    }
    await transaction.savedKeyLabels.deleteMany({ where: { lastUsedAt: { lt: keepSince() } } });
  }

  /** @returns  list nhãn của từng key: key đang dùng ở phiên bản mới nhất của mỗi loại đơn (không bao giờ hết hạn), trong kho còn hạn, và nhãn có sẵn */
  private async savedKeyLabels(): Promise<(readonly string[])[]> {
    const latestVersions = await this.prisma.formTypeVersion.findMany({ distinct: ['formTypeId'], orderBy: [{ formTypeId: 'asc' }, { version: 'desc' }], select: { sections: true } });
    const remembered = await this.prisma.savedKeyLabels.findMany({ where: { lastUsedAt: { gte: keepSince() } }, orderBy: { id: 'asc' }, select: { labels: true } });
    return [...latestVersions.flatMap(({ sections }) => keyLabelsOf(sections as unknown as FormSection[])), ...remembered.map(({ labels }) => labels), ...BUILT_IN_LABELS];
  }

  /**
   * Độ giống của từng nhãn với chữ cần tìm. Chữ cần tìm là đầu một từ trong nhãn thì luôn tính là giống, để mới gõ một chữ cái đã có gợi ý.
   * @param searchTexts   các chữ cần tìm, đã chuẩn hóa
   * @param candidates    các nhãn đã lưu
   * @param minCloseness  giống từ mức nào mới lấy
   * @returns             nhãn đã chuẩn hóa → độ giống, cao nhất trong các chữ cần tìm
   */
  private async closenessTo(searchTexts: string[], candidates: GroupedLabel[], minCloseness: number): Promise<Map<string, number>> {
    // word_similarity(a, b): a nằm trong b tới đâu. Lọc thì xét cả hai chiều, để 'Điểm trung bình' ra được 'Điểm';
    // xếp thì xét chữ cần tìm nằm trong nhãn, cộng độ giống cả hai chữ, để nhãn giống trọn vẹn đứng trước
    const rows = await this.prisma.$queryRaw<{ label: string; closeness: number }[]>`
      SELECT label, max(found + similarity(search, label))::float8 / 2 AS closeness
      FROM (
        SELECT label, search, CASE WHEN strpos(' ' || label, ' ' || search) > 0 THEN 1 ELSE word_similarity(search, label) END AS found
        FROM unnest(${candidates.map(({ normalized }) => normalized)}::text[]) AS label
        CROSS JOIN unnest(${searchTexts}::text[]) AS search
      ) AS pairs
      WHERE greatest(found, word_similarity(label, search)) >= ${minCloseness}
      GROUP BY label`;
    return new Map(rows.map(({ label, closeness }) => [label, closeness]));
  }
}
