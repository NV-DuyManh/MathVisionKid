import type {
  Assignment,
  AssignmentDetailResponse,
  Batch,
  BulkReviewResult,
  Class,
  ClassDetail,
  DashboardRange,
  DashboardStats,
  GlobalReviewQueueResponse,
  ImportStudentsResult,
  JoinRequestItem,
  LessonCollection,
  LibraryCatalog,
  MathType,
  NotificationPreferences,
  NotificationsFeed,
  PrintableStudentSummary,
  RecomputeTokensRequest,
  RecomputeTokensResponse,
  ReviewQueueItem,
  Submission,
  TeacherAnnouncementItem,
  TeacherLesson,
  TeacherNoteItem,
  TeacherProfile,
  TeacherQuizAnalytics,
  TeacherQuizDetail,
  TeacherQuizQuestion,
  TeacherQuizSummary,
  TeacherReportsResponse,
  TeacherSessionItem,
  TeacherStudentProfile,
  TeacherStudentSummary,
} from '../../types';

export interface TeacherService {
  login(email: string, password?: string): Promise<{ token: string }>;
  getMe(): Promise<TeacherProfile>;
  updateMe(displayName: string): Promise<TeacherProfile>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void>;
  getSessions(): Promise<TeacherSessionItem[]>;
  revokeSession(tokenId: string): Promise<void>;
  revokeOtherSessions(): Promise<{ revokedCount: number }>;
  getDashboard(options?: { classId?: string; range?: DashboardRange }): Promise<DashboardStats>;

  // Classes & Students (Day 2)
  getClasses(options?: { archived?: 'active' | 'archived' | 'all'; gradeLevel?: number; q?: string }): Promise<Class[]>;
  getClassDetail(classId: string): Promise<ClassDetail>;
  createClass(payload: { name: string; gradeLevel: number; academicYear?: string; description?: string }): Promise<ClassDetail>;
  updateClass(classId: string, payload: { name?: string; gradeLevel?: number; academicYear?: string; description?: string; joinCodeEnabled?: boolean }): Promise<ClassDetail>;
  archiveClass(classId: string): Promise<ClassDetail>;
  unarchiveClass(classId: string): Promise<ClassDetail>;
  regenerateJoinCode(classId: string): Promise<ClassDetail>;
  toggleJoinCode(classId: string, enabled?: boolean): Promise<ClassDetail>;
  getJoinRequests(classId: string): Promise<JoinRequestItem[]>;
  approveJoinRequest(classId: string, requestId: string): Promise<JoinRequestItem>;
  rejectJoinRequest(classId: string, requestId: string): Promise<JoinRequestItem>;
  addStudentToClass(classId: string, payload: { email?: string; studentId?: string }): Promise<ClassDetail>;
  importStudents(classId: string, csvText: string, dryRun: boolean): Promise<ImportStudentsResult>;
  removeStudentFromClass(classId: string, studentId: string): Promise<ClassDetail>;
  transferStudent(sourceClassId: string, studentId: string, targetClassId: string): Promise<ClassDetail>;
  getStudents(options?: { classId?: string; gradeLevel?: number; q?: string }): Promise<TeacherStudentSummary[]>;
  getStudentProfile(studentId: string): Promise<TeacherStudentProfile>;
  addStudentNote(studentId: string, content: string, classId?: string): Promise<TeacherNoteItem>;
  deleteStudentNote(studentId: string, noteId: string): Promise<void>;

  // Assignments (Day 1 + Day 4)
  getAssignments(options?: { classId?: string; status?: string }): Promise<Assignment[]>;
  getAssignmentDetail(assignmentId: string): Promise<AssignmentDetailResponse>;
  getAssignmentRoster(assignmentId: string): Promise<{ id: string; name: string }[]>;
  createAssignment(
    classId: string,
    title: string,
    mathType: MathType | string,
    maxScore?: number,
    creationRequestId?: string,
    extra?: {
      description?: string;
      dueAt?: string;
      scheduledAt?: string;
      maxAttempts?: number;
      hintsEnabled?: boolean;
      difficulty?: string;
      targetMode?: string;
      targetStudentIds?: string[];
      lessonIds?: string[];
      status?: string;
    },
  ): Promise<Assignment>;
  updateAssignment(assignmentId: string, payload: Record<string, unknown>): Promise<Assignment>;
  cloneAssignment(assignmentId: string, targetClassId?: string): Promise<Assignment>;
  closeAssignment(assignmentId: string): Promise<Assignment>;
  extendAssignment(assignmentId: string, dueAt: string): Promise<Assignment>;
  remindAssignment(assignmentId: string): Promise<{ remindedCount: number; unsubmittedStudents: string[] }>;

