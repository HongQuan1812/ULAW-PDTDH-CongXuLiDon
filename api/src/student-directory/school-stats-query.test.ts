import { describe, expect, it } from 'vitest';
import { UNRECORDED_MAJOR } from '@ulaw/shared';
import {
  DEBT_RESULT,
  STATS_PARAMETERS,
  buildDebtorsQuery,
  buildLevelsQuery,
  buildRegisteredQuery,
  buildStudentGroupsQuery,
  buildStudyTypesQuery,
  buildStudyingQuery,
  graduationYearSql,
  toSchoolStatsData,
} from './school-stats-query';

describe('school-stats-query', () => {
  it('năm tốt nghiệp: quyết định trước, không có thì trạng thái lùi 1 năm nếu lần đầu ở HK01', () => {
    const expression = graduationYearSql('decided.year', 'first.term');
    expect(expression).toBe("COALESCE(decided.year, CAST(LEFT(first.term, 4) AS int) - CASE WHEN SUBSTRING(first.term, 11, 4) = 'HK01' THEN 1 ELSE 0 END)");
  });

  it('câu nhóm SV dùng năm tốt nghiệp chung, quyết định loại 19, trạng thái 2, 3, 4, 6, 7, chỉ tới năm học đang học', () => {
    const query = buildStudentGroupsQuery();
    expect(query).toContain(graduationYearSql('decided.graduatedYear', 'statuses.firstGraduated'));
    expect(query).toContain('[DecisionTypeID] = 19');
    expect(query).toContain("IN ('6', '3', '4', '7', '2')");
    expect(query).toContain(`<= @${STATS_PARAMETERS.currentYear}`);
    expect(query).toContain('GROUP BY');
  });

  it('câu nhóm SV, câu Còn học, câu có đăng ký gom thêm theo tên ngành (LEFT JOIN để SV có mã ngành lạ vẫn được đếm); câu nợ học phí thì không', () => {
    for (const query of [buildStudentGroupsQuery(), buildStudyingQuery(), buildRegisteredQuery()]) {
      expect(query).toContain('LEFT JOIN [psc_StudentEnrolls] AS studentMajor');
      expect(query).toContain('LEFT JOIN [psc_Ologies] AS major');
      expect(query).toMatch(/GROUP BY .*LTRIM\(RTRIM\(major\.\[OlogyName\]\)\)/);
    }
    expect(buildDebtorsQuery()).not.toContain('psc_Ologies');
  });

  it('các câu chỉ đếm tổng, không lấy cột thông tin cá nhân', () => {
    for (const query of [
      buildStudentGroupsQuery(),
      buildStudyingQuery(),
      buildRegisteredQuery(),
      buildDebtorsQuery(),
      buildLevelsQuery(),
      buildStudyTypesQuery(),
    ]) {
      expect(query).not.toMatch(/IDCard|Password|LastName|FirstName|Email|Phone|BirthDay/i);
    }
    expect(buildStudyingQuery()).toContain("= '1'");
    expect(buildRegisteredQuery()).toContain('COUNT(DISTINCT');
  });

  it('câu nợ học phí: SV khác nhau có lớp học phần ghi nợ, so bằng tham số, bỏ SV đang nghỉ tạm thời / đã thôi học, chỉ tới năm học đang học', () => {
    const query = buildDebtorsQuery();
    expect(DEBT_RESULT).toBe('Nợ HP');
    expect(query).toContain('[psc_EX_SinhVienNoPhi]');
    expect(query).toContain(`= @${STATS_PARAMETERS.debtResult}`);
    expect(query).toContain(`<= @${STATS_PARAMETERS.currentYear}`);
    expect(query).toContain('COUNT(DISTINCT');
    expect(query).toContain("NOT IN ('2', '3', '4', '7')");
  });

  it('chuyển dòng: gọt khoảng trắng, bỏ dòng thiếu Bậc, Hình thức, năm; ngành không có trong danh mục là Chưa ghi ngành; danh mục theo tên', () => {
    const data = toSchoolStatsData({
      levels: [
        { id: 'DH ', name: 'Đại học' },
        { id: 'CH', name: 'Cao học' },
        { id: null, name: 'Thiếu mã' },
      ],
      studyTypes: [{ id: 'CQ', name: 'Chính quy' }],
      studentGroups: [
        { level: 'DH', studyType: 'CQ ', major: 'Luật ', enrollYear: 2020, graduatedYear: 2023, droppedYear: null, pausedYear: null, count: 5 },
        { level: null, studyType: 'CQ', major: 'Luật', enrollYear: 2020, graduatedYear: null, droppedYear: null, pausedYear: null, count: 9 },
        { level: 'DH', studyType: 'CQ', major: 'Luật', enrollYear: null, graduatedYear: null, droppedYear: null, pausedYear: null, count: 9 },
      ],
      studying: [
        { level: 'DH', studyType: 'CQ', major: 'Ngôn ngữ Anh', year: 2025, count: 40 },
        { level: 'DH', studyType: 'CQ', major: null, year: 2025, count: 2 },
      ],
      registered: [{ level: 'DH', studyType: 'CQ', major: 'Luật', year: null, count: 9 }],
      debtors: [{ level: 'DH', studyType: ' CQ', year: 2024, count: 3 }],
    });
    expect(data.levels).toEqual([
      { id: 'CH', name: 'Cao học' },
      { id: 'DH', name: 'Đại học' },
    ]);
    expect(data.students).toEqual([
      { level: 'DH', studyType: 'CQ', major: 'Luật', enrollYear: 2020, graduatedYear: 2023, droppedYear: null, pausedYear: null, count: 5 },
    ]);
    expect(data.studying).toEqual([
      { level: 'DH', studyType: 'CQ', major: 'Ngôn ngữ Anh', year: 2025, count: 40 },
      { level: 'DH', studyType: 'CQ', major: UNRECORDED_MAJOR, year: 2025, count: 2 },
    ]);
    expect(data.registered).toEqual([]);
    expect(data.debtors).toEqual([{ level: 'DH', studyType: 'CQ', year: 2024, count: 3 }]);
  });
});
