import { RICE_WORK_REVIEW_SPEECH } from '../data/riceWorkReviewSpeech';
import { riceReviewNarration } from '../features/tutoring/riceReviewNarration';
import type { WorkReview, WorkReviewRow } from '../features/tutoring/api/TutorService';

const problem = 'Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo. Vậy hỏi trong 7 ngày thì cửa hàng đó bán được bao nhiêu kg gạo ? Biết số kg gạo bán được mỗi ngày là như nhau.';
const right = 'Số kg gạo bán được trong 1 ngày\n10 : 2 = 5 (kg)\nSố kg gạo bán được trong 7 ngày\n5 × 7 = 35 (kg)';
const wrong = 'Số kg gạo bán được trong 1 ngày\n10 : 2 = 6 (kg)\nSố kg gạo bán được trong 7 ngày\n6 × 7 = 42 (kg)';
function review(work: string, correct: boolean): WorkReview {
  const rows: WorkReviewRow[] = work.split('\n').map((sourceText, lineIndex) => ({
    lineIndex, sourceText, status: correct || lineIndex % 2 === 0 ? 'OK' : 'FIX',
    feedback: 'Kiểm tra theo đề.', hints: [],
    rowKind: lineIndex % 2 === 0 ? 'EXPLANATION' : 'CALCULATION',
    arithmeticCorrect: lineIndex % 2 === 0 ? null : correct || lineIndex === 3,
    errorKind: correct || lineIndex % 2 === 0 ? 'NONE' : lineIndex === 1 ? 'CALCULATION' : 'DEPENDENT',
  }));
  return { sourceId: 'owned-rice-review-result', rows, status: correct ? 'CORRECT' : 'NEEDS_REVISION',
    summary: 'Cùng kiểm tra.', praise: correct ? 'Em làm đúng rồi.' : '', nextAction: 'Em xem lại.', alternative: '',
    complete: true };
}
it('reads the completed calculation only once the submitted work is verified correct', () => {
  expect(riceReviewNarration(problem, right, review(right, true))).toBe('solution');
  expect(riceReviewNarration(problem.replace(' ?', ''), right, review(right, true))).toBe('solution');
  expect(RICE_WORK_REVIEW_SPEECH.solution.join(' ')).toMatch(/năm cộng năm.+ba mươi lăm ki lô gam/u);
  expect(riceReviewNarration(problem, right, { ...review(right, true), status: 'NEEDS_REVIEW' })).toBeNull();
  expect(riceReviewNarration(problem, right, { ...review(right, true), complete: false })).toBeNull();
});
it('quotes the wrong division, distinguishes valid multiplication, and hides the final answer', () => {
  expect(riceReviewNarration(problem, wrong, review(wrong, false))).toBe('step-1');
  const text = RICE_WORK_REVIEW_SPEECH['step-1'].join(' ');
  expect(text).toContain('em viết mười chia hai bằng sáu');
  expect(text).toContain('sáu nhân bảy bằng bốn mươi hai tự nó đúng');
  expect(text).not.toMatch(/35|ba mươi lăm/u);
  expect(riceReviewNarration(problem, wrong, review(wrong, true))).toBeNull();
});
it('recognizes both reviews without punctuation and still requires the same amounts and equal rate', () => {
  const unpunctuated = problem.replace(/[.?]/g, '');
  expect(riceReviewNarration(unpunctuated, right, review(right, true))).toBe('solution');
  expect(riceReviewNarration(unpunctuated, wrong, review(wrong, false))).toBe('step-1');
  expect(riceReviewNarration(unpunctuated.replace('như nhau', 'khác nhau'), right, review(right, true))).toBeNull();
  expect(riceReviewNarration(unpunctuated.replace('7 ngày', '17 ngày'), wrong, review(wrong, false))).toBeNull();
});
it('does not overwrite the OCR, extend to stale evidence, or narrate other problems', () => {
  const verified = review(right, true);
  expect(riceReviewNarration(problem, wrong, verified)).toBeNull();
  expect(riceReviewNarration(problem, right.replace('35', '[?]'), verified)).toBeNull();
  expect(riceReviewNarration(problem.replace('10 kg', '12 kg'), right, verified)).toBeNull();
  expect(riceReviewNarration(problem + ' Hỏi thêm số bao?', right, verified)).toBeNull();
  expect(riceReviewNarration(problem, '', { ...verified, rows: [] })).toBeNull();
  verified.rows[3].arithmeticCorrect = false;
  expect(riceReviewNarration(problem, right, verified)).toBeNull();
});
