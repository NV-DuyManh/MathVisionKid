/* eslint-disable @typescript-eslint/no-redeclare */
export interface Teacher {
  id: string;
  name: string;
  email: string;
}

export interface TeacherProfile {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  active: boolean;
  mustChangePassword?: boolean;
  assignedClassesCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Class {
  id: string;
  classId?: string;
  name: string;
  gradeLevel?: number;
  academicYear?: string;
  description?: string;
  joinCode?: string;
  joinCodeEnabled?: boolean;
  archived?: boolean;
  createdAt?: string;
  archivedAt?: string;
  pendingJoinRequestsCount?: number;
  studentCount: number;
}

export interface ClassDetail extends Class {
  gradeLevel?: number;
  academicYear?: string;
  students: { id: string; name: string; email?: string; gradeLevel?: number; active?: boolean }[];
}

export type MathType = 'VERTICAL_ADDITION' | 'VERTICAL_SUBTRACTION';
export const MathType = {
  VERTICAL_ADDITION: 'VERTICAL_ADDITION',
  VERTICAL_SUBTRACTION: 'VERTICAL_SUBTRACTION',
} as const;

export interface Assignment {
  id?: string;
  assignmentId?: string;
  classId: string;
  className?: string;
  title: string;
  description?: string;
  mathType: MathType | string;
  operationType?: string;
  maxScore?: number;
  createdAt?: string;
  status?: string;
  effectiveStatus?: string;
  dueAt?: string;
  scheduledAt?: string;
  closedAt?: string;
  maxAttempts?: number;
  hintsEnabled?: boolean;
  difficulty?: string;
  targetMode?: string;
  lessonIds?: string[];
  targetStudentIds?: string[];
  totalTargetCount?: number;
  submittedCount?: number;
  reviewedCount?: number;
}

export type SubmissionStatus =
  | 'CREATED'
  | 'IMAGE_UPLOADED'
  | 'PROCESSING'
  | 'PROPOSED_GRADE'
  | 'NEEDS_CONFIRMATION'
  | 'NEEDS_RETAKE'
  | 'CROP_REQUIRED'
  | 'FEEDBACK_READY'
  | 'REVIEW_REQUIRED'
  | 'OUT_OF_SCOPE'
  | 'TEACHER_APPROVED'
  | 'TEACHER_OVERRIDDEN'
  | 'FAILED';

export const SubmissionStatus = {
  CREATED: 'CREATED',
  IMAGE_UPLOADED: 'IMAGE_UPLOADED',
  PROCESSING: 'PROCESSING',
  PROPOSED_GRADE: 'PROPOSED_GRADE',
  NEEDS_CONFIRMATION: 'NEEDS_CONFIRMATION',
  NEEDS_RETAKE: 'NEEDS_RETAKE',
  CROP_REQUIRED: 'CROP_REQUIRED',
  FEEDBACK_READY: 'FEEDBACK_READY',
  REVIEW_REQUIRED: 'REVIEW_REQUIRED',
  OUT_OF_SCOPE: 'OUT_OF_SCOPE',
  TEACHER_APPROVED: 'TEACHER_APPROVED',
  TEACHER_OVERRIDDEN: 'TEACHER_OVERRIDDEN',
  FAILED: 'FAILED',
} as const;

export type AssignmentStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export const AssignmentStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
} as const;

export type BatchStatus = 'CREATED' | 'UPLOADING' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
export const BatchStatus = {
  CREATED: 'CREATED',
  UPLOADING: 'UPLOADING',
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
} as const;

export interface Batch {
  id?: string;
  batchId?: string;
  assignmentId: string;
  className?: string;
  assignmentTitle?: string;
  totalImages?: number;
  totalCount?: number;
  processedCount: number;
  reviewRequiredCount: number;
  pendingReviewCount?: number;
  finalizedCount?: number;
  failedCount?: number;
  submissions?: { submissionId: string; studentName?: string; status: SubmissionStatus }[];
  status: BatchStatus;
  createdAt?: string;
}

export interface EvidenceItem {
  description?: string;
  placeValue?: string;
  observedText?: string;
}

export interface Evidence {
  position?: string;
  rule?: string;
  items?: EvidenceItem[];
}

export interface AuditTrailEntry {
  eventId: string;
  eventType: string;
  createdAt: string;
  actorName?: string;
  metadata?: Record<string, unknown>;
}

