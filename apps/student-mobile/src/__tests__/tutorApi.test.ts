import { Platform } from 'react-native';
import apiClient from '../services/api/apiClient';
import { TutorGuideRequest, TutorService } from '../features/tutoring/api/TutorService';

jest.mock('../services/api/apiClient', () => ({ __esModule: true, default: { post: jest.fn() } }));

const request: TutorGuideRequest = {
  problemText: 'Lan có 12 viên bi, thêm 5 viên. Hỏi có tất cả bao nhiêu viên?',
  problemConfirmed: true, stage: 'UNDERSTAND', studentAttempt: '', hintLevel: 0,
};
const guidance = { stage: 'UNDERSTAND', hint: 'Tìm số bi ban đầu và số bi được thêm.', question: 'Đề yêu cầu tìm gì?', feedback: '', guarded: false };

beforeEach(() => jest.clearAllMocks());

it('keeps question selection separate from lesson confirmation', async () => {
  const data = { kind: 'MULTIPLE', problemText: '', lines: [], needsProblem: false, needsCrop: false,
    questions: [{ label: 'Câu 1', problemText: 'Tính 1+1=?', uncertain: false }, { label: 'Câu 2', problemText: 'Tính 2+3=?', uncertain: false }] };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.inspect('file:///masked.jpg', true)).resolves.toEqual(data);
  for (const patch of [{ questions: [null] }, { questions: [data.questions[0], data.questions[0]] },
    { kind: 'PROBLEM' }, { needsCrop: true }, { questions: [{ ...data.questions[0], uncertain: 'false' }] }]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, ...patch } });
    await expect(TutorService.inspect('file:///masked.jpg', true)).rejects.toThrow('Chưa đọc được hướng dẫn');
  }
});

it('prepares a private source without claiming confirmation and keeps the normal timeout', async () => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { phase: 'preparing' } });
  await TutorService.prepareLesson('Có 7 hộp, mỗi hộp 9 bút.', '');
  expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/lesson/prepare',
    { problemText: 'Có 7 hộp, mỗi hộp 9 bút.', workText: '' }, { timeout: 45000, signal: undefined });
  (apiClient.post as jest.Mock).mockClear();
  await TutorService.prepareLesson('Có [?] bút.', '');
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('requires confirmation and validates the long-division check response', async () => {
  const division = { dividend: '49572', divisor: '6', quotient: '8262', rows: ['015', '037', '012', '00'] };
  await expect(TutorService.checkDivision(division, false)).rejects.toThrow();
  expect(apiClient.post).not.toHaveBeenCalled();
  const data = { status: 'CORRECT', field: '', rowIndex: null, message: 'Đã đúng.' };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.checkDivision(division, true)).resolves.toEqual(data);
  expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/division/check', { division, confirmed: true }, expect.anything());
  for (const bad of [{ ...data, field: 'quotient' }, { ...data, status: 'TRY_AGAIN', field: 'rows', rowIndex: 40 }, { ...data, rowIndex: 0 }]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: bad });
    await expect(TutorService.checkDivision(division, true)).rejects.toThrow();
  }
});

it('passes through exact written division fields but rejects corrupt structured readings', async () => {
  const division = { dividend: '17843', divisor: '3', quotient: '59947', rows: ['028', '014', '023', '02'] };
  const data = { kind: 'WORK', problemText: '', needsProblem: true,
    lines: [{ text: '17843 : 3', box: null, uncertain: true, division }] };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.inspect('file:///masked.jpg', true)).resolves.toEqual(data);
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, lines: [{ ...data.lines[0], division: { ...division, rows: ['solve it'] } }] } });
  await expect(TutorService.inspect('file:///masked.jpg', true)).rejects.toThrow();
});

it('accepts bounded repair hints and rejects invalid or unearned guidance', async () => {
  const division = { dividend: '87', divisor: '4', quotient: '22', rows: ['07', '3'] };
  const data = { status: 'TRY_AGAIN', field: 'quotient', rowIndex: null, message: 'Xem lại lượt 2.',
    hints: ['Lấy 7 chia 4.', 'Thử nhân 4 với một chữ số.'] };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.checkDivision(division, true)).resolves.toEqual(data);
  for (const bad of [null, [''], ['a'.repeat(301)], ['a', 'b', 'c'], [123]]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, hints: bad } });
    await expect(TutorService.checkDivision(division, true)).rejects.toThrow();
  }
  for (const status of ['CORRECT', 'NEEDS_REVIEW']) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, status,
      field: status === 'CORRECT' ? '' : 'quotient' } });
    await expect(TutorService.checkDivision(division, true)).rejects.toThrow();
  }
});

