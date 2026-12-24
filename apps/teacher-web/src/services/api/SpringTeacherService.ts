import type { TeacherService } from './TeacherService';
import apiClient from './apiClient';
import { establishTeacherSession } from './AuthTokenStore';
import type {
  Assignment,
  AssignmentDetailResponse,
  Batch,
  BulkReviewResult,
  Class,
  ClassDetail,
  DashboardRange,
  DashboardStats,
  Evidence,
  EvidenceItem,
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

type RawReviewMetrics = Pick<Submission, 'maxScore' | 'confidenceBundle' | 'validation'> & {
  gradeProposal?: { suggestedScore?: number; maxScore?: number };
  evidence?: unknown;
};

function evidenceText(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function normalizeEvidence(value: unknown): Evidence | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const evidence = value as Record<string, unknown>;
  const items = Array.isArray(evidence.items)
    ? evidence.items.flatMap((entry: unknown): EvidenceItem[] => {
        if (!entry || typeof entry !== 'object') return [];
        const item = entry as Record<string, unknown>;
        const description = evidenceText(item.description);
        const placeValue = evidenceText(item.placeValue);
        const observedText = evidenceText(item.observedText);
        return description || placeValue || observedText ? [{ description, placeValue, observedText }] : [];
      })
    : [];
  const [first] = items;
  if (first) return { items, rule: first.description, position: first.placeValue };

  const rule = evidenceText(evidence.rule);
  const position = evidenceText(evidence.position);
  return rule || position ? { rule, position } : undefined;
}

function normalizeReviewMetrics(detail: RawReviewMetrics) {
  const score = detail.gradeProposal?.suggestedScore;
  const scale = detail.gradeProposal?.maxScore;
  const maxScore = detail.maxScore;
  const suggestedScore =
    typeof score === 'number' &&
    typeof scale === 'number' &&
    Number.isFinite(scale) &&
    scale > 0 &&
    score >= 0 &&
    score <= scale &&
    typeof maxScore === 'number' &&
    Number.isFinite(maxScore) &&
    maxScore > 0
      ? Math.round((score / scale) * maxScore)
      : undefined;
  const percent = (value: unknown) => (typeof value === 'number' && value >= 0 && value <= 1 ? value * 100 : undefined);
  const validation = detail.validation;
  return {
    evidence: normalizeEvidence(detail.evidence),
    suggestedScore,
    recognitionConfidence: percent(detail.confidenceBundle?.recognition),
    diagnosisConfidence: percent(detail.confidenceBundle?.diagnosis),
    decision:
      validation?.diagnosisState === 'VALID' && validation?.isValid === true
        ? 'VALID'
        : validation?.diagnosisState === 'INVALID' && validation?.isValid === false
          ? 'INVALID'
          : 'UNCERTAIN',
  };
}

function normalizeClassDetail(data: any): ClassDetail {
  return {
    ...data,
    id: data.classId,
    students: Array.isArray(data.students)
      ? data.students.map((student: { userId: string; displayName: string; email?: string; gradeLevel?: number; active?: boolean }) => ({
          id: student.userId,
          name: student.displayName,
          email: student.email,
          gradeLevel: student.gradeLevel,
          active: student.active,
        }))
      : [],
  };
}

function normalizeAssignment(item: any): Assignment {
  return {
    ...item,
    id: item.assignmentId,
    mathType:
      item.operationType === 'ADDITION'
        ? 'VERTICAL_ADDITION'
        : item.operationType === 'SUBTRACTION'
          ? 'VERTICAL_SUBTRACTION'
          : item.operationType,
  };
}

class SpringTeacherServiceImpl implements TeacherService {
  async login(email: string, password?: string): Promise<{ token: string }> {
    const sessionId = await establishTeacherSession('/auth/login', { email, password });
    return { token: sessionId };
  }

  async getMe(): Promise<TeacherProfile> {
    const res = await apiClient.get('/teacher/me');
    return res.data;
  }

  async updateMe(displayName: string): Promise<TeacherProfile> {
    const res = await apiClient.put('/teacher/me', { displayName });
    return res.data;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.post('/teacher/me/change-password', { currentPassword, newPassword });
  }

  async requestPasswordReset(email: string): Promise<void> {
    await apiClient.post('/auth/password-reset/request', { email });
  }

  async confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/password-reset/confirm', { email, code, newPassword });
  }

  async getSessions(): Promise<TeacherSessionItem[]> {
    const res = await apiClient.get('/teacher/me/sessions');
    return Array.isArray(res.data) ? res.data : [];
  }

  async revokeSession(tokenId: string): Promise<void> {
    await apiClient.post(`/teacher/me/sessions/${encodeURIComponent(tokenId)}/revoke`);
  }

  async revokeOtherSessions(): Promise<{ revokedCount: number }> {
    const res = await apiClient.post('/teacher/me/sessions/revoke-others');
    return res.data;
  }

  async getDashboard(options?: { classId?: string; range?: DashboardRange }): Promise<DashboardStats> {
    const parts: string[] = [];
    if (options?.classId) parts.push(`classId=${encodeURIComponent(options.classId)}`);
    if (options?.range) parts.push(`range=${encodeURIComponent(options.range)}`);
    const url = parts.length > 0 ? `/teacher/dashboard?${parts.join('&')}` : '/teacher/dashboard';

    const res = await apiClient.get(url);
    const data = res.data ?? {};
    const { todayTotal, processedCount, reviewRequiredCount, nextReviewBatchId, recentBatches } = data;
    if (
      ![todayTotal, processedCount, reviewRequiredCount].every((value) => Number.isSafeInteger(value) && value >= 0) ||
      !Array.isArray(recentBatches)
    ) {
      throw new Error('Dữ liệu tổng quan chưa hợp lệ. Vui lòng thử lại.');
    }

    return {
      totalToday: todayTotal,
      completed: processedCount,
      reviewRequired: reviewRequiredCount,
      nextReviewBatchId: typeof nextReviewBatchId === 'string' ? nextReviewBatchId : undefined,
      recentBatches,
      range: data.range,
      classId: data.classId ?? null,
      totalClasses: typeof data.totalClasses === 'number' ? data.totalClasses : undefined,
      totalStudents: typeof data.totalStudents === 'number' ? data.totalStudents : undefined,
      activeStudents: typeof data.activeStudents === 'number' ? data.activeStudents : undefined,
      pendingReview: typeof data.pendingReview === 'number' ? data.pendingReview : undefined,
      openAssignments: typeof data.openAssignments === 'number' ? data.openAssignments : undefined,
      needsAttentionCount: typeof data.needsAttentionCount === 'number' ? data.needsAttentionCount : undefined,
      hasAnyData: typeof data.hasAnyData === 'boolean' ? data.hasAnyData : undefined,
      dailyActivity: Array.isArray(data.dailyActivity) ? data.dailyActivity : undefined,
      commonErrors: Array.isArray(data.commonErrors) ? data.commonErrors : undefined,
      attentionStudents: Array.isArray(data.attentionStudents) ? data.attentionStudents : undefined,
      pendingReviewItems: Array.isArray(data.pendingReviewItems) ? data.pendingReviewItems : undefined,
      openAssignmentList: Array.isArray(data.openAssignmentList) ? data.openAssignmentList : undefined,
      openQuizList: Array.isArray(data.openQuizList) ? data.openQuizList : undefined,
      supportedScope: data.supportedScope && typeof data.supportedScope === 'object' ? data.supportedScope : undefined,
    };
  }

  async getClasses(options?: { archived?: 'active' | 'archived' | 'all'; gradeLevel?: number; q?: string }): Promise<Class[]> {
    const params = new URLSearchParams();
    if (options?.archived) params.set('archived', options.archived);
    if (typeof options?.gradeLevel === 'number') params.set('gradeLevel', String(options.gradeLevel));
    if (options?.q) params.set('q', options.q);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/classes?${qs}` : '/teacher/classes');
    return res.data.map((item: Class) => ({ ...item, id: item.classId }));
  }

  async getClassDetail(classId: string): Promise<ClassDetail> {
    const { data } = await apiClient.get(`/teacher/classes/${encodeURIComponent(classId)}`);
    return normalizeClassDetail(data);
  }

  async createClass(payload: { name: string; gradeLevel: number; academicYear?: string; description?: string }): Promise<ClassDetail> {
    const { data } = await apiClient.post('/teacher/classes', payload);
    return normalizeClassDetail(data);
  }

  async updateClass(
    classId: string,
    payload: { name?: string; gradeLevel?: number; academicYear?: string; description?: string; joinCodeEnabled?: boolean },
  ): Promise<ClassDetail> {
    const { data } = await apiClient.patch(`/teacher/classes/${encodeURIComponent(classId)}`, payload);
    return normalizeClassDetail(data);
  }

  async archiveClass(classId: string): Promise<ClassDetail> {
    const { data } = await apiClient.post(`/teacher/classes/${encodeURIComponent(classId)}/archive`);
    return normalizeClassDetail(data);
  }

  async unarchiveClass(classId: string): Promise<ClassDetail> {
    const { data } = await apiClient.post(`/teacher/classes/${encodeURIComponent(classId)}/unarchive`);
    return normalizeClassDetail(data);
  }

  async regenerateJoinCode(classId: string): Promise<ClassDetail> {
    const { data } = await apiClient.post(`/teacher/classes/${encodeURIComponent(classId)}/join-code/regenerate`);
    return normalizeClassDetail(data);
  }

  async toggleJoinCode(classId: string, enabled?: boolean): Promise<ClassDetail> {
    const { data } = await apiClient.post(`/teacher/classes/${encodeURIComponent(classId)}/join-code/toggle`, { enabled });
    return normalizeClassDetail(data);
  }

  async getJoinRequests(classId: string): Promise<JoinRequestItem[]> {
    const res = await apiClient.get(`/teacher/classes/${encodeURIComponent(classId)}/join-requests`);
    return Array.isArray(res.data) ? res.data : [];
  }

  async approveJoinRequest(classId: string, requestId: string): Promise<JoinRequestItem> {
    const res = await apiClient.post(
      `/teacher/classes/${encodeURIComponent(classId)}/join-requests/${encodeURIComponent(requestId)}/approve`,
    );
    return res.data;
  }

  async rejectJoinRequest(classId: string, requestId: string): Promise<JoinRequestItem> {
    const res = await apiClient.post(
      `/teacher/classes/${encodeURIComponent(classId)}/join-requests/${encodeURIComponent(requestId)}/reject`,
    );
    return res.data;
  }

  async addStudentToClass(classId: string, payload: { email?: string; studentId?: string }): Promise<ClassDetail> {
    const { data } = await apiClient.post(`/teacher/classes/${encodeURIComponent(classId)}/students`, payload);
    return normalizeClassDetail(data);
  }

  async importStudents(classId: string, csvText: string, dryRun: boolean): Promise<ImportStudentsResult> {
    const res = await apiClient.post(`/teacher/classes/${encodeURIComponent(classId)}/import-students`, {
      csvText,
      dryRun,
    });
    return res.data;
  }

  async removeStudentFromClass(classId: string, studentId: string): Promise<ClassDetail> {
    const { data } = await apiClient.delete(
      `/teacher/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
    );
    return normalizeClassDetail(data);
  }

  async transferStudent(sourceClassId: string, studentId: string, targetClassId: string): Promise<ClassDetail> {
    const { data } = await apiClient.post(
      `/teacher/classes/${encodeURIComponent(sourceClassId)}/students/${encodeURIComponent(studentId)}/transfer`,
      { targetClassId },
    );
    return normalizeClassDetail(data);
  }

  async getStudents(options?: { classId?: string; gradeLevel?: number; q?: string }): Promise<TeacherStudentSummary[]> {
    const params = new URLSearchParams();
    if (options?.classId) params.set('classId', options.classId);
    if (typeof options?.gradeLevel === 'number') params.set('gradeLevel', String(options.gradeLevel));
    if (options?.q) params.set('q', options.q);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/students?${qs}` : '/teacher/students');
    return Array.isArray(res.data) ? res.data : [];
  }

  async getStudentProfile(studentId: string): Promise<TeacherStudentProfile> {
    const res = await apiClient.get(`/teacher/students/${encodeURIComponent(studentId)}`);
    return res.data;
  }

  async addStudentNote(studentId: string, content: string, classId?: string): Promise<TeacherNoteItem> {
    const res = await apiClient.post(`/teacher/students/${encodeURIComponent(studentId)}/notes`, { content, classId });
    return res.data;
  }

  async deleteStudentNote(studentId: string, noteId: string): Promise<void> {
    await apiClient.delete(
      `/teacher/students/${encodeURIComponent(studentId)}/notes/${encodeURIComponent(noteId)}`,
    );
  }

  async getAssignments(options?: { classId?: string; status?: string }): Promise<Assignment[]> {
    const params = new URLSearchParams();
    if (options?.classId) params.set('classId', options.classId);
    if (options?.status) params.set('status', options.status);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/assignments?${qs}` : '/teacher/assignments');
    return res.data.map(normalizeAssignment);
  }

  async getAssignmentDetail(assignmentId: string): Promise<AssignmentDetailResponse> {
    const res = await apiClient.get(`/teacher/assignments/${encodeURIComponent(assignmentId)}`);
    return {
      assignment: normalizeAssignment(res.data.assignment),
      studentTracker: Array.isArray(res.data.studentTracker) ? res.data.studentTracker : [],
    };
  }

  async getAssignmentRoster(assignmentId: string): Promise<{ id: string; name: string }[]> {
    const assignment = await apiClient.get(`/teacher/assignments/${encodeURIComponent(assignmentId)}`);
    const classId = assignment.data?.assignment?.classId || assignment.data?.classId;
    const classroom = await this.getClassDetail(classId);
    return classroom.students;
  }

  async createAssignment(
    classId: string,
    title: string,
    mathType: MathType | string,
    maxScore = 10,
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
  ): Promise<Assignment> {
    const res = await apiClient.post('/teacher/assignments', {
      classId,
      title,
      operationType: mathType,
      maxScore,
      creationRequestId,
      ...extra,
    });
    return normalizeAssignment(res.data);
  }

  async updateAssignment(assignmentId: string, payload: Record<string, unknown>): Promise<Assignment> {
    const res = await apiClient.patch(`/teacher/assignments/${encodeURIComponent(assignmentId)}`, payload);
    return normalizeAssignment(res.data);
  }

  async cloneAssignment(assignmentId: string, targetClassId?: string): Promise<Assignment> {
    const res = await apiClient.post(`/teacher/assignments/${encodeURIComponent(assignmentId)}/clone`, {
      targetClassId: targetClassId || null,
    });
    return normalizeAssignment(res.data);
  }

  async closeAssignment(assignmentId: string): Promise<Assignment> {
    const res = await apiClient.post(`/teacher/assignments/${encodeURIComponent(assignmentId)}/close`);
    return normalizeAssignment(res.data);
  }

  async extendAssignment(assignmentId: string, dueAt: string): Promise<Assignment> {
    const res = await apiClient.post(`/teacher/assignments/${encodeURIComponent(assignmentId)}/extend`, { dueAt });
    return normalizeAssignment(res.data);
  }

  async remindAssignment(assignmentId: string): Promise<{ remindedCount: number; unsubmittedStudents: string[] }> {
    const res = await apiClient.post(`/teacher/assignments/${encodeURIComponent(assignmentId)}/remind`);
    return res.data;
  }

  async getBatches(): Promise<Batch[]> {
    const res = await apiClient.get('/teacher/batches');
    return Array.isArray(res.data) ? res.data : [];
  }

  async createBatch(assignmentId: string, imagesCount: number, creationRequestId?: string): Promise<Batch> {
    const res = await apiClient.post('/teacher/batches', { assignmentId, totalCount: imagesCount, creationRequestId });
    return res.data;
  }

  async uploadImages(
    batchId: string,
    files: File[],
    mappings?: { fileIndex: number; studentId: string }[],
    onProgress?: (percentage: number) => void,
  ): Promise<void> {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('images', file);
    });
    if (mappings) {
      formData.append('manifest', JSON.stringify(mappings));
    }
    await apiClient.post(`/teacher/batches/${batchId}/submissions`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (
          onProgress &&
          typeof progressEvent.total === 'number' &&
          Number.isFinite(progressEvent.total) &&
          progressEvent.total > 0 &&
          Number.isFinite(progressEvent.loaded)
        ) {
          const percent = Math.min(100, Math.max(0, Math.round((progressEvent.loaded * 100) / progressEvent.total)));
          onProgress(percent);
        }
      },
    });
  }

  async getBatchStatus(batchId: string): Promise<Batch> {
    const res = await apiClient.get(`/teacher/batches/${batchId}`);
    return res.data;
  }

  async getReviewQueue(batchId: string): Promise<ReviewQueueItem[]> {
    const res = await apiClient.get<(ReviewQueueItem & RawReviewMetrics)[]>(
      `/teacher/batches/${encodeURIComponent(batchId)}/review-summary`,
    );
    return res.data.map((detail) => ({ ...detail, ...normalizeReviewMetrics(detail) }));
  }

  async getGlobalReviewQueue(options?: { classId?: string; reason?: string; status?: string; sort?: string }): Promise<GlobalReviewQueueResponse> {
    const params = new URLSearchParams();
    if (options?.classId) params.set('classId', options.classId);
    if (options?.reason) params.set('reason', options.reason);
    if (options?.status) params.set('status', options.status);
    if (options?.sort) params.set('sort', options.sort);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/review-queue?${qs}` : '/teacher/review-queue');
    return res.data;
  }

  async bulkReview(action: 'APPROVE' | 'REQUEST_RETAKE', submissionIds: string[], reason?: string): Promise<BulkReviewResult> {
    const res = await apiClient.post('/teacher/review-queue/bulk', { action, submissionIds, reason });
    return res.data;
  }

  async getSubmissionDetail(submissionId: string): Promise<Submission> {
    const res = await apiClient.get(`/teacher/submissions/${submissionId}`);
    return { ...res.data, ...normalizeReviewMetrics(res.data) };
  }

  async recomputeTokens(submissionId: string, payload: RecomputeTokensRequest): Promise<RecomputeTokensResponse> {
    const res = await apiClient.post(`/teacher/submissions/${encodeURIComponent(submissionId)}/recompute-tokens`, payload);
    return res.data;
  }

  async requestRetake(submissionId: string, reason: string, version?: number): Promise<void> {
    await apiClient.post(`/teacher/submissions/${encodeURIComponent(submissionId)}/request-retake`, { reason, version });
  }

  async markOutOfScope(submissionId: string, reason: string, version?: number): Promise<void> {
    await apiClient.post(`/teacher/submissions/${encodeURIComponent(submissionId)}/mark-out-of-scope`, { reason, version });
  }

  async undoSubmissionDecision(submissionId: string): Promise<void> {
    await apiClient.post(`/teacher/submissions/${encodeURIComponent(submissionId)}/undo`);
  }

  async retakeSubmission(submissionId: string, image: Blob): Promise<void> {
    const body = new FormData();
    body.append('image', image, 'anh-chup-lai.jpg');
    await apiClient.post(`/teacher/submissions/${encodeURIComponent(submissionId)}/retake`, body);
  }

  async retrySubmissionProcessing(submissionId: string): Promise<void> {
    await apiClient.post(`/teacher/submissions/${encodeURIComponent(submissionId)}/retry-processing`);
  }

  async approveSubmission(submissionId: string): Promise<void> {
    await apiClient.post(`/teacher/submissions/${submissionId}/approve`, { acceptProposal: true });
  }

  async overrideSubmission(submissionId: string, newScore: number, reason: string, imageLegible?: boolean): Promise<void> {
    await apiClient.post(`/teacher/submissions/${submissionId}/override`, {
      score: newScore,
      reason,
      ...(imageLegible === true ? { imageLegible: true } : {}),
    });
  }

  async getQuizzes(options?: { classId?: string; status?: string }): Promise<TeacherQuizSummary[]> {
    const params = new URLSearchParams();
    if (options?.classId) params.set('classId', options.classId);
    if (options?.status) params.set('status', options.status);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/quizzes?${qs}` : '/teacher/quizzes');
    return Array.isArray(res.data) ? res.data : [];
  }

  async getQuiz(quizId: string): Promise<TeacherQuizDetail> {
    const res = await apiClient.get(`/teacher/quizzes/${encodeURIComponent(quizId)}`);
    return res.data;
  }

  async createQuiz(payload: Record<string, unknown>): Promise<TeacherQuizDetail> {
    const res = await apiClient.post('/teacher/quizzes', payload);
    return res.data;
  }

  async updateQuiz(quizId: string, payload: Record<string, unknown>): Promise<TeacherQuizDetail> {
    const res = await apiClient.put(`/teacher/quizzes/${encodeURIComponent(quizId)}`, payload);
    return res.data;
  }

  async openQuiz(quizId: string): Promise<TeacherQuizSummary> {
    const res = await apiClient.post(`/teacher/quizzes/${encodeURIComponent(quizId)}/open`);
    return res.data;
  }

  async closeQuiz(quizId: string): Promise<TeacherQuizSummary> {
    const res = await apiClient.post(`/teacher/quizzes/${encodeURIComponent(quizId)}/close`);
    return res.data;
  }

  async deleteQuiz(quizId: string): Promise<void> {
    await apiClient.delete(`/teacher/quizzes/${encodeURIComponent(quizId)}`);
  }

  async getQuizAnalytics(quizId: string): Promise<TeacherQuizAnalytics> {
    const res = await apiClient.get(`/teacher/quizzes/${encodeURIComponent(quizId)}/analytics`);
    return res.data;
  }

  async generateQuizQuestions(payload: {
    operationType: string;
    difficulty: string;
    gradeLevel: number;
    count: number;
    questionType: 'MCQ' | 'NUMERIC';
  }): Promise<TeacherQuizQuestion[]> {
    const res = await apiClient.post('/teacher/quizzes/generate-questions', payload);
    return Array.isArray(res.data) ? res.data : [];
  }

  async getLibraryCatalog(options?: { gradeLevel?: number; chapterId?: string; q?: string; favoritesOnly?: boolean }): Promise<LibraryCatalog> {
    const params = new URLSearchParams();
    if (typeof options?.gradeLevel === 'number') params.set('gradeLevel', String(options.gradeLevel));
    if (options?.chapterId) params.set('chapterId', options.chapterId);
    if (options?.q) params.set('q', options.q);
    if (options?.favoritesOnly) params.set('favoritesOnly', 'true');
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/library?${qs}` : '/teacher/library');
    return res.data;
  }

  async getLessonDetail(lessonId: string): Promise<TeacherLesson> {
    const res = await apiClient.get(`/teacher/library/${encodeURIComponent(lessonId)}`);
    return res.data;
  }

  async toggleLessonFavorite(lessonId: string, favorite: boolean): Promise<void> {
    if (favorite) {
      await apiClient.post(`/teacher/library/${encodeURIComponent(lessonId)}/favorite`);
    } else {
      await apiClient.delete(`/teacher/library/${encodeURIComponent(lessonId)}/favorite`);
    }
  }

  async createLessonCollection(name: string, description?: string): Promise<LessonCollection> {
    const res = await apiClient.post('/teacher/library/collections', { name, description });
    return res.data;
  }

  async addLessonToCollection(collectionId: string, lessonId: string): Promise<LessonCollection> {
    const res = await apiClient.post(
      `/teacher/library/collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(lessonId)}`,
    );
    return res.data;
  }

  async removeLessonFromCollection(collectionId: string, lessonId: string): Promise<void> {
    await apiClient.delete(
      `/teacher/library/collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(lessonId)}`,
    );
  }

  async deleteLessonCollection(collectionId: string): Promise<void> {
    await apiClient.delete(`/teacher/library/collections/${encodeURIComponent(collectionId)}`);
  }

  async getReports(options?: { classId?: string; range?: '7d' | '30d' | '90d' }): Promise<TeacherReportsResponse> {
    const params = new URLSearchParams();
    if (options?.classId) params.set('classId', options.classId);
    if (options?.range) params.set('range', options.range);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/reports?${qs}` : '/teacher/reports');
    return res.data;
  }

  async exportReportsCsv(options?: { classId?: string; range?: '7d' | '30d' | '90d' }): Promise<Blob> {
    const params = new URLSearchParams();
    if (options?.classId) params.set('classId', options.classId);
    if (options?.range) params.set('range', options.range);
    const qs = params.toString();
    const res = await apiClient.get(qs ? `/teacher/reports/export.csv?${qs}` : '/teacher/reports/export.csv', {
      responseType: 'blob',
    });
    return res.data;
  }

  async getPrintableStudentReport(studentId: string): Promise<PrintableStudentSummary> {
    const res = await apiClient.get(`/teacher/reports/students/${encodeURIComponent(studentId)}/export-summary`);
    return res.data;
  }

  async getNotifications(): Promise<NotificationsFeed> {
    const res = await apiClient.get('/teacher/notifications');
    return res.data;
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    await apiClient.post(`/teacher/notifications/${encodeURIComponent(notificationId)}/read`);
  }

  async markAllNotificationsRead(): Promise<void> {
    await apiClient.post('/teacher/notifications/read-all');
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    const res = await apiClient.get('/teacher/notifications/preferences');
    return res.data;
  }

  async updateNotificationPreferences(payload: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
    const res = await apiClient.put('/teacher/notifications/preferences', payload);
    return res.data;
  }

  async getAnnouncements(classId?: string): Promise<TeacherAnnouncementItem[]> {
    const qs = classId ? `?classId=${encodeURIComponent(classId)}` : '';
    const res = await apiClient.get(`/teacher/announcements${qs}`);
    return Array.isArray(res.data) ? res.data : [];
  }

  async createAnnouncement(classId: string, title: string, content: string): Promise<TeacherAnnouncementItem> {
    const res = await apiClient.post('/teacher/announcements', { classId, title, content });
    return res.data;
  }
}

export const SpringTeacherService = new SpringTeacherServiceImpl();
