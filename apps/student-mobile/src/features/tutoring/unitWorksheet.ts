import type { NotebookQuestion } from './api/TutorService';

export type WorksheetPart = { label: string; text: string };
type RemovedPart = { label: string; index: number };
export type WorksheetProgress = {
  order: string[]; completed: string[]; active: string | null; paused: boolean; removed: RemovedPart[];
};
export type WorksheetCheckpoint = Omit<WorksheetProgress, 'removed'> & { removed?: RemovedPart[] };

const letters = 'abcdefgh';
const header = /^(?:(?:câu|bài)\s+\d+\s*[.):]?\s*)?điền số thích hợp vào chỗ (?:trống|chấm)[.:]?\s+/iu;
const unit = /(?:(?:km|hm|dam|dm|cm|mm|m)(?:\s*(?:[²³]|\^[23]|[23]))?|ha|tấn|tạ|yến|kg|hg|dag|mg|g|dl|cl|ml|l|tuần|ngày|giờ|phút|giây)/u.source;
const amount = /(?:\d{1,3}(?:[ \u00a0\u202f\u2009]+\d{3})+|\d{1,9})(?:[.,]\d{1,9})?/u.source;
const blank = new RegExp('^' + amount + '\\s*' + unit + '(?:\\s*' + amount + '\\s*' + unit
  + ')?\\s*=\\s*(?:[.…]{2,}|…|\\?)\\s*' + unit + '\\s*[.]?$', 'iu');

export function unitWorksheetParts(source: string): WorksheetPart[] {
  const heading = header.exec(source.trim());
  if (!heading || source.includes('[?]')) return [];
  const body = source.trim().slice(heading[0].length);
  const matches = [...body.matchAll(/(?:^|\s)([a-h])[.)]\s*/gu)];
  if (matches[0]?.index !== 0 || matches.length < 2) return [];
  const parts = matches.map((match, index) => {
    const text = body.slice(match.index! + match[0].length, matches[index + 1]?.index).trim();
    const label = match[1];
    return { label, text };
  }).sort((left, right) => left.label.localeCompare(right.label));
  return parts.every((part, index) => part.label === letters[index] && blank.test(part.text)) ? parts : [];
}

// OCR can already have split a single independent exercise into labeled questions.
export function combineUnitWorksheet(questions: NotebookQuestion[]): string | null {
  const rows = questions.map(question => {
    const label = question.label.match(/^(.+) · ([a-h])$/u);
    const match = header.exec(question.problemText.trim());
    return label && match && {
      group: label[1], label: label[2], heading: match[0].trim(),
      row: question.problemText.trim().slice(match[0].length),
    };
  });
  const first = rows[0];
  if (!first || !rows.every(row => row && row.group === first.group && row.heading === first.heading)) return null;
  const source = [first.heading, ...rows.map(row => row!.label + ') ' + row!.row)].join('\n');
  return unitWorksheetParts(source).length === rows.length ? source : null;
}

export function restoreWorksheet(parts: WorksheetPart[], saved?: WorksheetCheckpoint): WorksheetProgress {
  const labels = parts.map(part => part.label);
  if (!saved || !Array.isArray(saved.order) || !Array.isArray(saved.completed)
      || new Set(saved.order).size !== saved.order.length || !saved.order.every(label => labels.includes(label))
      || new Set(saved.completed).size !== saved.completed.length || !saved.completed.every(label => labels.includes(label))
      || !(saved.active === null || saved.order.includes(saved.active)) || typeof saved.paused !== 'boolean') {
    return { order: labels, completed: [], active: null, paused: false, removed: [] };
  }
  const missing = labels.filter(label => !saved.order.includes(label));
  const removed = saved.removed;
  if (Array.isArray(removed) && removed.length === missing.length
      && removed.every(item => item && missing.includes(item.label) && Number.isInteger(item.index)
        && item.index >= 0 && item.index < labels.length)
      && new Set(removed.map(item => item.label)).size === missing.length) {
    return { ...saved, removed };
  }
  // Older drafts persisted only the visible cards. Use the source order for missing positions.
  return { ...saved, removed: missing.reverse().map(label => ({ label, index: labels.indexOf(label) })) };
}