it.each([
  [{ kind: 'UNREADABLE', problemText: '', lines: [], needsProblem: false, needsCrop: true }, true],
  [{ kind: 'UNREADABLE', problemText: '', lines: [], needsProblem: false, needsCrop: 'true' }, false],
  [{ kind: 'WORK', problemText: '', lines: [{ text: 'first row', box: null, uncertain: false }], needsProblem: true, needsCrop: true }, false],
])('validates crop-required feedback before rendering partial content', async (data, valid) => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  if (valid) await expect(TutorService.inspect('file:///masked.jpg', true)).resolves.toEqual(data);
  else await expect(TutorService.inspect('file:///masked.jpg', true)).rejects.toThrow('Chưa đọc được hướng dẫn');
});

const publicLesson = { sessionId: 'abcdefghijklmnopqrstuv', revision: 0, topic: 'Thêm bút', goal: 'Tìm số bút', outline: ['Chọn phép tính', 'Tính số bút'],
  stepIndex: 0, completed: [], status: 'READY', feedback: '', step: { title: 'Chọn phép tính', explanation: 'Xem số bút thay đổi.', question: 'Em chọn phép tính nào?',
    choices: ['Cộng', 'Trừ'], expression: '', unit: '', workExcerpt: '' } };

it('accepts bounded completed questions and refuses choices inconsistent with the checked answer', async () => {
  const checked = { ...publicLesson.step, answer: 'Cộng' };
  const data = { ...publicLesson, revision: 1, stepIndex: 1, completed: [checked] };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).resolves.toEqual(data);
  for (const patch of [{ question: 'x'.repeat(221) }, { choices: null }, { choices: ['Cộng', 'Cộng'] },
    { choices: ['Trừ', 'Nhân'] }, { choices: ['Cộng', ''] }, { choices: Array(5).fill('Cộng') }]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, completed: [{ ...checked, ...patch }] } });
    await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow('Chưa đọc được hướng dẫn');
  }
});

it('validates resumed review against the last checked answer before rendering it', async () => {
  const checked = { ...publicLesson.step, answer: 'Cộng' };
  const review = { question: checked.question, choices: checked.choices, studentAnswer: 'Cộng' };
  const data = { ...publicLesson, revision: 1, stepIndex: 1, completed: [checked], review };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.resumeLesson(data.sessionId, request.problemText)).resolves.toEqual(data);
  for (const patch of [{ review: true }, { review: { ...review, question: 'x'.repeat(221) } },
    { review: { ...review, choices: null } }, { review: { ...review, choices: ['Cộng', 'Cộng'] } },
    { review: { ...review, choices: ['Trừ', 'Nhân'] } }, { review: { ...review, studentAnswer: 'Trừ' } },
    { completed: [], stepIndex: 0 }]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, ...patch } });
    await expect(TutorService.resumeLesson(data.sessionId, request.problemText)).rejects.toThrow('Chưa đọc được hướng dẫn');
  }
});

it('accepts a complete single-step calculation and a single-step multiple-choice exercise', async () => {
  for(const step of [
    { ...publicLesson.step, title:'Tính', choices:[], expression:'1+1' },
    { ...publicLesson.step, title:'Chọn số thập phân', choices:['0,850','0,805'] },
  ]) {
    const data={...publicLesson,outline:[step.title],step};
    (apiClient.post as jest.Mock).mockResolvedValue({data});
    await expect(TutorService.startLesson('1+1=?','',{problemConfirmed:true,workConfirmed:false})).resolves.toEqual(data);
  }
  (apiClient.post as jest.Mock).mockResolvedValue({data:{...publicLesson,outline:[]}});
  await expect(TutorService.startLesson('1+1=?','',{problemConfirmed:true,workConfirmed:false})).rejects.toThrow();
});

