import apiClient from '../../services/api/apiClient';
import { getProblemsByGrade, type CurriculumProblem } from '../../data/primaryMathCurriculum';
import type { PrimaryChapter, PrimaryGrade, PrimaryLesson } from '../../data/primaryMathLessons';

export interface PublishedLessonExample {
  id: string;
  level: 'easy' | 'advanced' | string;
  prompt: string;
  answer: string;
  hint?: string | null;
}

export interface PublishedLessonPractice {
  id: string;
  prompt: string;
  answer: string;
  hint?: string | null;
  curriculumProblemId?: string | null;
  completionKey: string;
}

export interface PublishedLessonDto {
  lessonId: string;
  chapterId: string;
  gradeLevel: number;
  sortOrder: number;
  publishedVersion: number;
  title: string;
  explanation: string;
  examples: PublishedLessonExample[];
  practice: PublishedLessonPractice[];
}

export interface PublishedChapterDto {
  chapterId: string;
  gradeLevel: number;
  title: string;
  icon: string;
  sortOrder: number;
  lessons: PublishedLessonDto[];
}

export interface PublishedCatalogResponse {
  gradeLevel: number;
  chapters: PublishedChapterDto[];
}

export interface DynamicPracticeMeta {
  id: string;
  completionKey: string;
  legacyCompletionKey?: string;
  answer: string;
  hint?: string;
  prompt: string;
  problem?: CurriculumProblem;
}

export interface ResolvedStudentCatalog {
  chapters: PrimaryChapter[];
  practiceMetaByLesson: Record<string, DynamicPracticeMeta[]>;
  examplesByLesson: Record<string, PublishedLessonExample[]>;
}

export async function fetchPublishedStudentLesson(lessonId: string, signal: AbortSignal): Promise<PublishedLessonDto> {
  const { data } = await apiClient.get<PublishedLessonDto>(`/student/lessons/${encodeURIComponent(lessonId)}`, { signal });
  return data;
}

const VALID_ICONS = new Set(['number', 'operations', 'shape', 'measure', 'time', 'data', 'review']);

export async function fetchPublishedStudentLessons(
  grade: PrimaryGrade,
  signal?: AbortSignal
): Promise<ResolvedStudentCatalog> {
  const { data } = await apiClient.get<PublishedCatalogResponse>('/student/lessons', {
    params: { gradeLevel: grade },
    signal,
  });

  const problemById = new Map<string, CurriculumProblem>(
    getProblemsByGrade(grade).map((p) => [p.id, p])
  );
  const practiceMetaByLesson: Record<string, DynamicPracticeMeta[]> = {};
  const examplesByLesson: Record<string, PublishedLessonExample[]> = {};

  const chapters: PrimaryChapter[] = (data.chapters ?? []).map((ch) => {
    const icon = VALID_ICONS.has(ch.icon) ? (ch.icon as PrimaryChapter['icon']) : 'number';
    const lessons: PrimaryLesson[] = (ch.lessons ?? []).map((lesson) => {
      const examples = lesson.examples ?? [];
      const easyEx = examples.find((e) => e.level === 'easy') ?? examples[0];
      const advEx = examples.find((e) => e.level === 'advanced') ?? examples[1] ?? easyEx;

      const practice: CurriculumProblem[] = [];
      const selfPractice: Array<readonly [string, string]> = [];
      const meta: DynamicPracticeMeta[] = [];

      for (const item of lesson.practice ?? []) {
        const linked = item.curriculumProblemId ? problemById.get(item.curriculumProblemId) : undefined;
        const problem = linked && { ...linked, problemText: item.prompt, guidance: item.hint || linked.guidance };
        if (problem) practice.push(problem);
        else selfPractice.push([item.prompt, item.answer]);
        const legacyCompletionKey = lesson.publishedVersion === 1 && item.id.startsWith(`${lesson.lessonId}-practice-`)
          ? item.id : undefined;
        meta.push({ id: item.id, completionKey: item.completionKey, legacyCompletionKey,
          answer: item.answer, prompt: item.prompt, hint: item.hint ?? undefined, problem });
      }

      practiceMetaByLesson[lesson.lessonId] = meta;
      examplesByLesson[lesson.lessonId] = examples;

      return {
        id: lesson.lessonId,
        title: lesson.title,
        explanation: lesson.explanation,
        examples: [
          [easyEx?.prompt ?? '', easyEx?.answer ?? ''],
          [advEx?.prompt ?? '', advEx?.answer ?? ''],
        ] as const,
        practice,
        selfPractice,
      };
    });

    return {
      id: ch.chapterId,
      title: ch.title,
      icon,
      lessons,
    };
  });

  return { chapters, practiceMetaByLesson, examplesByLesson };
}
