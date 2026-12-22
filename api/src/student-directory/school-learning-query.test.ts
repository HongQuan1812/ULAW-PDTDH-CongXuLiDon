import { describe, expect, it } from 'vitest';
import { NO_UNIT_ID } from '@ulaw/shared';
import {
  buildLearningClassesQuery,
  buildLearningGradesQuery,
  buildLearningSubjectsQuery,
  buildUnitsQuery,
  toSchoolLearningData,
} from './school-learning-query';
import { STATS_PARAMETERS } from './school-stats-query';

describe('school-learning-query', () => {
  it('câu lớp học phần: thêm dòng mọi hình thức, buổi ở phòng trực tuyến, chỉ tới năm học đang học', () => {
    const query = buildLearningClassesQuery();
    expect(query).toContain("UNION ALL SELECT level, '', year, unit, classId");
    expect(query).toContain("IN ('PhongTT')");
    expect(query).toContain(`<= @${STATS_PARAMETERS.currentYear}`);
  });

  it('câu điểm: rớt là F, chỉ điểm chữ có kết quả, đếm SV không trùng', () => {
    const query = buildLearningGradesQuery();
    expect(query).toContain("= 'F'");
    expect(query).toContain("IN ('A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F', 'P')");
    expect(query).toContain('COUNT(DISTINCT');
  });

  it('các câu chỉ đếm tổng, không lấy cột thông tin cá nhân; danh mục đơn vị chỉ mã, tên', () => {
    for (const query of [buildLearningClassesQuery(), buildLearningGradesQuery(), buildLearningSubjectsQuery(), buildUnitsQuery()]) {
      expect(query).not.toMatch(/IDCard|Password|LastName|FirstName|Email|Phone|BirthDay|Truong|PhoKhoa/i);
    }
    expect(buildUnitsQuery()).toBe('SELECT [DepartmentID] AS id, [DepartmentName] AS name FROM [psc_Departments]');
  });

  it('chuyển dòng: giữ dòng mọi hình thức, đơn vị trống thành mã riêng, bỏ dòng thiếu Bậc, năm hoặc tên học phần', () => {
    const counts = { classes: 3, registrations: 90, sessions: 30, onlineSessions: 1 };
    const data = toSchoolLearningData({
      units: [{ id: 'DS ', name: 'Khoa Luật Dân sự' }],
      classes: [
        { level: 'DH', studyType: '', year: 2025, unit: 'DS ', ...counts },
        { level: 'DH', studyType: 'CQ', year: 2025, unit: null, ...counts },
        { level: null, studyType: 'CQ', year: 2025, unit: 'DS', ...counts },
        { level: 'DH', studyType: null, year: 2025, unit: 'DS', ...counts },
      ],
      grades: [{ level: 'DH', studyType: 'CQ', year: null, unit: 'DS', fails: 1, gradedStudents: 2, failedStudents: 1 }],
      subjects: [
        { level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', name: ' Luật Dân sự 1 ', registrations: 5 },
        { level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', name: null, registrations: 5 },
      ],
    });
    expect(data.units).toEqual([{ id: 'DS', name: 'Khoa Luật Dân sự' }]);
    expect(data.classes).toEqual([
      { level: 'DH', studyType: '', year: 2025, unit: 'DS', ...counts },
      { level: 'DH', studyType: 'CQ', year: 2025, unit: NO_UNIT_ID, ...counts },
    ]);
    expect(data.grades).toEqual([]);
    expect(data.subjects).toEqual([{ level: 'DH', studyType: 'CQ', year: 2025, unit: 'DS', name: 'Luật Dân sự 1', registrations: 5 }]);
  });
});
