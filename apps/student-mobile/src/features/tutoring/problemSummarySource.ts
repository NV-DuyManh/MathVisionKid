import type { LessonSummary } from './api/TutorService';

export function isDirectCalculation(source: string): boolean {
  const expression = source.trim().replace(/^(?:Bài|Câu)\s+\d+[a-z]?\s*[.):]\s*/iu, '');
  return /\d/u.test(expression)
    && /^(?:(?:Tính(?:\s+nhẩm|\s+giá trị(?:\s+của)?\s+biểu thức)?|Đặt tính rồi tính)\s*:?[ \t]*)?[\d.,+−×÷:*/^()%\s-]+(?:=\s*)?[.?!]?$/iu.test(expression);
}

export function summarizeConfirmedProblem(source: string): LessonSummary | undefined {
  const text = source.trim();
  if (!text || text.includes('[?]') || isDirectCalculation(text)) return;

  const requests = [...text.matchAll(/(?:^|[.!?;\n]\s*)((?:Vậy\s+)?Hỏi|Tính|Tìm|Đếm)\b/giu)];
  if (requests.length === 1) {
    const boundary = requests[0].index + requests[0][0].lastIndexOf(requests[0][1]);
    const givens = text.slice(0, boundary).trim().replace(/[.;!]$/u, '');
    const question = text.slice(boundary);
    if (!givens.includes('?')) {
      const followingCondition = /^(.*?\?)\s*(Biết\s+[^.?!]+(?:như|bằng)\s+nhau)\.?$/isu.exec(question);
      const facts = [givens, followingCondition?.[2]].filter((fact): fact is string => !!fact);
      return { givens: facts, question: followingCondition?.[1] ?? question };
    }
  }

  return { givens: [text], question: 'Thực hiện yêu cầu trong đề bài.' };
}
