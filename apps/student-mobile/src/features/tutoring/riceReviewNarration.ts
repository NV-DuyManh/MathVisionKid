import type { RiceWorkReviewPart } from '../../data/riceWorkReviewSpeech';
import { workReviewLines, type WorkReview } from './api/TutorService';

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
  .replace(/(?:ki|ky)[\s-]*lo[\s-]*gam/g, 'kg');

export function isRiceReviewPrompt(problemText: string): boolean {
  const normalized = fold(problemText).replace(/\s+/g, ' ').replace(/\s+([?,.])/g, '$1').trim();
  return /^mot cua hang(?: (?:ban )?gao)? trong 2\s*ngay ban duoc 10\s*kg gao[.,]? (?:vay )?hoi trong 7\s*ngay,? (?:thi )?cua hang (?:do )?(?:da )?ban duoc bao (?:nhieu )?kg gao\?? biet so kg gao (?:ban (?:duoc )?moi ngay|moi ngay ban(?: duoc)?) (?:la )?(?:nhu nhau|bang nhau)\.?$/.test(normalized);
}
const calculation = (text: string) => fold(text).replace(/[:÷∶]/g, '/').replace(/[×x]/g, '*')
  .replace(/＝/g, '=').replace(/[\s()]/g, '').replace(/\.$/, '');

/** Not an OCR classifier: match only the confirmed source AND its verified row outcomes. */
export function riceReviewNarration(problemText: string, workText: string, result: WorkReview): RiceWorkReviewPart | null {
  if (!isRiceReviewPrompt(problemText)) return null;
  const sourceRows = workReviewLines(workText);
  if (sourceRows.length !== result.rows.length
    || result.rows.some((row, index) => row.lineIndex !== index || row.sourceText !== sourceRows[index])) return null;
  const rows = result.rows.filter(row => row.rowKind === 'CALCULATION');
  if (rows.length !== 2) return null;
  const [daily, total] = rows;
  const dailyExpression = calculation(daily.sourceText);
  const totalExpression = calculation(total.sourceText);
  if (result.status === 'CORRECT' && result.complete !== false
    && daily.status === 'OK' && daily.arithmeticCorrect === true && total.status === 'OK' && total.arithmeticCorrect === true
    && dailyExpression === '10/2=5kg' && totalExpression === '5*7=35kg') return 'solution';
  if (result.status === 'NEEDS_REVISION' && daily.status === 'FIX' && daily.errorKind === 'CALCULATION'
    && daily.arithmeticCorrect === false && total.arithmeticCorrect === true
    && dailyExpression === '10/2=6kg' && totalExpression === '6*7=42kg') return 'step-1';
  return null;
}
