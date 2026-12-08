import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { validateWorkReview, workReviewLines, type WorkReview } from './api/TutorService';

export type SavedLesson = {
  id: string; timestamp: number; problemText: string; workText: string;
  reflection: string; reviewedSteps: number;
  state?: 'IN_PROGRESS' | 'GUIDED_COMPLETE' | 'REVIEWED_WORK';
  conclusion?: string;
  review?: WorkReview;
};
// Save text only; private photos never enter the learning archive.
function storageKey(owner?: string) {
  return owner ? `mathvision_lessons_${Array.from(owner).map(c => c.codePointAt(0)!.toString(16)).join('_')}` : null;
}
function valid(value: any): value is SavedLesson {
  return value && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100
    && Number.isFinite(value.timestamp) && value.timestamp > 0 && value.timestamp <= Date.now()
    && typeof value.problemText === 'string' && value.problemText.length <= 4000
    && typeof value.workText === 'string' && value.workText.length <= 6000
    && typeof value.reflection === 'string' && value.reflection.length <= 2000
    && Number.isInteger(value.reviewedSteps) && value.reviewedSteps >= 0 && value.reviewedSteps <= 35
    && (value.state === undefined || ['IN_PROGRESS', 'GUIDED_COMPLETE', 'REVIEWED_WORK'].includes(value.state))
    && (value.conclusion === undefined || typeof value.conclusion === 'string' && value.conclusion.length <= 180);
}
function readRecord(value: SavedLesson): SavedLesson {
  if (value.state === 'REVIEWED_WORK' && value.review) {
    try {
      const source = workReviewLines(value.workText);
      if (source.length <= 35 && source.every(line => line.length <= 500) && typeof value.review.sourceId === 'string'
          && value.review.sourceId.length >= 16 && value.review.sourceId.length <= 100) {
        const review = validateWorkReview(value.review, value.review.sourceId, source);
        if (review.status !== 'NEEDS_REVIEW') return value;
      }
    } catch { /* Preserve the pupil's work even if the optional review cannot be restored. */ }
    return { ...value, state: 'IN_PROGRESS', review: undefined };
  }
  return value;
}
function parseArchive(raw: string | null, strict: boolean): SavedLesson[] {
  if (raw === null) return [];
  try {
    const entries: unknown = JSON.parse(raw);
    if (Array.isArray(entries)) {
      const records = entries.filter(valid).slice(0, 30).map(readRecord);
      if (!strict || !entries.length || records.length) return records;
    }
  } catch {
    if (!strict) return [];
  }
  if (strict) throw new Error('Chưa đọc được bài đã lưu.');
  return [];
}
export async function loadLessons(owner?: string): Promise<SavedLesson[]> {
  const key = storageKey(owner);
  if (!key) return [];
  let raw: string | null = null;
  if (Platform.OS === 'web') raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  else if (FileSystem.documentDirectory) {
    const path = `${FileSystem.documentDirectory}${key}.json`;
    if ((await FileSystem.getInfoAsync(path)).exists) raw = await FileSystem.readAsStringAsync(path);
  }
  return parseArchive(raw, Platform.OS === 'web');
}

let writes = Promise.resolve();
export function saveLesson(owner: string | undefined, lesson: SavedLesson) {
  const operation = writes.catch(() => {}).then(async () => {
    const key = storageKey(owner);
    if (!key || !valid(lesson)) throw new Error('Không lưu được bài học.');
    const serialize = (previous: SavedLesson[]) => {
      const existing = previous.find(item => item.id === lesson.id);
      if (lesson.state === 'IN_PROGRESS' && existing?.state && existing.state !== 'IN_PROGRESS') {
        return JSON.stringify(previous);
      }
      return JSON.stringify([{ ...lesson, timestamp: existing?.timestamp ?? lesson.timestamp,
        reviewedSteps: Math.max(lesson.reviewedSteps, existing?.reviewedSteps ?? 0) },
        ...previous.filter(item => item.id !== lesson.id)].slice(0, 30));
    };
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') throw new Error('Không lưu được bài học.');
      const write = () => localStorage.setItem(key, serialize(parseArchive(localStorage.getItem(key), true)));
      if (typeof navigator !== 'undefined' && navigator.locks) await navigator.locks.request(key, write);
      else write();
    } else if (FileSystem.documentDirectory) {
      await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}${key}.json`, serialize(await loadLessons(owner)));
    } else throw new Error('Không lưu được bài học.');
  });
  writes = operation;
  return operation;
}
