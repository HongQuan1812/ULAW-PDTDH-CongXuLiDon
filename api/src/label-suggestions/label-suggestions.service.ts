/* Gợi ý nhãn câu hỏi: đọc nhãn mọi key của các loại đơn đã lưu, gom nhóm (label-groups.ts), tìm nhãn gần giống bằng pg_trgm. */
import { Injectable } from '@nestjs/common';
import { LABEL_SUGGESTIONS_MAX, evidenceKeySlots, normalizeCiteText, type FormSection, type LabelSuggestionsRequest } from '@ulaw/shared';
import { PrismaService } from '../common/prisma.service';
import { groupLabels, rankGroups, type GroupedLabel } from './label-groups';

/** Chữ đang gõ: giống từ mức này là gợi ý, đủ để gõ sai một, hai chữ vẫn ra (vd 'diem tih' và 'diem thi': 0,67). */
const TYPED_CLOSENESS = 0.5;

/** Chưa gõ gì, tìm theo nhãn key đang có: phải gần như nằm trọn trong nhau (vd 'Điểm trung bình' và 'Điểm'), để không hiện nhãn chẳng liên quan. */
const OWN_LABEL_CLOSENESS = 0.9;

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

  /** @returns  list nhãn của từng key đang dùng, ở phiên bản mới nhất của mỗi loại đơn (nhãn sai đã sửa ở phiên bản mới thì không tính nữa) */
  private async savedKeyLabels(): Promise<string[][]> {
    const latestVersions = await this.prisma.formTypeVersion.findMany({ distinct: ['formTypeId'], orderBy: [{ formTypeId: 'asc' }, { version: 'desc' }], select: { sections: true } });
    return latestVersions
      .flatMap(({ sections }) => sections as unknown as FormSection[])
      .flatMap(({ questions }) => questions)
      .flatMap((question) => (question.type === 'info' ? [] : evidenceKeySlots(question)))
      .flatMap(({ key }) => (key ? [key.labels] : []));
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
