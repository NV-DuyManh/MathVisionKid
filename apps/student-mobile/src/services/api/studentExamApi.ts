import { Platform } from 'react-native';
import apiClient from './apiClient';

export interface TimedHomeworkSummary {
  examPeriodId: string;
  title: string;
  className: string;
  lockTutorDuringWork: boolean;
  workOpensAt: string | null;
  workClosesAt: string | null;
  durationMinutes: number;
  uploadGraceMinutes: number;
  serverNow: string;
  canStart: boolean;
  attemptId?: string;
  attemptStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'UPLOAD_WINDOW' | 'SUBMITTED' | 'EXPIRED' | string;
  workEndsAt?: string;
  submitEndsAt?: string;
  submittedAt?: string;
  receiptCode?: string;
}

export interface StudentPromptPage {
  sourcePageId: string;
  pageIndex: number;
  extractedText: string;
}

export interface StudentAttemptQuestion {
  questionId: string;
  questionCode: string;
  displayOrder: number;
  promptText: string;
  maxScore: number;
}

export interface StudentUploadedPage {
  pageId: string;
  examSubmissionId: string;
  pageOrder: number;
  widthPx: number;
  heightPx: number;
}

export interface StudentAttemptDetail {
  attemptId: string;
  examPeriodId: string;
  title: string;
  variantCode: string;
  specVersionNumber: number;
  startedAt: string;
  workEndsAt: string;
  submitEndsAt: string;
  serverNow: string;
  tutorLocked: boolean;
  status: 'IN_PROGRESS' | 'UPLOAD_WINDOW' | 'SUBMITTED' | 'EXPIRED' | string;
  submittedAt?: string | null;
  receiptCode?: string | null;
  promptPages: StudentPromptPage[];
  questions: StudentAttemptQuestion[];
  uploadedPages: StudentUploadedPage[];
}

export interface StudentSubmitReceipt {
  attemptId: string;
  examSubmissionId: string;
  status: 'SUBMITTED' | string;
  submittedAt: string;
  receiptCode: string;
}

export interface PublishedResultSummary {
  examSubmissionId: string;
  examPeriodId: string;
  title: string;
  sourceChannel: string;
  variantCode: string;
  publishedVersionNumber: number | null;
  totalScore: number | null;
  maxScore: number | null;
  publishedAt: string | null;
  openRecheckCount: number;
}

export interface PublishedPageItem {
  pageId: string;
  pageOrder: number;
  pageVersion: number;
  widthPx: number;
  heightPx: number;
}

export interface PublishedErrorAnnotation {
  annotationId: string;
  questionId: string;
  pageId: string;
  pageVersion: number;
  x: number;
  y: number;
  w: number;
  h: number;
  commentText: string;
}

