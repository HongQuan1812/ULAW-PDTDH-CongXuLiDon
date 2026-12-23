import { RichTextDemoPage } from '../pages/dev/RichTextDemoPage';
import { createHashRouter } from 'react-router';
import { AccountsPage } from '../pages/accounts/AccountsPage';
import { StatsPage } from '../pages/stats/StatsPage';
import { AppearancePage } from '../pages/appearance/AppearancePage';
import { BackupsPage } from '../pages/backups/BackupsPage';
import { DataSourcesPage } from '../pages/data-sources/DataSourcesPage';
import { HolidaysPage } from '../pages/holidays/HolidaysPage';
import { EmailSettingsPage } from '../pages/email-settings/EmailSettingsPage';
import { FormDetailPage } from '../pages/form/FormDetailPage';
import { NewFormPage } from '../pages/form/NewFormPage';
import { SubmitLinkPage } from '../pages/form/SubmitLinkPage';
import { FormTypeEditorPage } from '../pages/form-editor/FormTypeEditorPage';
import { FormTypesPage } from '../pages/form-types/FormTypesPage';
import { FormsPage } from '../pages/forms/FormsPage';
import { LoginPage } from '../pages/login/LoginPage';
import { OnboardingPage } from '../pages/onboarding/OnboardingPage';
import { PersonProfilePage } from '../pages/profile/PersonProfilePage';
import { ProfilePage } from '../pages/profile/ProfilePage';
import {
  MyHandledFormsPage,
  MySubmittedFormsPage,
  PersonHandledFormsPage,
  PersonSubmittedFormsPage,
} from '../pages/profile/ProfileSubpages';
import { MyExamsPage, PersonExamsPage } from '../pages/profile/ExamsPage';
import { MyGradesPage, PersonGradesPage } from '../pages/profile/GradesPage';
import { MySchedulePage, PersonSchedulePage } from '../pages/profile/SchedulePage';
import { SchoolSchedulePage } from '../pages/school-schedule/SchoolSchedulePage';
import { SettingsPage } from '../pages/settings/SettingsPage';
import { AppLayout } from './AppLayout';
import { HomeRedirect, PageGuard } from './guards';
import {
  FORM_TYPE_EDITOR_ROUTE,
  LOGIN_PATH,
  NEW_FORM_FOR_APPLICANT_ROUTE,
  NEW_FORM_ROUTE,
  ONBOARDING_PATH,
  PAGE_PATH,
  PERSON_PROFILE_ROUTE,
  SUBMIT_LINK_ROUTE,
  profileSubpagePath,
} from './paths';

/* Đường dẫn dạng #/...
   Trang Đăng nhập và Bổ sung thông tin lần đầu nằm ngoài khung; các trang còn lại nằm trong AppLayout (phải đăng nhập). */