const summaryLesson = { ...publicLesson, revision: 2, understandingSteps: 3, stepIndex: 2,
  outline: ['Dữ kiện', 'Câu hỏi', 'Đối chiếu', ...publicLesson.outline],
  completed: [
    { kind: 'UNDERSTAND', title: 'Dữ kiện', expression: '', answer: 'Lan có 12 bút', unit: '', explanation: 'Đọc đề.' },
    { kind: 'UNDERSTAND', title: 'Câu hỏi', expression: '', answer: 'Hỏi có tất cả bao nhiêu bút?', unit: '', explanation: 'Đọc đề.' },
  ], step: { ...publicLesson.step, kind: 'UNDERSTAND' } };

it('accepts only an aligned boolean verdict for the current step and never sends it as a grade', async () => {
  const data = { ...publicLesson, step: { ...publicLesson.step, choiceChecks: [true, false] } };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  const current = await TutorService.startLesson('Lan có 12 bút, thêm 5 bút.', '', { problemConfirmed: true, workConfirmed: false });
  expect(current.step?.choiceChecks).toEqual([true, false]);
  await TutorService.answerLesson(current, 'Trừ');
  expect(apiClient.post).toHaveBeenLastCalledWith('/student/tutor/lesson/answer', {
    sessionId: current.sessionId, revision: 0, answer: 'Trừ', hint: false,
  }, expect.anything());
  for (const choiceChecks of [null, true, [true], [true, true], [false, false], [1, false], [true, false, true]]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, step: { ...data.step, choiceChecks } } });
    await expect(TutorService.startLesson('Lan có 12 bút, thêm 5 bút.', '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow();
  }
});
const sourceSummary = { givens: ['Lan có 12 bút', 'thêm 5 bút', 'Hai nhóm cùng màu'], question: 'Hỏi có tất cả bao nhiêu bút?' };

const readingOnly = { ...publicLesson, understandingSteps: 3, preparingMath: true,
  outline: ['Dữ kiện', 'Câu hỏi', 'Đối chiếu'], step: { ...publicLesson.step, kind: 'UNDERSTAND' } };
it.each(['PREPARING', 'RETRYABLE', 'UNAVAILABLE'])('retains three checked answers while math is %s without accepting fake completion', async status => {
  const data = { ...readingOnly, status, step: null, stepIndex: 3, revision: 3,
    completed: [...summaryLesson.completed, { ...summaryLesson.completed[0], answer: 'Đúng' }] };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.lessonPreparation(data, true)).resolves.toEqual(data);
  expect(apiClient.post).toHaveBeenLastCalledWith('/student/tutor/lesson/preparation', {
    sessionId: data.sessionId, revision: 3, retry: true,
  }, expect.anything());
  const timed = { ...data, retryAfterSeconds: status === 'PREPARING' ? 0 : 5 };
  (apiClient.post as jest.Mock).mockResolvedValue({ data: timed });
  await expect(TutorService.lessonPreparation(data)).resolves.toEqual(timed);
  for (const patch of [{ preparingMath: false }, { status: 'COMPLETE' }, { stepIndex: 2 }, { conclusion: 'Đáp số: 60 cây.' },
    ...[-1, 61, 1.5, '5', null].map(retryAfterSeconds => ({ retryAfterSeconds })),
    ...(status === 'PREPARING' ? [{ retryAfterSeconds: 5 }] : [])]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...data, ...patch } });
    await expect(TutorService.lessonPreparation(data)).rejects.toThrow();
  }
});
it('opens explicit source reading while the reviewed mathematics is still preparing', async () => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: readingOnly });
  const confirmation = { problemConfirmed: true, workConfirmed: false, guidedUnderstanding: true, startWithReading: true };
  await expect(TutorService.startLesson(request.problemText, '', confirmation)).resolves.toEqual(readingOnly);
  expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/lesson', { problemText: request.problemText, workText: '', ...confirmation }, expect.objectContaining({ timeout: 45000 }));
});
it.each([
  { ...readingOnly, preparingMath: false }, { ...readingOnly, preparingMath: 'true' },
  { ...readingOnly, preparingMath: null }, { ...readingOnly, understandingSteps: 0 },
  { ...readingOnly, step: { ...readingOnly.step, kind: 'MATH' } },
  { ...readingOnly, status: 'COMPLETE', step: null },
])('rejects missing or forged reading-only protocol states', async data => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow();
});

