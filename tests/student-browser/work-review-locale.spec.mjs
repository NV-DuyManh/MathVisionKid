import { test, expect, sites, login } from '../browser/fixtures.mjs';

const problemText = 'Lớp có 40 học sinh, gồm 25 học sinh nữ. Học sinh nữ chiếm bao nhiêu phần trăm cả lớp?';
const written = [
  'Tỉ số số nữ và cả lớp: 40 : 25 = 1,6.',
  'Đổi sang phần trăm: 1,6 = 160%.',
  'Đáp số: 160%.',
];
const corrected = [
  'Tỉ số số nữ và cả lớp: 25 : 40 = 0,625.',
  'Đổi sang phần trăm: 0,625 = 62,5%.',
  'Đáp số: 62,5%.',
];

for (const busy of [false, true]) test(
  `typed percent correction preserves visible symbols through Student Work Review (provider ${busy ? 'busy' : 'available'})`,
  async ({ page, app }) => {
  app.realStudent = true;
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/quizzes/from-learning', ({ json }) => json({ offered: false, quiz: null }));
  const received = [];
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => {
    received.push(body);
    expect(body).toMatchObject({ problemText, problemConfirmed: true, workConfirmed: true });
    const isCorrected = received.length > 1;
    const rows = (isCorrected ? corrected : written).map((sourceText, lineIndex) => ({
      sourceText, lineIndex, rowKind: lineIndex === 2 ? 'ANSWER' : 'CALCULATION',
      status: isCorrected ? 'OK' : 'FIX', errorKind: isCorrected ? 'NONE' : lineIndex === 0 ? 'OPERAND' : 'DEPENDENT',
      arithmeticCorrect: lineIndex === 2 ? null : true,
      feedback: isCorrected ? 'Dòng này phù hợp.' : 'Em đối chiếu lại tỉ số với đề.',
      hints: [],
    }));
    expect(body.workText).toBe(rows.map(row => row.sourceText).join('\n'));
    const approved = isCorrected && !busy;
    return json({ sourceId: body.sourceId, completionVersion: 2,
      status: isCorrected ? (approved ? 'CORRECT' : 'NEEDS_REVIEW') : 'NEEDS_REVISION',
      arithmeticVerified: isCorrected, complete: approved ? true : null, missingPart: '', missingParts: [],
      summary: isCorrected && busy ? 'Mình đang bận nên chưa đối chiếu được với đề.' : 'Nhận xét về bài làm.',
      praise: approved ? 'Em đã chọn đúng tỉ số.' : '',
      nextAction: 'Em đối chiếu với đề bài nhé.', alternative: '', rows });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(sites.portal.origin + '/study/learning/math-guide?' +
    new URLSearchParams({ problemText, workText: written.join('\n') }));
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await page.getByRole('button', { name: 'Em nhập các dòng vừa sửa', exact: true }).click();
  const submit = page.getByRole('button', { name: 'Nhận xét lại bài', exact: true });
  await expect(submit).toBeDisabled();
  const finalAnswer = page.getByRole('textbox', { name: 'Dòng 3 em vừa sửa', exact: true });
  for (let i = 0; i < corrected.length; i++) {
    await page.getByRole('textbox', { name: 'Dòng ' + (i + 1) + ' em vừa sửa', exact: true }).fill(corrected[i]);
  }
  await finalAnswer.fill('Đáp số: 62,�%.');
  await expect(submit).toBeDisabled();
  await expect(page.getByText(/Dòng bài làm cần chỉnh: 3\./)).toBeVisible();
  expect(received).toHaveLength(1);
  await finalAnswer.fill(corrected[2]);
  await submit.click();
  const success = page.getByText('Em làm đúng rồi!', { exact: true });
  if (busy) {
    await expect(page.getByText('Mình mới kiểm tra phần tính toán', { exact: true })).toBeVisible();
    await expect(page.getByText('Mình đang bận nên chưa đối chiếu được với đề.', { exact: true })).toBeVisible();
    await expect(success).toHaveCount(0);
    await page.getByRole('button', { name: 'Thử lại nhận xét', exact: true }).click();
    await expect.poll(() => received.length).toBe(3);
    expect(received[2].workText).toBe(corrected.join('\n'));
  } else {
    await expect(success).toBeVisible();
    expect(received).toHaveLength(2);
  }
});

test('an unchecked answer glyph is blocked before HTTP and can be edited in place', async ({ page, app }, info) => {
  app.realStudent = true;
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  const work = ['5 × 2 = 10 (bút).', 'Đáp số: 10 bút.'];
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => {
    expect(body.workText).toBe(work.join('\n'));
    return json({ sourceId: body.sourceId, status: 'NEEDS_REVIEW', complete: null, completionVersion: 2,
      arithmeticVerified: true, summary: 'Chưa đối chiếu toàn bài.', praise: '', nextAction: 'Em giữ bài để thử lại nhé.', alternative: '',
      rows: work.map((sourceText, lineIndex) => ({ sourceText, lineIndex, status: 'OK', rowKind: lineIndex ? 'ANSWER' : 'CALCULATION',
        arithmeticCorrect: lineIndex ? null : true, errorKind: 'NONE', feedback: 'Dòng đã kiểm tra.', hints: [] })) });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({
    problemText: 'Có 5 nhóm, mỗi nhóm 2 bút. Hỏi có bao nhiêu bút?',
    workText: '5 × 2 = 10 (bút).\nĐáp số: □ bút.',
  })}`);
  const send = page.getByRole('button', { name: 'Bài đã làm', exact: true });
  await expect(send).toBeDisabled();
  await expect(page.getByText(/Dòng bài làm cần chỉnh: 2\./)).toBeVisible();
  const requests = () => app.requests.filter(request => request.path === '/student/tutor/work-review');
  expect(requests()).toHaveLength(0);
  await page.screenshot({ path: info.outputPath('unchecked-glyph.png') });
  await page.getByRole('button', { name: 'Chỉnh chỗ chưa đọc đúng', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nội dung bài làm', exact: true }).fill(work.join('\n'));
  await page.getByRole('button', { name: 'Dùng nội dung này', exact: true }).click();
  await send.click();
  await expect(page.getByText('Chưa đối chiếu toàn bài.', { exact: true })).toBeVisible();
  expect(requests()).toHaveLength(1);
});

test('a late review for the previous source cannot replace the new review', async ({ page, app }) => {
  app.realStudent = true;
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  const delayed = Promise.withResolvers();
  const completed = Promise.withResolvers();
  const requestIds = [];
  app.responses.set('POST /student/tutor/work-review', async ({ body, json }) => {
    requestIds.push(body.sourceId);
    const old = body.workText === '5 × 2 = 10';
    if (old) await delayed.promise;
    try {
      return await json({ sourceId: body.sourceId, status: 'NEEDS_REVIEW', complete: null, completionVersion: 2,
        arithmeticVerified: true, summary: old ? 'Nhận xét cho bài cũ.' : 'Chưa đối chiếu bài mới.', praise: '',
        nextAction: 'Em có thể thử lại nhé.', alternative: '', rows: [{ sourceText: body.workText,
          lineIndex: 0, status: 'OK', rowKind: 'CALCULATION', errorKind: 'NONE', arithmeticCorrect: true,
          feedback: 'Dòng đã kiểm tra.', hints: [] }] });
    } finally { if (old) completed.resolve(); }
  });
  const open = async (question, work) => {
    await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: question, workText: work })}`);
    await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  };
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  try {
    await open('Tính 5 × 2.', '5 × 2 = 10');
    await expect.poll(() => requestIds.length).toBe(1);
    await open('Tính 15 : 3.', '15 : 3 = 5');
    await expect(page.getByText('Chưa đối chiếu bài mới.', { exact: true })).toBeVisible();
    delayed.resolve();
    await completed.promise;
    await expect(page.getByText('Nhận xét cho bài cũ.', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Chưa đối chiếu bài mới.', { exact: true })).toBeVisible();
    expect(requestIds).toHaveLength(2);
    expect(requestIds[1]).not.toBe(requestIds[0]);
  } finally { delayed.resolve(); }
});
