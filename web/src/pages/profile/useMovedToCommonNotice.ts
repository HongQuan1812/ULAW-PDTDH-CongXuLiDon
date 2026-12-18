/* Báo đơn vừa về hồ sơ chung: máy chủ chuyển đơn ghi MSSV không thuộc mình về hồ sơ chung khi tải Đơn đã nộp (MY_FORMS_SOURCE).
   Chỉ trang thông tin cá nhân và trang Đơn đã nộp của mình báo; ở trang khác (vd đang làm đơn) không đổi gì. */
import { useEffect } from 'react';
import { FORMS_MESSAGES } from '@ulaw/shared';
import { movedToCommonCodes } from '../../api/forms';
import { useMyStudents, useSetMainStudent } from '../../api/profile';
import { formFlashKey, profileTileFlashKey } from '../../app/paths';
import { useToast } from '../../components/Toast';
import { flash } from '../../lib/flash';

/**
 * Có đơn vừa về hồ sơ chung thì báo lỗi một lần, chuyển sang "Không dùng thông tin sinh viên" (nếu chưa) rồi chớp thẻ Đơn đã nộp và dòng các đơn đó.
 * Báo xong thì bỏ các mã đơn đã báo, không báo lại.
 */
export function useMovedToCommonNotice(): void {
  const codes = movedToCommonCodes.useKeys();
  const toast = useToast();
  const studentsQuery = useMyStudents();
  const setMainStudent = useSetMainStudent();
  const usesCommonProfile = studentsQuery.data?.mainStudentId === null;
  const { mutateAsync } = setMainStudent;

  useEffect(() => {
    if (codes.size === 0) return;
    const movedCodes = [...codes];
    movedToCommonCodes.remove(movedCodes);
    toast(FORMS_MESSAGES.movedToCommon(movedCodes), 'error');

    // Chớp sau khi đã ở hồ sơ chung (bảng, thẻ đã tải lại) để thấy các đơn đó
    const flashMoved = () => flash([profileTileFlashKey('submitted'), ...movedCodes.map(formFlashKey)]);
    if (usesCommonProfile) {
      flashMoved();
      return;
    }
    mutateAsync({ studentId: null }).then(flashMoved, (error: unknown) => {
      if (error instanceof Error) toast(error.message, 'error');
    });
  }, [codes, toast, usesCommonProfile, mutateAsync]);
}