export const router = createHashRouter([
  { path: LOGIN_PATH, element: <LoginPage /> },
  { path: ONBOARDING_PATH, element: <OnboardingPage /> },
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: PAGE_PATH.profile, element: <PageGuard page="profile"><ProfilePage /></PageGuard> },
      // Xem hồ sơ người nộp đơn: cán bộ có quyền viewApplicant (máy chủ kiểm tra lại)
      // Trang con của Thông tin cá nhân, mở từ lưới thẻ: Đơn đã nộp (ai cũng có), Đơn phụ trách (quyền decide)
      { path: profileSubpagePath(PAGE_PATH.profile, 'submitted'), element: <PageGuard page="profile"><MySubmittedFormsPage /></PageGuard> },
      {
        path: profileSubpagePath(PAGE_PATH.profile, 'handled'),
        element: <PageGuard page="profile" permission="decide"><MyHandledFormsPage /></PageGuard>,
      },
      // Điểm: như Lịch học
      { path: profileSubpagePath(PAGE_PATH.profile, 'grades'), element: <PageGuard page="profile"><MyGradesPage /></PageGuard> },
      // Lịch học: ai cũng mở được, không phải sinh viên thì lịch trống (máy chủ chỉ trả lịch của MSSV của người đang đăng nhập)
      { path: profileSubpagePath(PAGE_PATH.profile, 'schedule'), element: <PageGuard page="profile"><MySchedulePage /></PageGuard> },
      // Lịch thi: như Lịch học
      { path: profileSubpagePath(PAGE_PATH.profile, 'exams'), element: <PageGuard page="profile"><MyExamsPage /></PageGuard> },
      // Lịch học toàn trường: mọi vai trò, chỉ xem
      { path: PAGE_PATH.schoolSchedule, element: <PageGuard page="schoolSchedule"><SchoolSchedulePage /></PageGuard> },
      // Thống kê: Người quản lí, Admin (quyền viewStats, máy chủ kiểm tra lại)
      { path: PAGE_PATH.stats, element: <PageGuard page="stats" permission="viewStats"><StatsPage /></PageGuard> },
      { path: PERSON_PROFILE_ROUTE, element: <PageGuard page="forms" permission="viewApplicant"><PersonProfilePage /></PageGuard> },
      // Trang con của trang thông tin người khác; Đơn phụ trách cần quyền viewAll (máy chủ kiểm tra lại)
      {
        path: profileSubpagePath(PERSON_PROFILE_ROUTE, 'submitted'),
        element: <PageGuard page="forms" permission="viewApplicant"><PersonSubmittedFormsPage /></PageGuard>,
      },
      {
        path: profileSubpagePath(PERSON_PROFILE_ROUTE, 'handled'),
        element: <PageGuard page="forms" permission="viewAll"><PersonHandledFormsPage /></PageGuard>,
      },
      {
        path: profileSubpagePath(PERSON_PROFILE_ROUTE, 'grades'),
        element: <PageGuard page="forms" permission="viewApplicant"><PersonGradesPage /></PageGuard>,
      },
      // Lịch học của người khác: cùng quyền xem thông tin sinh viên (máy chủ kiểm tra lại)
      {
        path: profileSubpagePath(PERSON_PROFILE_ROUTE, 'schedule'),
        element: <PageGuard page="forms" permission="viewApplicant"><PersonSchedulePage /></PageGuard>,
      },
      {
        path: profileSubpagePath(PERSON_PROFILE_ROUTE, 'exams'),
        element: <PageGuard page="forms" permission="viewApplicant"><PersonExamsPage /></PageGuard>,
      },
      { path: NEW_FORM_ROUTE, element: <PageGuard page="profile" permission="submit"><NewFormPage /></PageGuard> },
      // Link nộp đơn gửi cho người nộp đơn: mở ra là trang nộp đơn của loại đơn trong link
      { path: SUBMIT_LINK_ROUTE, element: <PageGuard page="profile" permission="submit"><SubmitLinkPage /></PageGuard> },
      // Nộp đơn thay cho người khác: Admin có quyền submitForApplicant (máy chủ kiểm tra lại)
      {
        path: NEW_FORM_FOR_APPLICANT_ROUTE,
        element: <PageGuard page="forms" permission="submitForApplicant"><NewFormPage /></PageGuard>,
      },
      // Ai xem được đơn nào do máy chủ kiểm tra (người nộp, hoặc cán bộ có quyền xem mọi đơn)
      { path: '/don/:code', element: <FormDetailPage /> },
      { path: PAGE_PATH.forms, element: <PageGuard page="forms"><FormsPage /></PageGuard> },
      {
        path: PAGE_PATH.formTypes,
        element: <PageGuard page="formTypes" permission="manageFormTypes"><FormTypesPage /></PageGuard>,
      },
      {
        path: FORM_TYPE_EDITOR_ROUTE,
        element: <PageGuard page="formTypes" permission="manageFormTypes"><FormTypeEditorPage /></PageGuard>,
      },
      {
        path: PAGE_PATH.accounts,
        element: <PageGuard page="accounts" permission="manageAccounts"><AccountsPage /></PageGuard>,
      },
      // Cấu hình: thẻ dẫn tới các trang bên dưới, mỗi vai trò chỉ thấy thẻ của trang mình được vào
      { path: PAGE_PATH.settings, element: <PageGuard page="settings"><SettingsPage /></PageGuard> },
      {
        path: PAGE_PATH.emailSettings,
        element: <PageGuard page="emailSettings" permission="manageEmail"><EmailSettingsPage /></PageGuard>,
      },
      {
        path: PAGE_PATH.dataSources,
        element: <PageGuard page="dataSources" permission="manageDataSources"><DataSourcesPage /></PageGuard>,
      },
      {
        path: PAGE_PATH.backups,
        element: <PageGuard page="backups" permission="manageBackups"><BackupsPage /></PageGuard>,
      },
      {
        path: PAGE_PATH.holidays,
        element: <PageGuard page="holidays" permission="manageHolidays"><HolidaysPage /></PageGuard>,
      },
      // Giao diện: mọi vai trò, lưu trên trình duyệt
      { path: PAGE_PATH.appearance, element: <PageGuard page="appearance"><AppearancePage /></PageGuard> },
      // Trang thử tạm của trình soạn văn bản (xóa khi đã gắn vào câu hỏi / mô tả phần)
      { path: '/thu-soan-van-ban', element: <RichTextDemoPage /> },
      { path: '*', element: <HomeRedirect /> },
    ],
  },
]);
