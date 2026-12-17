import answerKeys from '../../data/primaryMathPracticeAnswers.json';
export { checkPracticeAnswer } from '../../../../../packages/shared-contracts/src/practiceAnswer';

export const PRIMARY_PRACTICE_ANSWERS: Readonly<Partial<Record<string, readonly string[]>>> = answerKeys;

const naturalReviewHints = [
  'Hai tích có chung thừa số 35. Đặt 35 ra ngoài ngoặc rồi cộng hai số còn lại.',
  'Đặt tính sao cho các chữ số cùng hàng thẳng cột. Cộng từ hàng đơn vị và nhớ sang hàng tiếp theo khi cần.',
  'Đặt tính thẳng cột rồi trừ từ phải sang trái. Khi một hàng không đủ để trừ, đổi một đơn vị ở hàng bên trái.',
  'Tách 36 thành 30 + 6. Tính hai tích với 205 rồi cộng lại.',
  'Đặt tính chia. Chia từ trái sang phải rồi nhân thương với 27 để tự kiểm tra.',
] as const;

export function practiceHint(lessonId: string, index: number, explanation: string): string {
  return (lessonId === 'grade-5-review-natural' ? naturalReviewHints[index] : undefined) ?? explanation;
}
