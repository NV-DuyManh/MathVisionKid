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
  studentCount: number;
}

export interface ClassDetail extends Class {
  gradeLevel?: number;
  academicYear?: string;
  students: { id: string; name: string }[];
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
  title: string;
  mathType: MathType;
  maxScore?: number;
  createdAt?: string;
  status?: string;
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

export interface Submission {
  imageVersion?: string;
  canRetryProcessing?: boolean;
  id?: string;
  submissionId?: string;
  batchId: string;
  studentName?: string;
  studentId?: string;
  imageUrl: string;
  status: SubmissionStatus;
  recognitionConfidence?: number;
  diagnosisConfidence?: number;
  suggestedScore?: number;
  maxScore?: number;
  gradeProposal?: { score: number; confidence: number; metadata: any };
  teacherScore?: number;
  teacherReason?: string;
  decision?: string;
  confidenceBundle?: { recognition?: number; structure?: number; diagnosis?: number };
  validation?: { isValid?: boolean; diagnosisState?: string };
  evidence?: Evidence;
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