it.each([undefined, null, sourceSummary,
  { givens: Array(12).fill('a'.repeat(200)), question: 'a'.repeat(100) },
])('accepts optional bounded summaries after both source selections', async summary => {
  const data = { ...summaryLesson, summary };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.answerLesson(publicLesson as any, 'Hỏi có tất cả bao nhiêu bút?')).resolves.toEqual(data);
});

it.each([
  false, [], 'text', {}, { ...sourceSummary, givens: [] }, { ...sourceSummary, givens: null },
  { ...sourceSummary, givens: [' '] }, { ...sourceSummary, givens: [1] },
  { ...sourceSummary, givens: ['a'.repeat(201)] }, { ...sourceSummary, givens: Array(13).fill('fact') },
  { ...sourceSummary, question: '' }, { ...sourceSummary, question: ' ' },
  { ...sourceSummary, question: 'a'.repeat(101) }, { ...sourceSummary, question: 1 },
])('rejects malformed source summaries at the API boundary', async summary => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...summaryLesson, summary } });
  await expect(TutorService.answerLesson(publicLesson as any, 'question')).rejects.toThrow('Chưa đọc được hướng dẫn');
});

it.each([
  { ...publicLesson, understandingSteps: 3, outline: summaryLesson.outline, step: summaryLesson.step },
  { ...summaryLesson, stepIndex: 1, completed: summaryLesson.completed.slice(0, 1) },
])('rejects summaries published before the reading boundary', async response => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...response, summary: sourceSummary } });
  await expect(TutorService.answerLesson(publicLesson as any, 'answer')).rejects.toThrow('Chưa đọc được hướng dẫn');
});

it.each([0, 1])('accepts the source summary at the boundary for %i reading steps', async understandingSteps => {
  const data = { ...publicLesson, understandingSteps, summary: sourceSummary,
    outline: understandingSteps ? ['Dữ kiện', ...publicLesson.outline] : publicLesson.outline,
    step: understandingSteps ? { ...publicLesson.step, kind: 'UNDERSTAND' } : publicLesson.step };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false }))
    .resolves.toEqual(data);
});

it.each([2, 6])('opts into three comprehension steps with %i math steps while retaining existing arguments', async mathSteps => {
  const data = { ...publicLesson, understandingSteps: 3,
    outline: ['Dữ kiện', 'Câu hỏi', 'Đối chiếu', ...publicLesson.outline, ...Array(mathSteps - 2).fill('Tính')],
    step: { ...publicLesson.step, kind: 'UNDERSTAND' } };
  const confirmation = { problemConfirmed: true, workConfirmed: false, guidedUnderstanding: true };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.startLesson(request.problemText, '', confirmation)).resolves.toEqual(data);
  expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/lesson',
    { problemText: request.problemText, workText: '', ...confirmation }, expect.anything());
});

it.each([
  { understandingSteps: 1 }, { understandingSteps: '3' },
  { understandingSteps: 3, outline: ['Dữ kiện', 'Câu hỏi', 'Đối chiếu', 'Tính'] },
  { understandingSteps: 3, outline: Array(10).fill('Bước') },
  { understandingSteps: 3, outline: Array(5).fill('Bước'), step: { ...publicLesson.step, kind: 'MATH' } },
  { understandingSteps: 3, outline: Array(5).fill('Bước'), step: { ...publicLesson.step, kind: 'UNDERSTAND', expression: '12+5' } },
  { step: { ...publicLesson.step, kind: 'UNKNOWN' } },
  { step: { ...publicLesson.step, kind: null } },
  { understandingSteps: 3, outline: Array(5).fill('Bước'), stepIndex: 1,
    completed: [{ title: 'Dữ kiện', answer: 'Lan có 12 bút', expression: '', unit: '', explanation: 'Đọc đề.' }],
    step: { ...publicLesson.step, kind: 'UNDERSTAND' } },
])('rejects malformed comprehension metadata and calculation mixed into the reading phase', async patch => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...publicLesson, ...patch } });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false }))
    .rejects.toThrow('Chưa đọc được hướng dẫn');
});

it('retains bounded teaching actions from the backend', async () => {
  const data = { ...publicLesson, step: { ...publicLesson.step, guidance: ['Đọc điều được cho.', 'Giải thích vì sao gộp hai nhóm.'] } };
  (apiClient.post as jest.Mock).mockResolvedValue({ data });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).resolves.toEqual(data);
});