export interface SubmissionToken {
  tokenId: string;
  tokenClass: string;
  value: string;
  ambiguity?: boolean;
  humanConfirmed?: boolean;
  confidence?: number;
  row?: number;
  column?: number;
  bbox?: number[] | { x: number; y: number; width: number; height: number };
}

export interface Submission {
  imageVersion?: string;
  canRetryProcessing?: boolean;
  id?: string;
  submissionId?: string;
  batchId: string;
  assignmentId?: string;
  assignmentTitle?: string;
  classId?: string;
  className?: string;
  studentName?: string;
  studentId?: string;
  imageUrl: string;
  status: SubmissionStatus;
  version?: number;
  teacherComment?: string;
  retakeReason?: string;
  undoExpiresAt?: string;
  canUndo?: boolean;
  recognitionConfidence?: number;
  diagnosisConfidence?: number;
  suggestedScore?: number;
  maxScore?: number;
  gradeProposal?: { score: number; confidence: number; metadata: any };
  teacherScore?: number;
  teacherReason?: string;
  decision?: string;
  confidenceBundle?: { recognition?: number; structure?: number; diagnosis?: number };
  validation?: { isValid?: boolean; diagnosisState?: string; reason?: string; errorColumnIndex?: number };
  evidence?: Evidence;
  recognizedExercise?: {
    expression?: string;
    rawExpression?: string;
    tokens?: SubmissionToken[];
    corrections?: unknown[];
    operationType?: string;
  };
  studentFeedback?: { title?: string; hint?: string; revealAnswer?: boolean };
  auditTrail?: AuditTrailEntry[];
  recognizedText?: string;
}

export type ReviewQueueItem = Pick<
  Submission,
  'id' | 'submissionId' | 'studentName' | 'status' | 'maxScore' | 'suggestedScore' | 'recognitionConfidence' | 'diagnosisConfidence' | 'evidence'
>;

export type DashboardRange = 'today' | '7d' | '30d';

export interface DailyActivityPoint {
  date: string;
  label: string;
  submissions: number;
  reviewed: number;
}

export interface CommonErrorSummary {
  code: string;
  label: string;
  count: number;
}

export interface AttentionStudentSummary {
  studentId: string;
  studentName: string;
  classId?: string;
  className?: string;
  reason: string;
  flaggedCount: number;
  latestSubmissionId?: string;
}

export interface PendingReviewSummary {
  submissionId: string;
  batchId?: string;
  studentName: string;
  className?: string;
  assignmentTitle?: string;
  status: string;
  reason: string;
  createdAt: string;
}

export interface OpenAssignmentSummary {
  assignmentId: string;
  classId: string;
  className?: string;
  title: string;
  operationType: string;
  submissionCount: number;
  createdAt: string;
}

export interface OpenQuizSummary {
  quizId: string;
  title: string;
  className?: string;
  status: string;
}

export interface SupportedScopeInfo {
  operations: string[];
  minDigits: number;
  maxDigits: number;
  gradeLevels: number[];
  autoGradableSummary: string;
  outOfScopeSummary: string;
  feedbackNotice: string;
}

export interface DashboardStats {
  totalToday: number;
  completed: number;
  reviewRequired: number;
  nextReviewBatchId?: string;
  recentBatches: Batch[];
  range?: DashboardRange;
  classId?: string | null;
  totalClasses?: number;
  totalStudents?: number;
  activeStudents?: number;
  pendingReview?: number;
  openAssignments?: number;
  needsAttentionCount?: number;
  hasAnyData?: boolean;
  dailyActivity?: DailyActivityPoint[];
  commonErrors?: CommonErrorSummary[];
  attentionStudents?: AttentionStudentSummary[];
  pendingReviewItems?: PendingReviewSummary[];
  openAssignmentList?: OpenAssignmentSummary[];
  openQuizList?: OpenQuizSummary[];
  supportedScope?: SupportedScopeInfo;
}

