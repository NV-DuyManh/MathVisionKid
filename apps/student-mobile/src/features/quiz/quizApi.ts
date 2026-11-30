import { Platform } from 'react-native';
import apiClient from '../../services/api/apiClient';
import { tokenStorage } from '../../services/auth/tokenStorage';
import type { NarrationVoice } from '../tutoring/narrationVoices';
import { isTransientNarrationError, NARRATION_WAIT_SECONDS } from '../tutoring/narrationApi';

export type QuizAttempt = { number: number; answer: string; correct: boolean; submittedAt: string; elapsedMillis: number; stars?: number; mode?: string; questionText?: string | null; solutionViewed?: boolean | null; runStartedAt?: string | null };
export type Quiz = {
  quizId: string; sourceType: 'LESSON' | 'WORK_REVIEW'; sourceId: string; topicCode: string; topicName: string;
  skillCode: string; gradeLevel: number; taxonomyVersion: string; verificationStatus: string; confidencePercent: number;
  questionText: string; unit: string; answerFormat: 'INTEGER' | 'FRACTION' | 'CHOICE'; status: 'READY' | 'DEFERRED' | 'IN_PROGRESS' | 'COMPLETED';
  createdAt: string; startedAt: string | null; completedAt: string | null; serverNow: string; elapsedMillis: number;
  stars: number; wrongAttempts: number; solutionViewed: boolean; completedWithSolution: boolean; canRevealSolution: boolean;
  attempts: QuizAttempt[]; explanationText: string | null; correctAnswer: string | null;
  replayMode?: 'NONE' | 'PRACTICE' | 'CHALLENGE'; originalQuestionText?: string | null;
  timerRunning?: boolean; verifiedStars?: number | null;
};
export type QuizGroup = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
export type QuizLibrary = { items: Quiz[]; page: number; totalPages: number; totalElements: number };
export type QuizPreparation = { preparationId: string; revision: number; status: 'GENERATING' | 'READY' | 'INVALIDATED' | 'UNSUPPORTED' | 'FAILED'; errorCode: string | null };
const listeners = new Set<(completed: boolean) => void>();
export function onQuizChanged(listener: (completed: boolean) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function changed(completed = false) { listeners.forEach(listener => listener(completed)); }
async function mutate<T>(path: string, body?: unknown, signal?: AbortSignal, timeout = 20000): Promise<T> {
  const { data } = await apiClient.post<T>(`/student/quizzes/${path}`, body, { signal, timeout });
  changed(); return data;
}
async function readLibrary<T>(path: string, signal?: AbortSignal, params?: { group: QuizGroup; page: number; size: number }): Promise<T> {
  if (Platform.OS !== 'web') return (await apiClient.get<T>(path, { signal, params })).data;

  // Keep every attempt tied to the session that started this read.
  const config = { signal, params, timeout: 5000, _identity: await tokenStorage.getSessionId() };
  for (let attempt = 0; ; attempt++) {
    try {
      return (await apiClient.get<T>(path, config)).data;
    } catch (error) {
      const failure = error as QuizFailure | null;
      const transient = failure?.response
        ? [408, 500, 502, 503, 504].includes(failure.response.status ?? 0)
        : ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET'].includes(failure?.code ?? '');
      if (signal?.aborted || attempt >= 2 || !transient) throw error;
      await quizWait(400 * (attempt + 1), signal);
    }
  }
}

export const quizApi = {
  async prepare(workflowKey: string, revision: number, problemText: string, problemConfirmed: boolean, signal?: AbortSignal): Promise<QuizPreparation> {
    return (await apiClient.post('/student/quizzes/prepare', { workflowKey, revision, confirmedProblemText: problemText, problemConfirmed }, { signal, timeout: 12000 })).data;
  },
  async preparationStatus(id: string, signal?: AbortSignal): Promise<QuizPreparation> {
    return (await apiClient.get(`/student/quizzes/preparations/${id}`, { signal, timeout: 12000 })).data;
  },
  async count(signal?: AbortSignal): Promise<{ pendingCount: number; totalStars: number; verifiedStars?: number }> {
    return readLibrary('/student/quizzes/pending-count', signal);
  },
  async list(group: QuizGroup, page = 0, signal?: AbortSignal): Promise<QuizLibrary> {
    return readLibrary('/student/quizzes', signal, { group, page, size: 12 });
  },
  async get(id: string, signal?: AbortSignal): Promise<Quiz> { return (await apiClient.get(`/student/quizzes/${id}`, { signal })).data; },
  async fromLearning(sourceType: 'LESSON' | 'WORK_REVIEW', sourceId: string, signal?: AbortSignal) {
    const deadline = Date.now() + 60000;
    for (;;) {
      if (signal?.aborted) throw new Error('Đã dừng chuẩn bị Quiz.');
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Đã hết thời gian chuẩn bị Quiz. Em có thể thử lại.');
      try {
        const { data } = await apiClient.post<{ offered: boolean; quiz: Quiz }>('/student/quizzes/from-learning', { sourceType, sourceId }, { signal, timeout: remaining });
        changed();
        return data;
      }
      catch (error) {
        if (quizErrorCode(error) !== 'QUIZ_GENERATING' || Date.now() >= deadline || signal?.aborted) throw error;
        await quizWait(Math.min(500, deadline - Date.now()), signal);
      }
    }
  },
  start: (id: string, signal?: AbortSignal) => mutate<Quiz>(`${id}/start`, undefined, signal),
  // Independently reviewed variants have a 26s server budget. The old 20s
  // transport could fail while that valid request was still running. Do not
  // retry a replay automatically: it changes the current run.
  replay: (id: string, mode: 'PRACTICE' | 'CHALLENGE' = 'CHALLENGE', signal?: AbortSignal) => mutate<Quiz>(`${id}/replay`, { mode }, signal, mode === 'CHALLENGE' ? 35000 : 20000),
  defer: (id: string, signal?: AbortSignal) => mutate<Quiz>(`${id}/defer`, undefined, signal),
  async activity(id: string, startedAt: string, active: boolean, signal?: AbortSignal): Promise<Quiz> {
    return (await apiClient.post(`/student/quizzes/${id}/activity`, { active, startedAt }, { signal, timeout: 8000 })).data;
  },
  help: (id: string, signal?: AbortSignal) => mutate<Quiz>(`${id}/help`, undefined, signal),
  async submit(id: string, requestId: string, answer: string, signal?: AbortSignal): Promise<{ quiz: Quiz; attempt: QuizAttempt }> {
    const { data } = await apiClient.post<{ quiz: Quiz; attempt: QuizAttempt }>(`/student/quizzes/${id}/submit`, { requestId, answer }, { signal, timeout: 20000 });
    changed(data.attempt.correct);
    return data;
  },
  reveal: (id: string, signal?: AbortSignal) => mutate<Quiz>(`${id}/reveal-solution`, undefined, signal),
  async audio(id: string, voice: NarrationVoice, signal: AbortSignal, content?: 'QUESTION'|'SOLUTION'): Promise<Uint8Array> {
    const deadline = Date.now() + NARRATION_WAIT_SECONDS * 1000;
    let data: ArrayBuffer;
    for (let attempt = 0; ; attempt++) {
      if (signal.aborted) throw new Error('Đã dừng tải âm thanh.');
      const remaining = deadline-Date.now();
      if (remaining <= 0) throw new Error('Đã hết thời gian chờ lời giảng.');
      try {
        ({ data } = await apiClient.post(`/student/quizzes/${id}/narration`, { voice, ...(content ? {content} : {}) }, { responseType: 'arraybuffer', signal, timeout: remaining }));
        break;
      } catch (error) {
        const busy = (error as {response?: {status?: number}})?.response?.status === 429;
        const delay = Math.min(2000,500 * (attempt+1));
        if (signal.aborted || !busy && attempt >= 2 || !isTransientNarrationError(error) || Date.now()+delay >= deadline) throw error;
        await quizWait(delay, signal);
      }
    }
    if (signal.aborted) throw new Error('Đã dừng tải âm thanh.');
    const bytes = new Uint8Array(data);
    if (bytes.length <= 44 || bytes.length > 8 * 1024 * 1024 || bytes[0] !== 82 || bytes[1] !== 73 || bytes[2] !== 70 || bytes[3] !== 70
      || bytes[8] !== 87 || bytes[9] !== 65 || bytes[10] !== 86 || bytes[11] !== 69) throw new Error('Invalid audio');
    return bytes;
  },
};
export function quizWait(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); signal?.removeEventListener('abort', cancel); reject(new Error('Đã dừng chuẩn bị Quiz.')); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, milliseconds);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
  });
}
type QuizFailure = { code?: string; response?: { data?: { error?: { code?: string; message?: string } }; status?: number } };
export function quizErrorCode(error: unknown): string | undefined {
  return (error as QuizFailure)?.response?.data?.error?.code;
}
export function quizError(error: unknown): string {
  const failure = error as QuizFailure;
  const detail = failure?.response?.data?.error;
  return detail?.code?.startsWith('QUIZ_') && detail.message ? detail.message
    : failure?.response?.status === 401 ? 'Em đăng nhập lại để mở Quiz của mình nhé.'
    : 'Chưa kết nối được với Quiz. Bài của em vẫn được giữ; em thử lại nhé.';
}