it.each([null, [1], [' '], ['x'.repeat(501)], Array(7).fill('Ý')])('rejects malformed teaching on current and completed steps', async guidance => {
  for (const patch of [
    { step: { ...publicLesson.step, guidance } },
    { stepIndex: 1, completed: [{ title: 'Tính', expression: '12+5', answer: '17', unit: 'bút', explanation: 'Gộp hai nhóm.', guidance }] },
  ]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...publicLesson, ...patch } });
    await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow('Chưa đọc được hướng dẫn');
  }
});

it.each([
  { conclusion: 'Đáp số: 17 bút.' },
  { step: { ...publicLesson.step, solutionSentence: 'x'.repeat(221) } },
  { stepIndex: 1, completed: [{ title: 'Tính', expression: '12+5', answer: '17', unit: 'bút', explanation: 'Gộp hai nhóm.', calculationDetails: ['x'.repeat(501)] }] },
])('rejects malformed solution fields and premature final answers', async patch => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...publicLesson, ...patch } });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow('Chưa đọc được hướng dẫn');
});

it('rejects unconfirmed source content before making any lesson request', async () => {
  for (const [problem, work, confirmation] of [
    [request.problemText, '', { problemConfirmed: false, workConfirmed: false }],
    [request.problemText, '3/2 = 1', { problemConfirmed: true, workConfirmed: false }],
    [request.problemText, '3/[?]', { problemConfirmed: true, workConfirmed: true }],
  ] as const) {
    await expect(TutorService.startLesson(problem, work, confirmation)).rejects.toThrow('kiểm tra lại');
  }
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('starts a lesson and sends only session revision and the pupil response for an answer', async () => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: publicLesson });
  const lesson = await TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false });
  await TutorService.answerLesson(lesson, 'Cộng');
  expect(apiClient.post).toHaveBeenLastCalledWith('/student/tutor/lesson/answer', {
    sessionId: publicLesson.sessionId, revision: 0, answer: 'Cộng', hint: false,
  }, expect.objectContaining({ timeout: 45000 }));
});

it('rejects an inconsistent or oversized public lesson', async () => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...publicLesson, stepIndex: 2 } });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow('Chưa đọc được hướng dẫn');
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...publicLesson, step: { ...publicLesson.step, explanation: 'a'.repeat(501) } } });
  await expect(TutorService.startLesson(request.problemText, '', { problemConfirmed: true, workConfirmed: false })).rejects.toThrow('Chưa đọc được hướng dẫn');
});

it('blocks image upload before privacy acknowledgement', async () => {
  await expect(TutorService.readProblem('file:///photo.jpg', false)).rejects.toThrow('thông tin cá nhân');
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('inspects a privacy-reviewed notebook and preserves line geometry', async () => {
  const oldOS = Platform.OS; const oldFormData = global.FormData; const parts: unknown[][] = [];
  Platform.OS = 'android';
  global.FormData = class { append(...values: unknown[]) { parts.push(values); } } as any;
  const result = { kind: 'WORK', problemText: '', needsProblem: true,
    lines: [{ text: '49 : 7 × 2 = 14 (con)', box: [120, 300, 700, 410], uncertain: false }] };
  (apiClient.post as jest.Mock).mockResolvedValue({ data: result });
  try {
    await expect(TutorService.inspect('file:///masked.jpg', true)).resolves.toEqual(result);
    expect(parts[0]).toEqual(['file', { uri: 'file:///masked.jpg', name: 'notebook.jpg', type: 'image/jpeg' }]);
    expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/inspect', expect.anything(), expect.objectContaining({ timeout: 60000 }));
  } finally { Platform.OS = oldOS; global.FormData = oldFormData; }
});

it('rejects malformed notebook boxes and invalid coaching focus before requests', async () => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { kind: 'WORK', problemText: '', needsProblem: true,
    lines: [{ text: 'bước', box: [500, 0, 100, 20], uncertain: false }] } });
  await expect(TutorService.inspect('file:///photo.jpg', true)).rejects.toThrow('Chưa đọc được hướng dẫn');
  const coach = { problemText: '', workText: '2 + 5 = 7', stage: 'CHECK_WORK' as const,
    studentAttempt: '', focusText: '49 : 7', hintLevel: 0, previousHint: '' };
  await expect(TutorService.coach(coach)).rejects.toThrow('Chưa đọc được hướng dẫn');
});

