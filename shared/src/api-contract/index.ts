/* HỢP ĐỒNG API: mỗi nhóm API một file, gom lại ở đây. */
import { ACCOUNT_ENDPOINTS } from './accounts';
import { AUTH_ENDPOINTS } from './auth';
import { BACKUP_ENDPOINTS } from './backups';
import { DATA_SOURCE_ENDPOINTS } from './data-sources';
import { EMAIL_ENDPOINTS } from './email';
import { EXAM_ENDPOINTS } from './exams';
import { EXPORT_ENDPOINTS } from './exports';
import { FILE_ENDPOINTS } from './files';
import { GRADE_ENDPOINTS } from './grades';
import { FORM_NOTE_ENDPOINTS } from './form-notes';
import { FORM_TYPE_ENDPOINTS } from './form-types';
import { FORM_ENDPOINTS } from './form';
import { FORMS_ENDPOINTS } from './forms';
import { HEALTH_ENDPOINTS } from './health';
import { HOLIDAY_ENDPOINTS } from './holidays';
import { LABEL_SUGGESTION_ENDPOINTS } from './label-suggestions';
import { OCR_ENDPOINTS } from './ocr';
import { PROFILE_ENDPOINTS } from './profile';
import { SCHEDULE_ENDPOINTS } from './schedule';
import { SCHOOL_SCHEDULE_ENDPOINTS } from './school-schedule';
import { STATS_ENDPOINTS } from './stats';
import { SUBMIT_LINK_ENDPOINTS } from './submit-links';
import { UPLOAD_ENDPOINTS } from './uploads';

export * from './common';
export * from './accounts';
export * from './auth';
export * from './backups';
export * from './data-sources';
export * from './email';
export * from './exams';
export * from './exports';
export * from './files';
export * from './grades';
export * from './form-notes';
export * from './form-types';
export * from './form';
export * from './forms';
export * from './health';
export * from './holidays';
export * from './label-suggestions';
export * from './ocr';
export * from './profile';
export * from './schedule';
export * from './school-schedule';
export * from './stats';
export * from './submit-links';
export * from './uploads';

/** Mọi đường dẫn API, theo nhóm. Vd ENDPOINTS.auth.me */
export const ENDPOINTS = {
  accounts: ACCOUNT_ENDPOINTS,
  auth: AUTH_ENDPOINTS,
  backups: BACKUP_ENDPOINTS,
  dataSources: DATA_SOURCE_ENDPOINTS,
  email: EMAIL_ENDPOINTS,
  exams: EXAM_ENDPOINTS,
  exports: EXPORT_ENDPOINTS,
  form: FORM_ENDPOINTS,
  formNotes: FORM_NOTE_ENDPOINTS,
  files: FILE_ENDPOINTS,
  forms: FORMS_ENDPOINTS,
  grades: GRADE_ENDPOINTS,
  formTypes: FORM_TYPE_ENDPOINTS,
  health: HEALTH_ENDPOINTS,
  holidays: HOLIDAY_ENDPOINTS,
  labelSuggestions: LABEL_SUGGESTION_ENDPOINTS,
  ocr: OCR_ENDPOINTS,
  profile: PROFILE_ENDPOINTS,
  schedule: SCHEDULE_ENDPOINTS,
  schoolSchedule: SCHOOL_SCHEDULE_ENDPOINTS,
  stats: STATS_ENDPOINTS,
  submitLinks: SUBMIT_LINK_ENDPOINTS,
  uploads: UPLOAD_ENDPOINTS,
} as const;
