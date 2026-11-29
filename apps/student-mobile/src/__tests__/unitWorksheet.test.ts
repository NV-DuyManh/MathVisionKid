import { combineUnitWorksheet, restoreWorksheet, unitWorksheetParts } from '../features/tutoring/unitWorksheet';

const heading = 'Câu 1. Điền số thích hợp vào chỗ trống:';
const rows = ['18 m 36 cm = ... m', '7 m² 4 dm² = … m²', '6 tấn 58 kg = ... tấn', '4 200 ml = ... l'];
const question = [heading, ...rows.map((row, i) => 'abcd'[i] + ') ' + row)].join('\n');

test('recovers the same independent worksheet when OCR reads columns out of order', () => {
  const questions = [0, 2, 1, 3].map(index => ({
    label: 'Câu 1 · ' + 'abcd'[index], problemText: heading + '\n' + rows[index], uncertain: false,
  }));
  expect(unitWorksheetParts(combineUnitWorksheet(questions)!)).toEqual(unitWorksheetParts(question));
  expect(unitWorksheetParts(question).map(part => part.label)).toEqual(['a', 'b', 'c', 'd']);
  expect(combineUnitWorksheet([...questions, { ...questions[0], label: 'Câu 2 · a' }])).toBeNull();
});

test('keeps dependent, incomplete and unrecognized instructions out of the cards', () => {
  expect(unitWorksheetParts(question.replace(rows[1], 'Dùng kết quả ở ý a để trả lời.'))).toEqual([]);
  expect(unitWorksheetParts(question.replace('6 tấn 58 kg', '6 tấn [?] kg'))).toEqual([]);
  expect(unitWorksheetParts(question + '\nSau đó cộng các kết quả.')).toEqual([]);
});

test('restores a valid order and completion but rejects a checkpoint with missing active card', () => {
  const parts = unitWorksheetParts(question);
  const saved = { order: ['c', 'a', 'd'], completed: ['c'], active: 'd', paused: false, removed: [{ label: 'b', index: 2 }] };
  expect(restoreWorksheet(parts, saved)).toEqual(saved);
  expect(restoreWorksheet(parts, { ...saved, active: 'b' }).order).toEqual(['a', 'b', 'c', 'd']);
});

test('recovers skipped cards from older drafts without discarding progress', () => {
  const parts = unitWorksheetParts(question);
  const saved = { order: ['d', 'a'], completed: ['d', 'b'], active: null, paused: true };
  const restored = { ...saved, removed: [{ label: 'c', index: 2 }, { label: 'b', index: 1 }] };
  expect(restoreWorksheet(parts, saved)).toEqual(restored);
  expect(restoreWorksheet(parts, { ...saved, removed: [{ label: 'd', index: -1 }] })).toEqual(restored);
});
