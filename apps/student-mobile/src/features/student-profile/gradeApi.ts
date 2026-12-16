import { isAxiosError } from 'axios';
import { Platform } from 'react-native';
import apiClient from '../../services/api/apiClient';

export type GradeStatus = {
  gradeLevel: number; revision: string; academicYear: string; nextGrade: number | null;
  canPromote: boolean; blockedReason: string | null; nextEligibleAt: string | null;
  cooldownDays?: number;
  schoolYearLimitExempt?: boolean;
};

export async function readStudentGrade(signal: AbortSignal) {
  return (await apiClient.get<GradeStatus>('/student/grade', { signal })).data;
}

export async function promoteStudentGrade(snapshot: GradeStatus, pin: string, operationId: string, signal: AbortSignal) {
  return (await apiClient.post<GradeStatus>('/student/parent-control/grade-promotion', {
    pin, revision: snapshot.revision, fromGrade: snapshot.gradeLevel, operationId,
  }, { signal })).data;
}

export function gradeError(cause: unknown) {
  const code = isAxiosError(cause) ? cause.response?.data?.error?.code : undefined;
  if (code === 'GRADE_CONFLICT') return 'Lớp đã thay đổi. Tải lại lớp và kiểm tra trước khi xác nhận.';
  if (code === 'GRADE_SCHOOL_YEAR_LIMIT' || code === 'GRADE_COOLDOWN') return 'Chưa đến lần lên lớp tiếp theo. Tải lại để xem ngày có thể xác nhận.';
  if (code === 'GRADE_MAXIMUM') return 'Chương trình hiện hỗ trợ đến lớp 5.';
  return undefined;
}

const gradeListeners = new Set<() => void>();
const GRADE_REFRESH = 'mathvision_grade_refresh_v1';
export function notifyGradeChanged(operation: string) {
  gradeListeners.forEach(listener => listener());
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try { window.localStorage.setItem(GRADE_REFRESH, operation); } catch { /* Focus refresh remains available. */ }
  }
}
export function onGradeChanged(listener: () => void) {
  gradeListeners.add(listener);
  const storage = (event: StorageEvent) => { if (event.key === GRADE_REFRESH) listener(); };
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('storage', storage);
  return () => {
    gradeListeners.delete(listener);
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('storage', storage);
  };
}