it('sends one selected work step to the coach', async () => {
  const coach = { problemText: '', workText: '2 + 5 = 7\n49 : 7 × 2 = 14', stage: 'CHECK_WORK' as const,
    studentAttempt: 'Em chia trước.', focusText: '49 : 7 × 2 = 14', hintLevel: 0, previousHint: '' };
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...guidance, stage: 'CHECK_WORK' } });
  await TutorService.coach(coach);
  expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/coach', coach, expect.objectContaining({ timeout: 45000 }));
});

it('uploads actual web image bytes with privacy acknowledgement and cancellation', async () => {
  const oldOS = Platform.OS;
  const oldFetch = global.fetch;
  const oldFormData = global.FormData;
  const parts: unknown[][] = [];
  const image = new Blob(['photo-bytes'], { type: 'image/jpeg' });
  const abort = new AbortController();
  Platform.OS = 'web';
  global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => image });
  global.FormData = class { append(...values: unknown[]) { parts.push(values); } } as any;
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { problemText: request.problemText, needsReview: true, notes: '' } });
  try {
    await TutorService.readProblem('blob:photo', true, abort.signal);
    expect(global.fetch).toHaveBeenCalledWith('blob:photo', { signal: abort.signal });
    expect(parts).toEqual([['file', image, 'tutor-photo.jpg'], ['privacyConfirmed', 'true']]);
    expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/read', expect.anything(), expect.objectContaining({ signal: abort.signal, timeout: 45000 }));
  } finally {
    Platform.OS = oldOS; global.fetch = oldFetch; global.FormData = oldFormData;
  }
});

it('uses the native multipart file format through the authenticated client', async () => {
  const oldOS = Platform.OS;
  const oldFormData = global.FormData;
  const parts: unknown[][] = [];
  Platform.OS = 'android';
  global.FormData = class { append(...values: unknown[]) { parts.push(values); } } as any;
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { problemText: '', needsReview: true, notes: '' } });
  try {
    await TutorService.readProblem('file:///masked-crop.jpg', true);
    expect(parts[0]).toEqual(['file', { uri: 'file:///masked-crop.jpg', name: 'tutor-photo.jpg', type: 'image/jpeg' }]);
  } finally { Platform.OS = oldOS; global.FormData = oldFormData; }
});

it.each([
  [{ problemConfirmed: false }, 'xác nhận'],
  [{ problemText: '  x  ' }, '3 đến 4000'],
  [{ stage: 'CHECK_WORK', studentAttempt: '  ' }, 'bước mình đã làm'],
  [{ hintLevel: 3 }, 'bước học'],
  [{ studentAttempt: 'x'.repeat(2001) }, 'quá dài'],
])('rejects invalid tutoring input before spending a request', async (patch, message) => {
  await expect(TutorService.guide({ ...request, ...patch } as TutorGuideRequest)).rejects.toThrow(message);
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('forwards the confirmed problem and actual student attempt without cloud credentials', async () => {
  const abort = new AbortController();
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...guidance, stage: 'CHECK_WORK', feedback: 'Em hãy kiểm tra hàng đơn vị.' } });
  const payload = { ...request, stage: 'CHECK_WORK' as const, studentAttempt: 'Em định cộng 12 với 5.' };
  await TutorService.guide(payload, abort.signal);
  expect(apiClient.post).toHaveBeenCalledWith('/student/tutor/guide', payload, { timeout: 45000, signal: abort.signal });
});

it.each([
  { ...guidance, stage: 'PLAN' },
  { ...guidance, hint: 'x'.repeat(801) },
  { ...guidance, question: '' },
  { ...guidance, feedback: 'x'.repeat(501) },
  { ...guidance, guarded: undefined },
])('does not render malformed or mismatched-stage guidance', async response => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: response });
  await expect(TutorService.guide(request)).rejects.toThrow('Chưa đọc được hướng dẫn');
});

it.each([undefined, 'x'.repeat(501)])('rejects malformed read notes', async notes => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { problemText: '', needsReview: true, notes } });
  await expect(TutorService.readProblem('file:///photo.jpg', true)).rejects.toThrow('Chưa đọc được hướng dẫn');
});