export interface StudentRecheckItem {
  recheckId: string;
  questionId: string | null;
  reason: string;
  status: 'SUBMITTED' | 'REVIEWING' | 'RESOLVED_REVISED' | 'RESOLVED_CONFIRMED' | string;
  teacherResponse?: string | null;
  beforeScore?: number | null;
  afterScore?: number | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface QuestionSnapshotEntry {
  questionId?: string;
  questionCode: string;
  maxScore: number;
  score: number | null;
  comment?: string | null;
}

export interface PublishedResultDetail {
  examSubmissionId: string;
  examPeriodId: string;
  title: string;
  sourceChannel: string;
  publishedGradeVersionId: string;
  versionNumber: number;
  totalScore: number;
  maxScore: number;
  generalComment?: string | null;
  publishedAt: string;
  questionSnapshotJson?: string | null;
  pages: PublishedPageItem[];
  annotations: PublishedErrorAnnotation[];
  rechecks: StudentRecheckItem[];
}

export interface NativeImageAsset {
  uri: string;
  name?: string;
  type?: string;
}

export function generateUuid(): string {
  const cryptoObj = (globalThis as unknown as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function computeClockOffsetMs(serverNowIso: string | null | undefined, localNowMs = Date.now()): number {
  if (!serverNowIso) return 0;
  const parsed = Date.parse(serverNowIso);
  if (!Number.isFinite(parsed)) return 0;
  return parsed - localNowMs;
}

export function computeRemainingMs(targetIso: string | null | undefined, clockOffsetMs: number, localNowMs = Date.now()): number {
  if (!targetIso) return 0;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return 0;
  const adjustedNow = localNowMs + clockOffsetMs;
  return Math.max(0, targetMs - adjustedNow);
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function parseQuestionSnapshot(json: string | null | undefined): QuestionSnapshotEntry[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function extractExamApiError(error: unknown, fallback = 'Chưa thể thực hiện lúc này. Em hãy thử lại nhé.'): {
  code?: string;
  message: string;
  status?: number;
} {
  type ErrorDetails = { code?: string; message?: string };
  const response = (error as {
    response?: { status?: number; data?: ErrorDetails & { error?: ErrorDetails | string } };
  } | null)?.response;
  const status = response?.status;
  const data = response?.data;
  const details = typeof data?.error === 'object' ? data.error : undefined;
  const code = details?.code ?? data?.code;
  const rawMessage = details?.message || data?.message || data?.error;
  if (typeof rawMessage === 'string' && rawMessage.trim().length > 0) {
    return { code, message: rawMessage.trim(), status };
  }
  return { code, message: fallback, status };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    output += chars[b1 >> 2];
    output += chars[((b1 & 3) << 4) | (b2 >> 4)];
    output += i + 1 < bytes.length ? chars[((b2 & 15) << 2) | (b3 >> 6)] : '=';
    output += i + 2 < bytes.length ? chars[b3 & 63] : '=';
  }
  return output;
}

export async function fetchProtectedImageUri(relativePath: string): Promise<{ uri: string; isObjectUrl: boolean }> {
  if (Platform.OS === 'web') {
    const response = await apiClient.get<Blob>(relativePath, { responseType: 'blob' });
    const blob = response.data;
    const url = URL.createObjectURL(blob);
    return { uri: url, isObjectUrl: true };
  }
  const response = await apiClient.get<ArrayBuffer>(relativePath, { responseType: 'arraybuffer' });
  const contentType = String(response.headers?.['content-type'] || 'image/jpeg').split(';')[0].trim();
  const base64 = arrayBufferToBase64(response.data);
  return { uri: `data:${contentType};base64,${base64}`, isObjectUrl: false };
}

export const studentExamApi = {
  async listTimedHomeworks(): Promise<TimedHomeworkSummary[]> {
    const { data } = await apiClient.get<TimedHomeworkSummary[]>('/student/assessments/timed');
    return Array.isArray(data) ? data : [];
  },

  async startOrResumeAttempt(examPeriodId: string): Promise<StudentAttemptDetail> {
    const { data } = await apiClient.post<StudentAttemptDetail>(`/student/assessments/timed/${encodeURIComponent(examPeriodId)}/start`);
    return data;
  },

  async uploadAttemptPage(
    attemptId: string,
    file: File | NativeImageAsset,
    pageOrder?: number,
  ): Promise<StudentAttemptDetail> {
    const form = new FormData();
    if (typeof File !== 'undefined' && file instanceof File) {
      form.append('file', file);
    } else {
      const asset = file as NativeImageAsset;
      form.append('file', {
        uri: asset.uri,
        name: asset.name || `page_${Date.now()}.jpg`,
        type: asset.type || 'image/jpeg',
      } as unknown as Blob);
    }
    if (pageOrder !== undefined) {
      form.append('pageOrder', String(pageOrder));
    }
    const { data } = await apiClient.post<StudentAttemptDetail>(
      `/student/assessments/attempts/${encodeURIComponent(attemptId)}/pages`,
      form,
    );
    return data;
  },

  async deleteAttemptPage(attemptId: string, pageId: string): Promise<void> {
    await apiClient.delete(`/student/assessments/attempts/${encodeURIComponent(attemptId)}/pages/${encodeURIComponent(pageId)}`);
  },

  async submitAttempt(attemptId: string, submitRequestId: string): Promise<StudentSubmitReceipt> {
    const { data } = await apiClient.post<StudentSubmitReceipt>(
      `/student/assessments/attempts/${encodeURIComponent(attemptId)}/submit`,
      { submitRequestId },
    );
    return data;
  },

  async listPublishedResults(): Promise<PublishedResultSummary[]> {
    const { data } = await apiClient.get<PublishedResultSummary[]>('/student/assessments/results');
    return Array.isArray(data) ? data : [];
  },

  async getPublishedResult(examSubmissionId: string): Promise<PublishedResultDetail> {
    const { data } = await apiClient.get<PublishedResultDetail>(`/student/assessments/results/${encodeURIComponent(examSubmissionId)}`);
    return data;
  },

  async submitRecheck(
    examSubmissionId: string,
    payload: { requestId: string; questionId?: string | null; reason: string },
  ): Promise<StudentRecheckItem> {
    const { data } = await apiClient.post<StudentRecheckItem>(
      `/student/assessments/results/${encodeURIComponent(examSubmissionId)}/rechecks`,
      {
        requestId: payload.requestId,
        questionId: payload.questionId || null,
        reason: payload.reason.trim(),
      },
    );
    return data;
  },
};
