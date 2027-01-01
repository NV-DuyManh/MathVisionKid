import apiClient from './apiClient';

export interface ExamPeriodCounts {
  missing: number;
  analyzing: number;
  needsReview: number;
  finalized: number;
  published: number;
}

export interface ExamPeriodSummary {
  examPeriodId: string;
  classId: string;
  className: string;
  title: string;
  sourceMode: 'PAPER_EXAM' | 'TIMED_HOMEWORK';
  status: string;
  publishedSpecVersion?: number | null;
  lockTutorDuringWork: boolean;
  workOpensAt?: string | null;
  workClosesAt?: string | null;
  durationMinutes?: number | null;
  uploadGraceMinutes?: number | null;
  counts: ExamPeriodCounts;
  createdAt: string;
}

export interface ExamQuestionSpec {
  questionId?: string;
  questionCode: string;
  displayOrder: number;
  variantCode: string;
  promptText: string;
  normalizedExpression?: string | null;
  referenceAnswer?: string | null;
  maxScore: number;
  criteriaJson?: string;
  discrepancyNote?: string | null;
  discrepancyResolved: boolean;
}

export interface ExamSourcePageDto {
  sourcePageId: string;
  assetId?: string;
  assetRole: 'PROMPT_DOC' | 'ANSWER_KEY_DOC' | 'PAPER_PAGE';
  variantCode: string;
  pageIndex: number;
  widthPx: number;
  heightPx: number;
  extractedText: string;
}

export interface ExamPeriodDetail extends ExamPeriodSummary {
  activeSpecVersion?: {
    specVersionId: string;
    versionNumber: number;
    status: string;
    hasVariants: boolean;
    confirmedAt?: string;
  };
  assets?: {
    assetId: string;
    assetRole: string;
    variantCode: string;
    originalFilename: string;
    pageCount: number;
    parseStatus: string;
  }[];
  sourcePages?: ExamSourcePageDto[];
  questions?: ExamQuestionSpec[];
  submissions?: {
    examSubmissionId: string;
    studentId?: string | null;
    studentName: string;
    sourceChannel: 'TEACHER_PAPER_UPLOAD' | 'STUDENT_TIMED_UPLOAD';
    variantCode: string;
    status: string;
    exceptionReason?: string | null;
    pageCount: number;
    currentPublishedVersionId?: string | null;
  }[];
  exceptionPages?: {
    pageId: string;
    examSubmissionId: string;
    exceptionFlag: string;
    variantCode: string;
    pageOrder: number;
  }[];
  studentOverrides?: {
    overrideId: string;
    studentId: string;
    studentName: string;
    extraDurationMinutes: number;
    customWorkClosesAt?: string | null;
    customUploadGraceMinutes?: number | null;
    extraSubmitUntil?: string | null;
    reason?: string | null;
  }[];
  roster?: { studentId: string; displayName: string; email: string }[];
  acceptedFiles?: { assetId: string; filename: string; variantCode: string; pageCount: number }[];
  rejectedFiles?: { filename: string; reason: string }[];
  uploadedPages?: unknown[];
  publishedNowCount?: number;
}

export interface ExamErrorAnnotationDto {
  annotationId?: string;
  questionId: string;
  pageId: string;
  pageVersion: number;
  x: number;
  y: number;
  w: number;
  h: number;
  commentText: string;
  sourceType?: string;
}

export interface ExamSubmissionDetail {
  examSubmissionId: string;
  examPeriodId: string;
  examTitle: string;
  studentId?: string | null;
  studentName: string;
  sourceChannel: 'TEACHER_PAPER_UPLOAD' | 'STUDENT_TIMED_UPLOAD';
  variantCode: string;
  specVersionNumber: number;
  status: string;
  lockVersion: number;
  currentPublishedVersionId?: string | null;
  pages: {
    pageId: string;
    pageOrder: number;
    pageVersion: number;
    widthPx: number;
    heightPx: number;
    orientationDeg: number;
    exceptionFlag?: string;
  }[];
  questions: {
    questionId: string;
    questionCode: string;
    displayOrder: number;
    promptText: string;
    normalizedExpression?: string | null;
    referenceAnswer?: string | null;
    maxScore: number;
    criteriaJson: string;
    ocrTranscript?: string | null;
    aiProposedScore?: number | null;
    aiStatus: string;
    aiReason?: string | null;
    teacherScore?: number | null;
    teacherCriteriaScoresJson: string;
    teacherComment?: string | null;
    gradeStatus: string;
  }[];
  annotations: ExamErrorAnnotationDto[];
  gradeHistory: {
    gradeVersionId: string;
    versionNumber: number;
    totalScore: number;
    maxScore: number;
    editClassification: string;
    reason?: string | null;
    isPublished: boolean;
    publishedAt?: string | null;
    createdAt: string;
  }[];
  recheckRequests: {
    recheckId: string;
    questionId?: string | null;
    studentName: string;
    reason: string;
    status: string;
    teacherResponse?: string | null;
    beforeScore?: number | null;
    afterScore?: number | null;
    createdAt: string;
    resolvedAt?: string | null;
  }[];
}

