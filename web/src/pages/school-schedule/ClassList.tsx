/* Dạng Danh sách của Lịch học toàn trường: mỗi môn một nhóm đóng / mở (CollapsibleGroup, như trang Điểm),
   mở ra là các lớp học phần của môn, mỗi lớp một ô: mã lớp, giảng viên, các khung học (thứ, tiết, giờ, phòng, từ ngày đến ngày, số buổi), lớp sinh hoạt.
   Còn ít môn (tìm, lọc hẹp) thì mở sẵn hết; nhóm đóng thì không vẽ các lớp bên trong (cả trường hàng nghìn lớp). */
import { useMemo, useState } from 'react';
import { WEEKDAY_LABEL, dayMonth, periodsLabel, roomLabel, type SchoolClass, type SchoolClassSlot } from '@ulaw/shared';
import { CollapsibleGroup, CollapsibleGroupBox } from '../../components/CollapsibleGroup';
import styles from './SchoolSchedulePage.module.css';

/** Còn từng này môn trở xuống thì mở sẵn mọi nhóm. */
const AUTO_OPEN_SUBJECTS = 3;

/** Các lớp của một môn. */
interface SubjectGroup {
  subjectId: string;
  subjectName: string;
  credits: number | null;
  classes: SchoolClass[];
}

/**
 * Gom lớp theo môn, giữ thứ tự (các lớp đã xếp theo tên môn rồi mã lớp).
 * @param classes  các lớp
 * @returns        các môn, mỗi môn kèm lớp của nó
 */
function groupBySubject(classes: readonly SchoolClass[]): SubjectGroup[] {
  const groups = new Map<string, SubjectGroup>();
  for (const schoolClass of classes) {
    const group = groups.get(schoolClass.subjectId);
    if (group) group.classes.push(schoolClass);
    else groups.set(schoolClass.subjectId, { subjectId: schoolClass.subjectId, subjectName: schoolClass.subjectName, credits: schoolClass.credits, classes: [schoolClass] });
  }
  return [...groups.values()];
}

/**
 * Danh sách lớp, nhóm theo môn.
 * @param classes  các lớp đã tìm, lọc
 * @returns        khung các nhóm; không có lớp nào thì câu báo
 */
export function ClassList({ classes }: { classes: readonly SchoolClass[] }) {
  const groups = useMemo(() => groupBySubject(classes), [classes]);

  // Nhóm người dùng đã bấm mở / đóng; chưa bấm thì mở khi còn ít môn
  const [openChoices, setOpenChoices] = useState<ReadonlyMap<string, boolean>>(new Map());
  const autoOpen = groups.length <= AUTO_OPEN_SUBJECTS;
  const toggleSubject = (subjectId: string, isOpen: boolean) => setOpenChoices((current) => new Map(current).set(subjectId, isOpen));

  if (!groups.length) return <p className={styles.empty}>Không có lớp nào khớp ô tìm, bộ lọc.</p>;
  return (
    <CollapsibleGroupBox>
      {groups.map((group) => {
        const open = openChoices.get(group.subjectId) ?? autoOpen;
        return (
          <CollapsibleGroup
            key={group.subjectId}
            open={open}
            onToggle={(isOpen) => toggleSubject(group.subjectId, isOpen)}
            title={group.subjectName}
            count={`${group.classes.length} lớp`}
            aside={<span className={styles.subjectCode}>{group.credits === null ? group.subjectId : `${group.subjectId} · ${group.credits} TC`}</span>}
            listLabel={`Các lớp môn ${group.subjectName}`}
          >
            {/* nhóm đóng thì chưa vẽ các lớp */}
            {open ? (
              <ul className={styles.classes}>
                {group.classes.map((schoolClass) => (
                  <ClassItem key={schoolClass.id} schoolClass={schoolClass} />
                ))}
              </ul>
            ) : null}
          </CollapsibleGroup>
        );
      })}
    </CollapsibleGroupBox>
  );
}

/**
 * Một lớp học phần: mã lớp + giảng viên, các khung học, lớp sinh hoạt.
 * @param schoolClass  lớp
 * @returns            <li>
 */
function ClassItem({ schoolClass }: { schoolClass: SchoolClass }) {
  return (
    <li className={styles.classItem}>
      <div className={styles.classHead}>
        <b className={styles.classCode}>{schoolClass.classCode}</b>
        <span className={schoolClass.lecturers.length ? styles.lecturers : styles.faint}>
          {schoolClass.lecturers.length ? schoolClass.lecturers.join(', ') : 'Chưa phân công giảng viên'}
        </span>
      </div>
      <ul className={styles.slots}>
        {schoolClass.slots.map((slot) => (
          <SlotLine key={`${slot.weekday}-${slot.startTime}-${slot.room}-${slot.firstDay}`} slot={slot} />
        ))}
      </ul>
      {schoolClass.studentClasses.length > 0 && <p className={styles.studentClasses}>Lớp sinh hoạt: {schoolClass.studentClasses.join(', ')}</p>}
    </li>
  );
}

/**
 * Một khung học.
 * @param slot  khung học
 * @returns     <li>: "Thứ Hai · Tiết 1–3 · 07:00–09:25 · Phòng B.101", dưới là "07/09 – 28/12 · 16 buổi" (một buổi thì chỉ ngày đó);
 *              khổ hẹp thì "Thứ Hai · Tiết 1–3" và "07:00–09:25 · Phòng B.101" mỗi phần một dòng
 */
function SlotLine({ slot }: { slot: SchoolClassSlot }) {
  const days = slot.sessionCount === 1 ? dayMonth(slot.firstDay) : `${dayMonth(slot.firstDay)} – ${dayMonth(slot.lastDay)} · ${slot.sessionCount} buổi`;
  return (
    <li className={styles.slot}>
      <span className={styles.slotMain}>
        <span>
          <b>{WEEKDAY_LABEL[slot.weekday]}</b> · {periodsLabel(slot)}
        </span>
        <span className={styles.slotTime}>
          {slot.startTime}–{slot.endTime} · {roomLabel(slot)}
        </span>
      </span>
      <span className={styles.slotDays}>{days}</span>
    </li>
  );
}
