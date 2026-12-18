import { readLessonStorage, writeLessonStorage } from './lessonStorage';
export { sameStoredAnswer } from '../../../../../packages/shared-contracts/src/practiceAnswer';

export type LearningProgress={version:1;at:number;lessonId:string;sessionId:string;revision:number;stepIndex:number;problemText:string;workText:string;attempt:string;question?:string;reviewing?:boolean;completedAnswers?:string[];summaryStage?:'summary'|'solving'};
const keyFor=(owner:string)=>`mathvision_progress_${Array.from(owner).map(c=>c.codePointAt(0)!.toString(16)).join('_')}`;
export function validLearningProgress(value:unknown):value is LearningProgress {
  const row=value as LearningProgress;
  return !!row&&row.version===1&&Number.isFinite(row.at)&&row.at<=Date.now()&&Date.now()-row.at<7*86400000
    &&typeof row.lessonId==='string'&&row.lessonId.length>0&&row.lessonId.length<=100
    &&typeof row.sessionId==='string'&&row.sessionId.length>=20&&row.sessionId.length<=100
    &&Number.isInteger(row.revision)&&row.revision>=0&&Number.isInteger(row.stepIndex)&&row.stepIndex>=0&&row.stepIndex<=10
    &&typeof row.problemText==='string'&&row.problemText.trim().length>=3&&row.problemText.length<=4000
    &&typeof row.workText==='string'&&row.workText.length<=6000&&typeof row.attempt==='string'&&row.attempt.length<=500
    &&(row.completedAnswers===undefined||Array.isArray(row.completedAnswers)&&row.completedAnswers.length<=10
      &&row.completedAnswers.every(answer=>typeof answer==='string'&&answer.length<=500))
    &&(row.question===undefined||typeof row.question==='string'&&row.question.length<=500)&&(row.reviewing===undefined||typeof row.reviewing==='boolean')
    &&(row.summaryStage===undefined||['summary','solving'].includes(row.summaryStage));
}
export async function loadLearningProgress(owner?:string):Promise<LearningProgress|null>{
  if(!owner)return null;
  try{const parsed=JSON.parse(await readLessonStorage(keyFor(owner))||'null');return validLearningProgress(parsed)?parsed:null;}catch{return null;}
}
export async function saveLearningProgress(owner:string|undefined,row:LearningProgress):Promise<void>{
  if(!owner||!validLearningProgress(row))throw new Error('Chưa lưu được tiến độ.');
  await writeLessonStorage(keyFor(owner),JSON.stringify(row));
}

export async function discardLearningProgress(owner: string | undefined, lessonId: string) {
  if (owner && (await loadLearningProgress(owner))?.lessonId === lessonId) await writeLessonStorage(keyFor(owner), 'null');
}
