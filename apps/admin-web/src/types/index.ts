export type Role = 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface AdminUserSummary {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  gradeLevel?: number | null;
  active: boolean;
}

export interface AdminClassSummary {
  classId: string;
  name: string;
  gradeLevel: number;
  academicYear?: string | null;
}

export interface AdminUserResponse {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  gradeLevel?: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  classes?: AdminClassSummary[];
}

export interface CreateUserRequest {
  email: string;
  displayName: string;
  role: 'STUDENT' | 'TEACHER';
  initialPassword: string;
  gradeLevel?: number;
}

export interface UpdateUserRequest {
  displayName?: string;
  gradeLevel?: number;
  gradeRevision?: string;
  gradeOperationId?: string;
  gradeCorrectionReason?: string;
}

export interface StudentGradeStatus {
  gradeLevel: number;
  revision: string;
  academicYear: string;
  canPromote: boolean;
  nextEligibleAt: string | null;
  history: { id: string; fromGrade: number; toGrade: number; kind: string; reason: string | null; changedAt: string; reversedBy: string | null }[];
}

export interface ResetPasswordRequest {
  temporaryPassword?: string;
}

export interface ResetPasswordResponse {
  userId: string;
  email: string;
  temporaryPassword: string;
  message: string;
}

export interface AdminClassResponse {
  classId: string;
  name: string;
  gradeLevel: number;
  academicYear?: string | null;
  teacher?: AdminUserSummary | null;
  studentCount: number;
  students?: AdminUserSummary[];
  createdAt: string;
}

export interface CreateClassRequest {
  name: string;
  gradeLevel: number;
  academicYear?: string;
  teacherId: string;
}

export interface UpdateClassRequest {
  name?: string;
  gradeLevel?: number;
  academicYear?: string;
}

export interface AssignTeacherRequest {
  teacherId: string;
}

export interface AdminDashboardResponse {
  totalStudents: number;
  activeStudents: number;
  disabledStudents: number;
  totalTeachers: number;
  activeTeachers: number;
  disabledTeachers: number;
  totalClasses: number;
}

export interface AdminAuditEventResponse {
  auditEventId: string;
  eventType: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface Page<T> {
  content: T[];
  totalPages: number;
  totalElements: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    requestId?: string | null;
    details?: Record<string, string> | null;
  };
}

export type LessonStatus = 'DRAFT' | 'PUBLISHED' | 'HIDDEN';

export interface LessonExampleItem {
  id: string;
  level: 'easy' | 'advanced';
  prompt: string;
  answer: string;
  hint?: string | null;
}

export interface LessonPracticeItem {
  id: string;
  prompt: string;
  answer: string;
  hint?: string | null;
  curriculumProblemId?: string | null;
}

export interface LessonChapterSummary {
  chapterId: string;
  gradeLevel: number;
  title: string;
  icon: string;
  sortOrder: number;
}

export interface AdminLessonSummary {
  lessonId: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  gradeLevel: number;
  sortOrder: number;
  title: string;
  status: LessonStatus;
  hasDraftChanges: boolean;
  revision: number;
  publishedVersion: number;
  updatedAt: string;
  publishedAt?: string | null;
}

export interface LessonContentSnapshot {
  title: string;
  explanation: string;
  examples: LessonExampleItem[];
  practice: LessonPracticeItem[];
}

export interface AdminLessonDetail {
  lessonId: string;
  chapterId: string;
  chapterTitle: string;
  gradeLevel: number;
  sortOrder: number;
  status: LessonStatus;
  hasDraftChanges: boolean;
  revision: number;
  publishedVersion: number;
  draft: LessonContentSnapshot;
  published?: LessonContentSnapshot | null;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
}

export interface CreateLessonRequest {
  gradeLevel: number;
  chapterId: string;
  sortOrder: number;
  title: string;
  explanation: string;
  examples: LessonExampleItem[];
  practice: LessonPracticeItem[];
}

export interface UpdateLessonRequest extends CreateLessonRequest {
  revision: number;
}

export interface PublishLessonRequest {
  revision: number;
  operationId: string;
}

export interface HideLessonRequest {
  revision?: number;
}
