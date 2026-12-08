import { tokenStorage } from '../../services/auth/tokenStorage';
import type { WorkReviewCheckpoint } from './StudentWorkReview';
import type { NotebookLine, NotebookRead } from './api/TutorService';
import { validLearningProgress, type LearningProgress } from './learningProgress';
import type { WorksheetCheckpoint } from './unitWorksheet';

const STORAGE_KEY = 'mathvision.math-guide.active.v1';
const MAX_AGE = 7 * 86400000;
const MAX_SIZE = 250000;

export type MathGuideCheckpoint = {
  lessonId: string;
  quizPreparationKey: string;
  initialStart?: { id: string; deadline: number; retryAt?: number; part?: string };
  photoRetryAt?: number;
  reading: NotebookRead | null;
  problem: string;
  work: string;
  workLines: NotebookLine[];
  problemConfirmed: boolean;
  sourceNeedsReview: boolean;
  workConfirmed: boolean;
  workImageCurrent: boolean;
  uncertainWork: boolean;
  problemPhoto: boolean;
  workPhoto: boolean;
  editing: 'problem' | 'work' | null;
  reviewStarted: boolean;
  reviewFocused: boolean;
  progress: LearningProgress | null;
  historyIndex: number | null;
  hintOpen: boolean;
  hintPage: number;
  fractionInput: boolean;
  answerEdited: boolean;
  pendingAnswer: string;
  answerModeDrafts?: { number: string; fraction: string; showingFallback: boolean };
  savedToHistory: boolean;
  workReview: WorkReviewCheckpoint | null;
  worksheet?: WorksheetCheckpoint;
};

type StoredCheckpoint = {
  scope: string; route: string; savedAt: number; checkpoint: MathGuideCheckpoint;
};

export function mathGuideScope(owner: string | undefined): string | null {
  if (!owner || typeof window === 'undefined') return null;
  try {
    const tab = tokenStorage.getDraftScopeId();
    return tab ? JSON.stringify([owner, tab]) : null;
  } catch { return null; }
}

export function readMathGuideCheckpoint(scope: string, route: string): MathGuideCheckpoint | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_SIZE) return null;
    const saved = JSON.parse(raw) as StoredCheckpoint;
    if (!saved || saved.scope !== scope || saved.savedAt > Date.now()
        || !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt >= MAX_AGE) return null;
    if (saved.route !== route) return null;
    const row = saved.checkpoint;
    if (!row || typeof row.problem !== 'string' || row.problem.length > 4000
        || typeof row.work !== 'string' || row.work.length > 6000
        || typeof row.lessonId !== 'string' || typeof row.quizPreparationKey !== 'string'
        || !Array.isArray(row.workLines) || row.workLines.some(line => !line || typeof line.text !== 'string')
        || row.reading && (!Array.isArray(row.reading.lines) || typeof row.reading.problemText !== 'string')
        || row.workReview?.result && !Array.isArray(row.workReview.result.rows)
        || row.progress && !validLearningProgress(row.progress)) return null;
    const initial = row.initialStart;
    if (initial && (!/^[a-f0-9-]{36}$/.test(initial.id) || !Number.isFinite(initial.deadline)
      || initial.deadline > saved.savedAt + 60000 || (initial.retryAt !== undefined && !Number.isFinite(initial.retryAt))
      || (initial.part !== undefined && !/^[a-h]$/.test(initial.part)))) delete row.initialStart;
    if (row.photoRetryAt !== undefined && (!Number.isFinite(row.photoRetryAt) || row.photoRetryAt <= Date.now())) {
      delete row.photoRetryAt;
    }
    const drafts = row.answerModeDrafts;
    if (drafts && (typeof drafts.number !== 'string' || drafts.number.length > 500
        || typeof drafts.fraction !== 'string' || drafts.fraction.length > 500
        || typeof drafts.showingFallback !== 'boolean')) return { ...row, answerModeDrafts: undefined };
    return row;
  } catch { return null; }
}

export function saveMathGuideCheckpoint(scope: string, route: string, checkpoint: MathGuideCheckpoint): boolean {
  try {
    const serialized = JSON.stringify({ scope, route, checkpoint, savedAt: Date.now() } satisfies StoredCheckpoint);
    if (serialized.length > MAX_SIZE) return false;
    window.sessionStorage.setItem(STORAGE_KEY, serialized);
    return true;
  } catch { return false; }
}

export function clearMathGuideCheckpoint(): void {
  try { window.sessionStorage.removeItem(STORAGE_KEY); } catch { /* Storage can be disabled. */ }
}
