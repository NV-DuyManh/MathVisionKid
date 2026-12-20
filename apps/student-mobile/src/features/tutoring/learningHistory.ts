import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import type { LessonSummary } from './api/TutorService';
import { isDirectCalculation, summarizeConfirmedProblem } from './problemSummarySource';
import { unitWorksheetParts } from './unitWorksheet';

export type SavedLesson = {
  id: string; timestamp: number; problemText: string; workText: string;
  reflection: string; reviewedSteps: number;
  problemSummary?: LessonSummary;
  worksheet?: boolean;
  example?: { lessonId: string; level: 'easy' | 'advanced' };
};
// Save text only; private photos never enter the learning archive.
export type NotebookCollection = 'lessons' | 'completed_lessons' | 'lesson_notes';
function storageKey(owner: string | undefined, collection: NotebookCollection) {
  return owner ? `mathvision_${collection}_${Array.from(owner).map(c => c.codePointAt(0)!.toString(16)).join('_')}` : null;
}
function valid(value: any): value is SavedLesson {
  return value && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100
    && Number.isFinite(value.timestamp) && value.timestamp > 0 && value.timestamp <= Date.now()
    && typeof value.problemText === 'string' && value.problemText.length <= 4000
    && typeof value.workText === 'string' && value.workText.length <= 6000
    && typeof value.reflection === 'string' && value.reflection.length <= 2000
    && Number.isInteger(value.reviewedSteps) && value.reviewedSteps >= 0 && value.reviewedSteps <= 35
    && (value.example === undefined || value.example && typeof value.example.lessonId === 'string'
      && value.example.lessonId.length > 0 && value.example.lessonId.length <= 100
      && (value.example.level === 'easy' || value.example.level === 'advanced'));
}

function restoreSummary(lesson: SavedLesson): SavedLesson {
  const summary = lesson.problemSummary;
  if (lesson.worksheet || lesson.id.startsWith('part_')
    || unitWorksheetParts(lesson.problemText).length || isDirectCalculation(lesson.problemText)) {
    return summary ? { ...lesson, problemSummary: undefined } : lesson;
  }
  if (summary && typeof summary.question === 'string' && summary.question.trim() && summary.question.length <= 4000
    && Array.isArray(summary.givens) && summary.givens.length <= 12
    && summary.givens.every(text => typeof text === 'string' && text.trim() && text.length <= 4000)) return lesson;
  const problemSummary = summarizeConfirmedProblem(lesson.problemText);
  return summary || problemSummary ? { ...lesson, problemSummary } : lesson;
}

async function load(owner: string | undefined, collection: NotebookCollection): Promise<SavedLesson[]> {
  const key = storageKey(owner, collection);
  if (!key) return [];
  let raw: string | null = null;
  if (Platform.OS === 'web') raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  else if (FileSystem.documentDirectory) {
    const path = `${FileSystem.documentDirectory}${key}.json`;
    if ((await FileSystem.getInfoAsync(path)).exists) raw = await FileSystem.readAsStringAsync(path);
  }
  if (!raw) return [];
  try {
    const items = JSON.parse(raw);
    const lessons = Array.isArray(items) ? items.filter(valid).slice(0, 30) : [];
    return collection === 'lesson_notes' ? lessons : lessons.map(restoreSummary);
  } catch { return []; }
}
let writes = Promise.resolve();
function update(owner: string | undefined, collection: NotebookCollection, edit: (items: SavedLesson[]) => SavedLesson[]) {
  const operation = writes.catch(() => {}).then(async () => {
    const key = storageKey(owner, collection);
    if (!key) throw new Error('Không mở được sổ học tập.');
    const raw = JSON.stringify(edit(await load(owner, collection)));
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(key, raw);
    else if (FileSystem.documentDirectory) await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}${key}.json`, raw);
    else throw new Error('Không lưu được bài học.');
  });
  writes = operation;
  return operation;
}

function save(owner: string | undefined, lesson: SavedLesson, collection: NotebookCollection) {
  return update(owner, collection, previous => {
    if (!valid(lesson)) throw new Error('Không lưu được bài học.');
    const existing = previous.find(item => item.id === lesson.id);
    return [{ ...lesson, timestamp: existing?.timestamp ?? lesson.timestamp,
      reviewedSteps: Math.max(lesson.reviewedSteps, existing?.reviewedSteps ?? 0) },
      ...previous.filter(item => item.id !== lesson.id)].slice(0, 30);
  });
}

export const loadLessons = (owner?: string) => load(owner, 'lessons');
export const loadCompletedLessons = (owner?: string) => load(owner, 'completed_lessons');
export const loadLessonNotes = (owner?: string) => load(owner, 'lesson_notes');
export const saveLesson = (owner: string | undefined, lesson: SavedLesson) => save(owner, lesson, 'lessons');
export const saveCompletedLesson = (owner: string | undefined, lesson: SavedLesson) => save(owner, lesson, 'completed_lessons');
export const saveLessonNote = (owner: string | undefined, lesson: SavedLesson) => save(owner, lesson, 'lesson_notes');
export const deleteNotebookEntry = (owner: string | undefined, id: string, collection: NotebookCollection) =>
  update(owner, collection, items => items.filter(item => item.id !== id));
