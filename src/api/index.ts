// Public surface of the API layer.
export {
  api,
  ApiError,
  getAuthToken,
  refreshSession,
  renewIfExpiring,
  tokenRole,
  setAuthToken,
  setTokensRefreshedHandler,
  setUnauthorizedHandler,
  setSubscriptionInactiveHandler,
  setPasswordChangeRequiredHandler,
} from './client';
export type { ApiResult, ApiErrorKind } from './client';
export { Storage } from './storage';
export { resolveMediaUrl, authedVideoSource, isSignedFileUrl } from './media';

export { AuthApi, SignupApi } from './endpoints/auth';
export type {
  RegisterInput,
  RegisterStudentInput,
  ChangePasswordInput,
  PublicPlan,
  LoginInput,
  LoginBranding,
  OtpVerifyInput,
  SignupInfo,
  SignupSent,
  SignupStepResult,
} from './endpoints/auth';
export { NotificationsApi, DevicesApi } from './endpoints/notifications';
export type { NotificationPage } from './endpoints/notifications';
export { StudentApi } from './endpoints/student';
export type { PickedFile } from './endpoints/student';
export { downloadStudentReport, downloadInvoice, downloadChildReport, clearDownloadedFiles } from './download';
export { openExternalUrl, telUrl, mailtoUrl, isSameSecureOrigin, isTrustedForAuth } from './urls';
export { openWebPage } from './webLink';
export { LessonsApi } from './endpoints/lessons';
export { TeacherApi } from './endpoints/teacher';
export { ParentApi } from './endpoints/parent';
export type {
  ParentHome,
  ParentChildSummary,
  ParentChildRow,
  ParentChildDetail,
  ParentSubjectMastery,
  ParentActivityItem,
  ParentAlert,
  ParentDayStatus,
  ParentAttendance,
  ParentAttendanceDay,
  ParentRecentDay,
  ParentPerformance,
  ParentRating,
  ParentLessonProgress,
  ParentAssignment,
  ParentAssignments,
} from './endpoints/parent';
export { AdminApi } from './endpoints/admin';
export { ChatApi } from './endpoints/chat';
export { AccountApi } from './endpoints/account';
export type { ProfileInput, PickedImage, SignInSession, VerifyChannel, VerifySent } from './endpoints/account';

export * from './types';
