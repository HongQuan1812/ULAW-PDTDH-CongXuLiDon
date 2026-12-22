import { describe, expect, it } from 'vitest';
import type { StatDonutBlock, StatsQuery } from '../api-contract/stats';
import { NO_UNIT_ID, NO_UNIT_NAME, learningStatsTab, learningUnitStatsTab, type SchoolLearningData } from './stats--learning';

const QUERY: StatsQuery = { level: 'DH', studyType: 'CQ', year: '2025-2026' };

/* Hai đơn vị DS, HS. Năm 2025 CQ: DS 10 lớp 400 lượt, HS 5 lớp 100 lượt; mọi hình thức (''): DS 12 lớp 450 lượt (lớp có cả SV KQ không đếm hai lần).
   Buổi: 2024 chưa có buổi trực tuyến; 2025 CQ 200 buổi, 10 trực tuyến. Rớt 2025: DS CQ 30 lượt (20/300 SV), KQ 5 lượt (4/50 SV); HS CQ 50 lượt (40/100 SV). */
const DATA: SchoolLearningData = {
  units: [
    { id: 'DS', name: 'Khoa Luật Dân sự' },
    { id: 'HS', name: 'Khoa Luật Hình sự' },
  ],
  classes: [
    { level: 'DH', studyType: 'CQ', year: 2024, unit: 'DS', classes: 8, registrations: 360, sessions: 0, onlineSessions: 0 },
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', classes: 10, registrations: 400, sessions: 150, onlineSessions: 10 },
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'HS', classes: 5, registrations: 100, sessions: 50, onlineSessions: 0 },
    { level: 'DH', studyType: '', year: 2025, unit: 'DS', classes: 12, registrations: 450, sessions: 170, onlineSessions: 10 },
    { level: 'DH', studyType: '', year: 2025, unit: 'HS', classes: 5, registrations: 100, sessions: 50, onlineSessions: 0 },
    { level: 'DH', studyType: 'CQ', year: 2025, unit: NO_UNIT_ID, classes: 1, registrations: 2, sessions: 0, onlineSessions: 0 },
  ],
  grades: [
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', fails: 30, gradedStudents: 300, failedStudents: 20 },
    { level: 'DH', studyType: 'KQ', year: 2025, unit: 'DS', fails: 5, gradedStudents: 50, failedStudents: 4 },
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'HS', fails: 50, gradedStudents: 100, failedStudents: 40 },
  ],
  subjects: [
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', name: 'Luật Dân sự 1', registrations: 250 },
    { level: 'DH', studyType: 'KQ', year: 2025, unit: 'DS', name: 'Luật Dân sự 1', registrations: 40 },
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', name: 'Luật Dân sự 2', registrations: 150 },
    { level: 'DH', studyType: 'CQ', year: 2025, unit: 'HS', name: 'Luật Hình sự 1', registrations: 100 },
  ],
};

/**
 * Số của năm đang chọn ở một thẻ.
 * @param cards  các thẻ
 * @param key    thẻ
 * @returns      số của năm cuối
 */
const selectedValue = (cards: { key: string; history: { value: number | null }[] }[], key: string) =>
  cards.find((card) => card.key === key)!.history.at(-1)!.value;

describe('learningStatsTab', () => {
  it('ba thẻ mọi đơn vị: lớp, sĩ số trung bình, tỉ lệ trực tuyến; thẻ bắt đầu từ năm đầu có số', () => {
    const tab = learningStatsTab(DATA, QUERY);
    expect(tab.cards.map((card) => card.key)).toEqual(['openClasses', 'avgClassSize', 'onlineRate']);
    expect(tab.cards[0]!.history).toEqual([
      { year: '2024-2025', value: 8 },
      { year: '2025-2026', value: 16 },
    ]);
    expect(selectedValue(tab.cards, 'avgClassSize')).toBe(31.4);
    expect(selectedValue(tab.cards, 'onlineRate')).toBe(5);

    // Năm 2024 không có buổi nào: thẻ trực tuyến bắt đầu từ 2025
    expect(tab.cards[2]!.history).toHaveLength(1);
  });

  it('mọi hình thức dùng dòng đếm sẵn, không cộng các hình thức', () => {
    const tab = learningStatsTab(DATA, { ...QUERY, studyType: '' });
    expect(selectedValue(tab.cards, 'openClasses')).toBe(17);
    expect(selectedValue(tab.cards, 'avgClassSize')).toBe(32.4);
  });

  it('vành Đăng ký theo số; vành Rớt cộng các hình thức và tô màu theo vành Đăng ký; bấm được', () => {
    const [registrations, fails] = learningStatsTab(DATA, { ...QUERY, studyType: '' }).blocks as StatDonutBlock[];
    expect(registrations!.items.map((item) => [item.name, item.count])).toEqual([
      ['Khoa Luật Dân sự', 450],
      ['Khoa Luật Hình sự', 100],
    ]);
    expect(fails!.items.map((item) => [item.key, item.count])).toEqual([
      ['HS', 50],
      ['DS', 35],
    ]);
    expect(fails!.colorKeys).toEqual(['DS', 'HS']);
    expect(registrations!.opensUnit && fails!.opensUnit).toBe(true);
  });

  it('học phần chưa ghi đơn vị có tên riêng', () => {
    const [registrations] = learningStatsTab(DATA, QUERY).blocks as StatDonutBlock[];
    expect(registrations!.items.at(-1)).toEqual({ key: NO_UNIT_ID, name: NO_UNIT_NAME, count: 2 });
  });

  it('năm trước khi trường có số: một cột không có số liệu', () => {
    const tab = learningStatsTab(DATA, { ...QUERY, year: '2010-2011' });
    expect(tab.cards[0]!.history).toEqual([{ year: '2010-2011', value: null }]);
  });
});

describe('learningUnitStatsTab', () => {
  it('bốn thẻ của đơn vị; tỉ lệ SV rớt cộng các hình thức khi chọn mọi hình thức', () => {
    const tab = learningUnitStatsTab(DATA, QUERY, 'DS');
    expect(tab.cards.map((card) => card.key)).toEqual(['openClasses', 'avgClassSize', 'onlineRate', 'failedStudentRate']);
    expect(selectedValue(tab.cards, 'openClasses')).toBe(10);
    expect(selectedValue(tab.cards, 'failedStudentRate')).toBe(6.7);
    expect(selectedValue(learningUnitStatsTab(DATA, { ...QUERY, studyType: '' }, 'DS').cards, 'failedStudentRate')).toBe(6.9);
  });

  it('học phần nhiều lượt nhất của đơn vị, gom theo tên', () => {
    const [subjects] = learningUnitStatsTab(DATA, { ...QUERY, studyType: '' }, 'DS').blocks as StatDonutBlock[];
    expect(subjects!.items.map((item) => [item.name, item.count])).toEqual([
      ['Luật Dân sự 1', 290],
      ['Luật Dân sự 2', 150],
    ]);
  });

  it('đơn vị không có số năm đó: lớp 0, tỉ lệ không có số liệu', () => {
    const tab = learningUnitStatsTab(DATA, QUERY, 'KHONG_CO');
    expect(selectedValue(tab.cards, 'openClasses')).toBe(0);
    expect(selectedValue(tab.cards, 'avgClassSize')).toBeNull();
    expect(selectedValue(tab.cards, 'failedStudentRate')).toBeNull();
  });
});