  // Batches & Review Workbench (Day 1 + Day 3)
  getBatches(): Promise<Batch[]>;
  createBatch(assignmentId: string, imagesCount: number, creationRequestId?: string): Promise<Batch>;
  uploadImages(
    batchId: string,
    files: File[],
    mappings?: { fileIndex: number; studentId: string }[],
    onProgress?: (percentage: number) => void,
  ): Promise<void>;
  getBatchStatus(batchId: string): Promise<Batch>;
  getReviewQueue(batchId: string): Promise<ReviewQueueItem[]>;
  getGlobalReviewQueue(options?: { classId?: string; reason?: string; status?: string; sort?: string }): Promise<GlobalReviewQueueResponse>;
  bulkReview(action: 'APPROVE' | 'REQUEST_RETAKE', submissionIds: string[], reason?: string): Promise<BulkReviewResult>;
  getSubmissionDetail(submissionId: string): Promise<Submission>;
  recomputeTokens(submissionId: string, payload: RecomputeTokensRequest): Promise<RecomputeTokensResponse>;
  requestRetake(submissionId: string, reason: string, version?: number): Promise<void>;
  markOutOfScope(submissionId: string, reason: string, version?: number): Promise<void>;
  undoSubmissionDecision(submissionId: string): Promise<void>;
  retakeSubmission(submissionId: string, image: Blob): Promise<void>;
  retrySubmissionProcessing(submissionId: string): Promise<void>;
  approveSubmission(submissionId: string): Promise<void>;
  overrideSubmission(submissionId: string, newScore: number, reason: string, imageLegible?: boolean): Promise<void>;

  // Quizzes & Library (Day 4)
  getQuizzes(options?: { classId?: string; status?: string }): Promise<TeacherQuizSummary[]>;
  getQuiz(quizId: string): Promise<TeacherQuizDetail>;
  createQuiz(payload: Record<string, unknown>): Promise<TeacherQuizDetail>;
  updateQuiz(quizId: string, payload: Record<string, unknown>): Promise<TeacherQuizDetail>;
  openQuiz(quizId: string): Promise<TeacherQuizSummary>;
  closeQuiz(quizId: string): Promise<TeacherQuizSummary>;
  deleteQuiz(quizId: string): Promise<void>;
  getQuizAnalytics(quizId: string): Promise<TeacherQuizAnalytics>;
  generateQuizQuestions(payload: {
    operationType: string;
    difficulty: string;
    gradeLevel: number;
    count: number;
    questionType: 'MCQ' | 'NUMERIC';
  }): Promise<TeacherQuizQuestion[]>;
  getLibraryCatalog(options?: { gradeLevel?: number; chapterId?: string; q?: string; favoritesOnly?: boolean }): Promise<LibraryCatalog>;
  getLessonDetail(lessonId: string): Promise<TeacherLesson>;
  toggleLessonFavorite(lessonId: string, favorite: boolean): Promise<void>;
  createLessonCollection(name: string, description?: string): Promise<LessonCollection>;
  addLessonToCollection(collectionId: string, lessonId: string): Promise<LessonCollection>;
  removeLessonFromCollection(collectionId: string, lessonId: string): Promise<void>;
  deleteLessonCollection(collectionId: string): Promise<void>;

  // Reports, Notifications & Announcements (Day 5)
  getReports(options?: { classId?: string; range?: '7d' | '30d' | '90d' }): Promise<TeacherReportsResponse>;
  exportReportsCsv(options?: { classId?: string; range?: '7d' | '30d' | '90d' }): Promise<Blob>;
  getPrintableStudentReport(studentId: string): Promise<PrintableStudentSummary>;
  getNotifications(): Promise<NotificationsFeed>;
  markNotificationRead(notificationId: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  getNotificationPreferences(): Promise<NotificationPreferences>;
  updateNotificationPreferences(payload: Partial<NotificationPreferences>): Promise<NotificationPreferences>;
  getAnnouncements(classId?: string): Promise<TeacherAnnouncementItem[]>;
  createAnnouncement(classId: string, title: string, content: string): Promise<TeacherAnnouncementItem>;
}