// Day 2: Classes, Join Requests, CSV Import & Student Profiles
export interface JoinRequestItem {
  requestId: string;
  classId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  gradeLevel?: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface ImportStudentRow {
  rowNumber: number;
  studentId?: string;
  email: string;
  displayName?: string;
  status: 'READY' | 'SKIPPED' | 'ERROR';
  message: string;
}

export interface ImportStudentsResult {
  dryRun: boolean;
  totalRows: number;
  readyCount: number;
  skippedCount: number;
  errorCount: number;
  committedCount: number;
  rows: ImportStudentRow[];
}

export interface StudentClassRef {
  classId: string;
  className: string;
  gradeLevel?: number;
}

export interface TeacherStudentSummary {
  studentId: string;
  displayName: string;
  email: string;
  gradeLevel?: number;
  active: boolean;
  classes: StudentClassRef[];
  submissionCount: number;
  reviewedCount: number;
  pendingReviewCount: number;
  averageScorePercent?: number | null;
  lastActiveAt?: string;
}

export interface StudentSubmissionRow {
  submissionId: string;
  batchId?: string;
  assignmentId?: string;
  assignmentTitle?: string;
  classId?: string;
  className?: string;
  status: string;
  recognizedText?: string;
  suggestedScore?: number;
  finalScore?: number;
  maxScore?: number;
  teacherReason?: string;
  createdAt: string;
}

export interface StudentQuizAttemptRow {
  attemptId: string;
  quizId: string;
  quizTitle: string;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  submittedAt: string;
}

export interface TeacherNoteItem {
  noteId: string;
  classId?: string;
  content: string;
  createdAt: string;
}

export interface TeacherStudentProfile {
  studentId: string;
  displayName: string;
  email: string;
  gradeLevel?: number;
  active: boolean;
  classes: StudentClassRef[];
  submissionCount: number;
  reviewedCount: number;
  pendingReviewCount: number;
  averageScorePercent?: number | null;
  quizAttemptCount: number;
  lastActiveAt?: string;
  submissions: StudentSubmissionRow[];
  quizAttempts: StudentQuizAttemptRow[];
  commonErrors: { label: string; count: number }[];
  notes: TeacherNoteItem[];
}

// Day 3: Global Review Queue, Digit Recompute, Bulk Actions
export interface GlobalReviewQueueItem {
  submissionId: string;
  batchId?: string;
  assignmentId?: string;
  assignmentTitle?: string;
  classId?: string;
  className?: string;
  studentId?: string;
  studentName: string;
  status: string;
  reasonCategory: 'LOW_CONFIDENCE_DIGIT' | 'POOR_IMAGE' | 'OUT_OF_SCOPE' | 'AI_RULE_CONFLICT' | 'COMPLAINT';
  reasonLabel: string;
  version?: number;
  createdAt: string;
  waitSeconds: number;
  recognizedText?: string;
  suggestedScore?: number;
  maxScore: number;
  confidence?: number;
}

export interface GlobalReviewQueueResponse {
  totalPending: number;
  countsByReason: Record<string, number>;
  items: GlobalReviewQueueItem[];
}

export interface RecomputeTokensRequest {
  version?: number;
  corrections?: { tokenId: string; value: string }[];
  teacherComment?: string;
  aiFeedbackTitle?: string;
  aiFeedbackHint?: string;
  commit: boolean;
}

export interface RecomputeTokensResponse {
  committed: boolean;
  submissionId: string;
  version: number;
  status: string;
  beforeExpression: string;
  afterExpression: string;
  beforeValidation: Record<string, unknown>;
  afterValidation: Record<string, unknown>;
  evidence: Evidence;
  studentFeedback?: { title?: string; hint?: string; revealAnswer?: boolean };
  appliedDiffs: { tokenId: string; before: string; after: string }[];
}

export interface BulkReviewResult {
  succeededIds: string[];
  failed: Record<string, string>;
}

// Day 4: Extended Assignments, Quizzes & Library
export interface AssignmentTrackerRow {
  studentId: string;
  displayName: string;
  email: string;
  submissionCount: number;
  latestSubmissionId?: string;
  latestStatus: string;
  latestScore?: number;
  submittedAt?: string;
}

export interface AssignmentDetailResponse {
  assignment: Assignment;
  studentTracker: AssignmentTrackerRow[];
}

export interface TeacherQuizQuestion {
  questionId?: string;
  sortOrder?: number;
  questionType: 'MCQ' | 'NUMERIC';
  operationType?: string;
  difficulty?: string;
  prompt: string;
  operandA?: number;
  operandB?: number;
  operatorSymbol?: string;
  choices?: string[];
  correctAnswer: string;
  hint?: string;
  explanation?: string;
  points?: number;
  lessonId?: string;
}

export interface TeacherQuizSummary {
  quizId: string;
  classId?: string;
  className?: string;
  title: string;
  description?: string;
  gradeLevel?: number;
  status: 'DRAFT' | 'OPEN' | 'CLOSED';
  timeLimitMinutes?: number;
  shuffleQuestions: boolean;
  hintsEnabled: boolean;
  dueAt?: string;
  questionCount: number;
  attemptCount: number;
  averageScore?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherQuizDetail {
  quiz: TeacherQuizSummary;
  questions: TeacherQuizQuestion[];
}

export interface TeacherQuizAnalytics {
  quiz: TeacherQuizSummary;
  attemptCount: number;
  maxScore: number;
  averageScore: number;
  questions: {
    questionId: string;
    prompt: string;
    correctAnswer: string;
    answeredCount: number;
    correctCount: number;
    correctRatePercent: number;
    commonWrongAnswers: { answer: string; count: number }[];
  }[];
  attempts: {
    attemptId: string;
    studentId: string;
    studentName: string;
    score: number;
    maxScore: number;
    correctCount: number;
    totalQuestions: number;
    submittedAt: string;
  }[];
}

export interface LessonChapterSummary {
  chapterId: string;
  gradeLevel: number;
  title: string;
  icon: string;
  sortOrder: number;
}

export interface TeacherLesson {
  lessonId: string;
  chapterId: string;
  chapterTitle: string;
  gradeLevel: number;
  sortOrder: number;
  title: string;
  explanation: string;
  favorite: boolean;
  examples: { id: string; level: string; prompt: string; answer: string; hint?: string }[];
  practice: { id: string; prompt: string; answer: string; hint?: string }[];
}

export interface LessonCollection {
  collectionId: string;
  name: string;
  description?: string;
  lessonIds: string[];
  createdAt: string;
}

export interface LibraryCatalog {
  chapters: LessonChapterSummary[];
  lessons: TeacherLesson[];
  collections: LessonCollection[];
}

// Day 5: Reports, Notifications, Announcements & Sessions
export interface TeacherReportsResponse {
  totalSubmissions: number;
  reviewedCount: number;
  averageScorePercent?: number | null;
  activeWarningCount: number;
  progressOverTime: { date: string; label: string; submissions: number; reviewed: number; averageScorePercent?: number | null }[];
  errorBreakdown: { label: string; count: number; percent: number }[];
  heatmapTopics: string[];
  heatmap: {
    studentId: string;
    studentName: string;
    className: string;
    topicAverages: Record<string, number | null>;
    overallPercent?: number | null;
  }[];
  classComparison: {
    classId: string;
    className: string;
    gradeLevel?: number;
    studentCount: number;
    submissionCount: number;
    reviewedCount: number;
    averageScorePercent?: number | null;
  }[];
  earlyWarnings: {
    studentId: string;
    studentName: string;
    className: string;
    severity: 'HIGH' | 'MEDIUM';
    submissionCount: number;
    signals: string[];
  }[];
}

export interface PrintableStudentSummary {
  studentId: string;
  studentName: string;
  gradeLevel?: number;
  classNames: string[];
  generatedAt: string;
  totalSubmissions: number;
  totalQuizAttempts: number;
  averageScorePercent?: number | null;
  commonErrors: { label: string; count: number }[];
  recentSubmissions: {
    assignmentTitle: string;
    expression?: string;
    status: string;
    score?: number;
    maxScore: number;
    teacherNote?: string;
    createdAt: string;
  }[];
}

export interface TeacherNotificationItem {
  notificationId: string;
  type: string;
  title: string;
  body: string;
  linkPath?: string;
  referenceId?: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationsFeed {
  unreadCount: number;
  items: TeacherNotificationItem[];
}

export interface NotificationPreferences {
  notifyPendingReview: boolean;
  notifyRetakeOrComplaint: boolean;
  notifyLateSubmission: boolean;
  notifyQuizEnded: boolean;
  notifyEarlyWarning: boolean;
}

export interface TeacherAnnouncementItem {
  announcementId: string;
  classId: string;
  className: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface TeacherSessionItem {
  tokenId: string;
  createdAt: string;
  expiryDate: string;
  current: boolean;
}
