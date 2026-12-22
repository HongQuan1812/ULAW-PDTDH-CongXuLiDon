/* Câu nhắc dưới dữ liệu đọc từ database trường (Điểm, Lịch học, Lịch thi): có thể thay đổi, hãy xem thông báo chính thức của trường.
   Câu chữ ở shared (GRADES_NOTICE, SCHEDULE_NOTICE, EXAMS_NOTICE); dùng ở thẻ trang thông tin và ở trang riêng. */
import styles from './ProfilePage.module.css';

/**
 * Một dòng chữ nhạt, nghiêng.
 * @param text  câu nhắc (…_NOTICE ở shared)
 * @returns     dòng câu nhắc
 */
export function SchoolDataNotice({ text }: { text: string }) {
  return <span className={styles.schoolNotice}>{text}</span>;
}