export const examApi = {
  async listPeriods(): Promise<ExamPeriodSummary[]> {
    const { data } = await apiClient.get('/teacher/assessments');
    return data;
  },
  async createPeriod(payload: {
    creationRequestId?: string;
    classId: string;
    title: string;
    sourceMode: 'PAPER_EXAM' | 'TIMED_HOMEWORK';
    lockTutorDuringWork?: boolean;
    workOpensAt?: string;
    workClosesAt?: string;
    durationMinutes?: number;
    uploadGraceMinutes?: number;
  }): Promise<ExamPeriodSummary> {
    const { data } = await apiClient.post('/teacher/assessments', payload);
    return data;
  },
  async getPeriod(examPeriodId: string): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.get(`/teacher/assessments/${encodeURIComponent(examPeriodId)}`);
    return data;
  },
  async uploadSpecAssets(
    examPeriodId: string,
    assetRole: 'PROMPT_DOC' | 'ANSWER_KEY_DOC',
    variantCode: string,
    files: File[],
  ): Promise<ExamPeriodDetail> {
    const fd = new FormData();
    fd.append('assetRole', assetRole);
    fd.append('variantCode', variantCode || 'DEFAULT');
    files.forEach((f) => fd.append('files', f));
    const { data } = await apiClient.post(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/spec/assets`, fd);
    return data;
  },
  async deleteSpecAsset(examPeriodId: string, assetId: string): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.delete(
      `/teacher/assessments/${encodeURIComponent(examPeriodId)}/spec/assets/${encodeURIComponent(assetId)}`,
    );
    return data;
  },
  async deletePeriod(examPeriodId: string): Promise<void> {
    await apiClient.delete(`/teacher/assessments/${encodeURIComponent(examPeriodId)}`);
  },
  async saveSpec(
    examPeriodId: string,
    payload: {
      hasVariants: boolean;
      confirmAndLock: boolean;
      questions: {
        questionCode: string;
        displayOrder: number;
        variantCode: string;
        promptText: string;
        normalizedExpression?: string | null;
        referenceAnswer?: string | null;
        maxScore: number;
        criteria: { label: string; maxPoints: number }[];
        discrepancyNote?: string | null;
        discrepancyResolved: boolean;
      }[];
    },
  ): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.put(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/spec`, payload);
    return data;
  },
  async updateSchedule(
    examPeriodId: string,
    payload: {
      lockTutorDuringWork: boolean;
      workOpensAt: string;
      workClosesAt: string;
      durationMinutes: number;
      uploadGraceMinutes: number;
    },
  ): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.put(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/schedule`, payload);
    return data;
  },
  async upsertOverride(
    examPeriodId: string,
    payload: {
      studentId: string;
      extraDurationMinutes?: number;
      customWorkClosesAt?: string | null;
      customUploadGraceMinutes?: number | null;
      extraSubmitUntil?: string | null;
      reason?: string | null;
    },
  ): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.put(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/overrides`, payload);
    return data;
  },
  async uploadPaperPages(examPeriodId: string, files: File[]): Promise<ExamPeriodDetail> {
    // Chunk by 20 files per HTTP request so > 30 students upload cleanly within proxy/multipart limits
    let latest: ExamPeriodDetail | null = null;
    const chunkSize = 20;
    for (let i = 0; i < files.length; i += chunkSize) {
      const chunk = files.slice(i, i + chunkSize);
      const fd = new FormData();
      chunk.forEach((f) => fd.append('files', f));
      const { data } = await apiClient.post(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/paper-pages`, fd);
      latest = data;
    }
    return latest || this.getPeriod(examPeriodId);
  },
  async assignExceptionPage(
    examPeriodId: string,
    pageId: string,
    payload: { studentId: string; variantCode: string; pageOrder: number },
  ): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.put(
      `/teacher/assessments/${encodeURIComponent(examPeriodId)}/paper-pages/${encodeURIComponent(pageId)}/assign`,
      payload,
    );
    return data;
  },
  async fetchProtectedBlobUrl(path: string): Promise<string> {
    const res = await apiClient.get(path, { responseType: 'blob' });
    return URL.createObjectURL(res.data);
  },
  async getSubmissionDetail(examSubmissionId: string): Promise<ExamSubmissionDetail> {
    const { data } = await apiClient.get(`/teacher/assessments/submissions/${encodeURIComponent(examSubmissionId)}`);
    return data;
  },
  async analyzeSubmission(examSubmissionId: string): Promise<ExamSubmissionDetail> {
    const { data } = await apiClient.post(`/teacher/assessments/submissions/${encodeURIComponent(examSubmissionId)}/analyze`);
    return data;
  },
  async rotatePage(examSubmissionId: string, pageId: string, deg = 90): Promise<ExamSubmissionDetail> {
    const { data } = await apiClient.post(
      `/teacher/assessments/submissions/${encodeURIComponent(examSubmissionId)}/pages/${encodeURIComponent(pageId)}/rotate?deg=${deg}`,
    );
    return data;
  },
  async replacePage(examSubmissionId: string, pageId: string, file: File): Promise<ExamSubmissionDetail> {
    const fd = new FormData();
    fd.append('file', file);
    const { data } = await apiClient.post(
      `/teacher/assessments/submissions/${encodeURIComponent(examSubmissionId)}/pages/${encodeURIComponent(pageId)}/replace`,
      fd,
    );
    return data;
  },
  async saveGrading(
    examSubmissionId: string,
    payload: {
      expectedLockVersion: number;
      editClassification: string;
      reason?: string;
      generalComment?: string;
      operationId?: string;
      questionGrades: {
        questionId: string;
        ocrTranscript?: string;
        teacherScore?: number | null;
        teacherComment?: string;
      }[];
      annotations: ExamErrorAnnotationDto[];
      finalizeSubmission: boolean;
    },
  ): Promise<ExamSubmissionDetail> {
    const { data } = await apiClient.put(`/teacher/assessments/submissions/${encodeURIComponent(examSubmissionId)}/grading`, payload);
    return data;
  },
  async publishSubmissions(
    examPeriodId: string,
    payload: { operationId?: string; examSubmissionIds?: string[]; publishAllFinalized?: boolean },
  ): Promise<ExamPeriodDetail> {
    const { data } = await apiClient.post(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/publish`, payload);
    return data;
  },
  async replyRecheck(
    recheckId: string,
    payload: {
      expectedLockVersion?: number;
      operationId?: string;
      teacherResponse: string;
      reviseGrades?: boolean;
      commentOnly?: boolean;
      generalComment?: string;
      questionGrades?: { questionId: string; teacherScore?: number | null; teacherComment?: string }[];
      annotations?: ExamErrorAnnotationDto[];
    },
  ): Promise<ExamSubmissionDetail> {
    const { data } = await apiClient.post(`/teacher/assessments/rechecks/${encodeURIComponent(recheckId)}/reply`, payload);
    return data;
  },
  async listRubrics(): Promise<
    { ruleId: string; title: string; ruleVersion: number; questionCode?: string; scopeType: string; targetScore?: number; confirmedAt: string }[]
  > {
    const { data } = await apiClient.get('/teacher/assessments/rubrics');
    return data;
  },
  async previewRubricImpact(examPeriodId: string, questionCode?: string): Promise<{ eligibleCount: number; candidates: { examSubmissionId: string; studentName: string; status: string }[] }> {
    const q = questionCode ? `?questionCode=${encodeURIComponent(questionCode)}` : '';
    const { data } = await apiClient.get(`/teacher/assessments/${encodeURIComponent(examPeriodId)}/rubrics/preview${q}`);
    return data;
  },
  async createRubricRule(payload: {
    operationId?: string;
    examPeriodId?: string;
    questionCode?: string;
    title: string;
    targetScore?: number;
    scopeType: 'SINGLE_QUESTION' | 'SELECTED_SUBMISSIONS' | 'FUTURE_MATCHING';
    selectedSubmissionIds?: string[];
    applyImmediately?: boolean;
  }) {
    const { data } = await apiClient.post('/teacher/assessments/rubrics', payload);
    return data;
  },
};
