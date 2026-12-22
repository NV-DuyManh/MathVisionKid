import type {
  Assignment,
  Batch,
  Class,
  ClassDetail,
  DashboardRange,
  DashboardStats,
  MathType,
  ReviewQueueItem,
  Submission,
  TeacherProfile,
} from '../../types';

export interface TeacherService {
  login(email: string, password?: string): Promise<{ token: string }>;
  getMe(): Promise<TeacherProfile>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void>;
  getDashboard(options?: { classId?: string; range?: DashboardRange }): Promise<DashboardStats>;
  getClasses(): Promise<Class[]>;
  getClassDetail(classId: string): Promise<ClassDetail>;
  getAssignments(): Promise<Assignment[]>;
  getAssignmentRoster(assignmentId: string): Promise<{ id: string; name: string }[]>;
  createAssignment(
    classId: string,
    title: string,
    mathType: MathType,
    maxScore?: number,
    creationRequestId?: string,
  ): Promise<Assignment>;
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
  getSubmissionDetail(submissionId: string): Promise<Submission>;
  retakeSubmission(submissionId: string, image: Blob): Promise<void>;
  retrySubmissionProcessing(submissionId: string): Promise<void>;
  approveSubmission(submissionId: string): Promise<void>;
  overrideSubmission(submissionId: string, newScore: number, reason: string, imageLegible?: boolean): Promise<void>;
}
