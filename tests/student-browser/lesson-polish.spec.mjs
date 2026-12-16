import { fileURLToPath } from 'node:url';
import { test, expect, sites, login } from '../browser/fixtures.mjs';

const problem = 'Trong vườn có 1/3 số cây là cây táo, 2/5 số cây là cây xoài. Còn lại là cây cam. Hỏi táo và xoài chiếm bao nhiêu phần số cây trong vườn?';
const firstStep = {
  kind: 'MATH', title: 'Gộp hai phần đã biết', question: 'Táo và xoài chiếm mấy phần số cây?',
  explanation: 'Cộng hai phần cùng thuộc một khu vườn.', choices: [], expression: '1/3 + 2/5',
  unit: 'phần', workExcerpt: '', solutionSentence: 'Phân số chỉ số cây táo và xoài là:',
};

async function beginSolving(page) {
  await expect(page.getByTestId('lesson-summary-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Bắt đầu giải', exact: true }).click();
}

test('orchard lesson opens each calculation on hint two and checks an exact retry on a short phone', async ({ page, app }, testInfo) => {
  test.setTimeout(90000);
  const source = 'Bài 6\nVườn cây nhà bác Nam có 1/3 số cây là cây táo, 2/5 số cây là cây xoài, còn lại là cây cam. Biết rằng số cây cam có trong vườn là 16 cây. Hỏi trong vườn nhà bác Nam có tất cả bao nhiêu cây?';
  const given = 'Vườn cây nhà bác Nam có (1)/(3) số cây là cây táo';
  const asked = 'Hỏi trong vườn nhà bác Nam có tất cả bao nhiêu cây?';
  const reading = (title, question, choices) => ({ kind: 'UNDERSTAND', title, question, choices, expression: '', unit: '',
    explanation: 'Em đối chiếu với đề bài.', workExcerpt: '' });
  const steps = [reading('Nhận biết dữ kiện', 'Điều nào đề đã cho biết?', [given, asked]),
    reading('Tìm yêu cầu', 'Đề muốn em tìm gì?', [given, asked]), reading('Đối chiếu với đề', `«${asked}» là dữ kiện đã cho?`, ['Đúng', 'Sai']),
    { ...firstStep, title: 'Tìm phần cây cam', question: 'Phần cây cam là bao nhiêu?', expression: '1 − (1/3 + 2/5)', answerFormat: 'FRACTION' },
    { ...firstStep, title: 'Tìm tổng số cây', question: 'Cả vườn có bao nhiêu cây?', expression: '16 ÷ 4/15', unit: 'cây', answerFormat: 'INTEGER' }];
  const completed = [];
  let hintLevel = 0;
  const hints = () => completed.length === 3
    ? ['Coi cả vườn là một đơn vị.', 'Em quy đồng rồi tự tính các tử số.']
    : ['Nghĩ cách tìm cả vườn từ phần đã biết.', 'Em chia số cây cam cho phân số biểu thị phần cây cam.'];
  const state = (status = 'READY', feedback = '') => {
    const step = steps[completed.length];
    return { sessionId: 'lesson-orchard-fixture-0001', topic: 'Phân số', goal: 'Tự tính phần còn lại.',
      outline: steps.map(item => item.title), understandingSteps: 3, revision: completed.length, stepIndex: completed.length,
      step: step ? { ...step, explanation: 'Em xác định đại lượng cần tìm rồi nhập kết quả.', expression: hintLevel === 2 ? step.expression : '' } : null,
      completed, status, feedback, hintLevel, hintCount: step ? 2 : 0, revealedHints: hints().slice(0, hintLevel),
      summary: completed.length >= 2 ? { givens: ['1/3 số cây là cây táo', '2/5 số cây là cây xoài', 'Còn lại là cây cam', 'Có 16 cây cam'], question: asked } : null,
      conclusion: status === 'COMPLETE' ? 'Đáp số: 60 cây.' : '' };
  };
  app.realStudent = true;
  lessonFixtures(app);
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json(state()));
  app.responses.set('POST /student/tutor/lesson/preparation', ({ body, json }) => {
    expect(body.revision).toBe(3);
    return json(body.retry ? state() : { ...state('RETRYABLE', 'Đây là điều cần tìm, chưa phải dữ kiện đã biết.'), outline: steps.slice(0, 3).map(step => step.title), step: null, preparingMath: true });
  });
  app.responses.set('POST /student/tutor/lesson/resume', ({ json }) => json(state(completed.length === steps.length ? 'COMPLETE' : 'READY')));
  app.responses.set('POST /student/tutor/lesson/answer', ({ body, json }) => {
    expect(body.revision).toBe(completed.length);
    const index = completed.length;
    if (body.hint) {
      const feedback = hints()[hintLevel++];
      return json(state('HINT', feedback));
    }
    const accepted = [given, asked, 'Sai', '8/30', '60'][index];
    if (body.answer !== accepted) return json(state('TRY_AGAIN', index === 0
      ? 'Câu em chọn yêu cầu tìm tổng số cây. Đề chưa cho biết tổng.' : 'Em quy đồng các phân số về cùng mẫu số rồi kiểm tra phép trừ.'));
    completed.push({ ...steps[index], answer: index === 3 ? '4/15' : accepted,
      ...(index === 3 ? { calculationDetails: ['15/15 − 11/15 = 4/15'] } : {}) });
    hintLevel = 0;
    const checked = state(index === 4 ? 'COMPLETE' : 'CORRECT', index === 0
      ? `«${given}» là thông tin đề cho trực tiếp.` : index === 2 ? 'Đây là điều cần tìm, chưa phải dữ kiện đã biết.' : 'Em đã kiểm tra đúng bước này.');
    return json(index === 2 ? { ...checked, outline: checked.outline.slice(0, 3), status: 'PREPARING', step: null, preparingMath: true } : checked);
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: source })}`);
  const problemText = page.locator('#confirmed-problem-body').getByText('Vườn', { exact: true });
  await expect(problemText).toHaveCSS('font-family', /NunitoBold/);
  await expect(problemText).toHaveCSS('font-size', '16px');
  const confirmationHelp = page.getByText(/^Bố mẹ và con có thể cùng đọc đề/);
  await expect(confirmationHelp).toHaveCSS('font-family', /NunitoRegular/);
  await expect(confirmationHelp).toHaveCSS('font-size', '14px');
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await page.getByRole('button', { name: asked, exact: true }).click();
  await expect(page.getByTestId('incorrect-answer-feedback')).toContainText('Đề chưa cho biết tổng');
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await page.getByRole('button', { name: given, exact: true }).click();
  await expect(page.getByLabel(/là thông tin đề cho trực tiếp/)).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục bước tiếp theo', exact: true }).click();
  await page.getByRole('button', { name: asked, exact: true }).click();
  await page.getByRole('button', { name: 'Tiếp tục bước tiếp theo', exact: true }).click();
  await page.getByRole('button', { name: 'Sai', exact: true }).click();
  await expect(page.getByText('Đây là điều cần tìm, chưa phải dữ kiện đã biết.', { exact: true })).toBeVisible();
  await expect(page.getByTestId('lesson-summary-screen')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tóm tắt bài toán', exact: true })).toBeVisible();
  await expect(page.getByText('Có 16 cây cam', { exact: true })).toBeVisible();
  const recovery = page.getByRole('alertdialog', { name: 'Chưa chuẩn bị được bước giải' });
  await expect(recovery).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bắt đầu giải', exact: true })).toBeEnabled();
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/preparation').map(request => request.body.retry)).toEqual([false, true]);
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/answer')).toHaveLength(4);
  await expect(page.getByTestId('lesson-fixed-tools')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Tiến trình bài học' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở máy tính bỏ túi' })).toBeVisible();
  await page.getByRole('button', { name: 'Thu gọn đề bài' }).click();
  await expect(page.getByTestId('lesson-problem-content')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mở đề bài' }).click();
  await expect(page.getByTestId('lesson-problem-content')).toBeVisible();
  await page.getByRole('button', { name: 'Nghe giảng', exact: true }).click();
  await page.getByRole('button', { name: 'Đóng Nghe giảng', exact: true }).click();
  await page.getByRole('button', { name: 'Hỏi bài', exact: true }).click();
  await page.getByRole('button', { name: 'Đóng Hỏi bài', exact: true }).click();
  await page.getByRole('button', { name: 'Xem thêm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Lưu bài để học tiếp' })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng Em cần gì thêm?' }).click();
  await expect(page.getByRole('button', { name: 'Sai', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bước trước', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sai', exact: true })).toBeVisible();
  const submittedCount = app.requests.filter(request => request.path === '/student/tutor/lesson/answer').length;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sai', exact: true })).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/answer')).toHaveLength(submittedCount);
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  // Saving is debounced by the real progress store.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('mathvision_progress_'))
    .some(key => JSON.parse(localStorage.getItem(key)).summaryStage === 'summary'))).toBe(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tóm tắt bài toán', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('orchard-summary.png') });
  await page.getByRole('button', { name: 'Bắt đầu giải', exact: true }).click();
  const formula = page.getByLabel('1 − (1 phần 3 + 2 phần 5) = ?', { exact: true });
  await expect(formula).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true }).fill('1');
  await page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true }).fill('2');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true })).toHaveValue('1');
  await expect(page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true })).toHaveValue('2');
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/answer')).toHaveLength(submittedCount);
  await page.getByRole('button', { name: 'Bước trước', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tóm tắt bài toán', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bắt đầu giải', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true })).toHaveValue('1');
  await expect(page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true })).toHaveValue('2');
  await page.getByRole('button', { name: 'Gợi ý cách làm bước này', exact: true }).click();
  const hint = page.getByTestId('lesson-hint-panel');
  for (let level = 1; level <= 2; level++) {
    await expect(hint).toContainText(`CẤP ${level}/2`);
    await expect(hint).not.toContainText(/4\s*\/\s*15|\b60\b/);
    if (level === 1) {
      await expect(formula).toHaveCount(0);
      await page.getByRole('button', { name: 'Gợi ý sau', exact: true }).click();
    } else await expect(formula).toBeInViewport({ ratio: 0.95 });
  }
  await expect(page.getByRole('button', { name: 'Gợi ý sau', exact: true })).toHaveCount(0);
  await testInfo.attach('orchard-progressive-hint', { body: await page.screenshot({ path: testInfo.outputPath('orchard-progressive-hint.png') }), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Em muốn hiểu gợi ý rõ hơn', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cùng hiểu gợi ý', exact: true })).toBeVisible();
  const figures = page.getByTestId('given-fraction-visuals');
  const part = figures.getByRole('checkbox', { name: 'Phần 1 trong 3 phần bằng nhau của hình nguyên 1', exact: true });
  await expect(figures.getByText('Tô màu 1 phần', { exact: true })).toBeVisible();
  await expect(part).toBeInViewport();
  await expect(figures.getByRole('checkbox')).toHaveCount(3);
  await part.focus();
  await part.press('Space');
  await expect(part).toBeChecked();
  await page.screenshot({ path: testInfo.outputPath('orchard-fraction-explorer.png') });
  await figures.getByRole('button', { name: 'Kiểm tra phần em chọn' }).click();
  await expect(figures.getByText(/Đúng rồi, số phần em chọn/)).toBeVisible();
  await figures.getByRole('button', { name: 'Xem phân số 2 phần 5', exact: true }).click();
  await expect(figures.getByRole('checkbox')).toHaveCount(5);
  await expect(figures.getByRole('checkbox', { checked: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem hai phân số cùng mẫu', exact: true }).click();
  await expect(page.getByLabel('2 phần 5 bằng 6 phần 15', { exact: true })).toBeVisible();
  await expect(page.getByLabel(/4 phần 15/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Thu gọn hình phân số', exact: true }).click();
  await expect(figures).toHaveCount(0);
  await page.getByRole('button', { name: 'Nhìn phân số trong đề', exact: true }).click();
  await expect(figures.getByRole('checkbox')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(figures).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true })).toHaveValue('1');
  await expect(page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true })).toHaveValue('2');
  await page.getByRole('button', { name: 'Thu gọn gợi ý', exact: true }).click();
  const numerator = page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true });
  const denominator = page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true });
  const check = page.getByRole('button', { name: 'Kiểm tra bước này', exact: true });
  await numerator.fill('1');
  await expect(numerator).toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)');
  await expect(numerator).toHaveCSS('box-shadow', /inset/);
  await numerator.press('Tab');
  await expect(denominator).toBeFocused();
  await expect(denominator).toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)');
  await expect(denominator).toHaveCSS('box-shadow', /inset/);
  await denominator.fill('0');
  await expect(check).toBeDisabled();
  await denominator.fill('2');
  await check.click();
  await expect(page.getByTestId('incorrect-answer-feedback')).toContainText('cùng mẫu số');
  await numerator.fill('8');
  await denominator.fill('30');
  await check.click();
  await expect(page.getByTestId('checked-student-answer')).toContainText('30');
  await page.getByRole('button', { name: 'Tiếp tục bước tiếp theo', exact: true }).click();
  const finalFormula = page.getByLabel('16 ÷ 4 phần 15 = ?', { exact: true });
  await expect(finalFormula).toHaveCount(0);
  await page.getByRole('button', { name: 'Bước trước', exact: true }).click();
  await expect(page.getByText('Bước này đã được kiểm tra đúng', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Về bước đang học', exact: true }).click();
  await page.getByRole('button', { name: 'Gợi ý cách làm bước này', exact: true }).click();
  await expect(hint).toContainText('CẤP 1/2');
  await expect(finalFormula).toHaveCount(0);
  await page.getByRole('button', { name: 'Gợi ý sau', exact: true }).click();
  await expect(finalFormula).toBeInViewport();
  await expect(hint).not.toContainText(/\b60\b|sáu mươi/);
  await expect(page.getByText('16 ÷ (4 ÷ 15) = ?', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('orchard-division-fraction.png') });
  await page.reload();
  await expect(page.getByText('Đã khôi phục bước đang học của em.', { exact: true })).toBeVisible();
  await expect(hint).toContainText('CẤP 2/2');
  await expect(finalFormula).toBeVisible();
  await expect(hint).not.toContainText(/\b60\b|sáu mươi/);
  expect(app.requests.filter(item => item.path === '/student/tutor/lesson/answer' && item.body.hint)).toHaveLength(4);
  await page.getByRole('textbox', { name: 'Câu trả lời của em', exact: true }).fill('60');
  await check.click();
  await page.getByRole('button', { name: 'Xem bài giải', exact: true }).click();
  await expect(page.getByText('Đáp số: 60 cây.', { exact: true })).toBeVisible();
  const finalSubmissionCount = app.requests.filter(request => request.path === '/student/tutor/lesson/answer').length;
  await page.reload();
  await expect(page.getByText('Đáp số: 60 cây.', { exact: true })).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/answer')).toHaveLength(finalSubmissionCount);
});

test('centers a short hint, constrains long hints and preserves the other lesson sheets', async ({ page, app }, testInfo) => {
  test.setTimeout(90000);
  app.realStudent = true;
  lessonFixtures(app);
  const cases = [
    { name: 'fraction', problem: 'Tính 3/4 − 2/5', expression: '3/4 − 2/5', title: 'Tô màu 3 phần' },
    { name: 'multiply', problem: 'Tính 5 × 6', expression: '5*6', title: 'Xếp thành các hàng' },
    { name: 'divide', problem: 'Tính 12 ÷ 3', expression: '12 ÷ 3', title: 'Chia đều vào các nhóm' },
    { name: 'text-only', problem: 'Tính 10 ÷ 3', expression: '10 ÷ 3' },
  ];
  async function captureCenter(name, screenshot = false) {
    const safe = page.getByTestId('hint-sheet-safe-viewport');
    const panel = page.getByTestId('hint-sheet-panel');
    const viewport = await safe.boundingBox();
    const box = await panel.boundingBox();
    expect(viewport).toBeTruthy();
    expect(box).toBeTruthy();
    const top = box.y - viewport.y;
    const bottom = viewport.y + viewport.height - box.y - box.height;
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.x + box.width / 2 - viewport.x - viewport.width / 2)).toBeLessThanOrEqual(2);
    expect(Math.min(top, bottom)).toBeGreaterThanOrEqual(-1);
    const metrics = { name, safeTop: viewport.y, safeBottom: viewport.y + viewport.height, modalTop: box.y,
      modalBottom: box.y + box.height, topGap: top, bottomGap: bottom, delta: Math.abs(top - bottom) };
    await testInfo.attach(name + '-geometry', { body: JSON.stringify(metrics), contentType: 'application/json' });
    if (screenshot) {
      await page.evaluate(({ safeTop, safeBottom, modalTop, modalBottom, topGap, bottomGap }) => {
        const overlay = document.createElement('div');
        overlay.id = 'hint-measurement-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
        const guides = [
          [safeTop, 'safe top', '#157457'], [safeBottom - 1, 'safe bottom', '#157457'],
          [modalTop, 'modal top · ' + topGap.toFixed(1) + ' px', '#6534bc'],
          [modalBottom - 1, 'modal bottom · ' + bottomGap.toFixed(1) + ' px', '#6534bc'],
        ];
        guides.forEach(([y, name, color], index) => {
          const line = document.createElement('div');
          line.style.cssText = 'position:absolute;left:0;right:0;top:' + y + 'px;border-top:1px dashed ' + color;
          const label = document.createElement('span');
          label.style.cssText = 'position:absolute;right:' + (index < 2 ? '0' : '98px') + ';' +
            (index % 2 === 0 ? 'top:0' : 'bottom:0') + ';font:11px monospace;background:white;color:' + color;
          label.textContent = name;
          line.append(label);
          overlay.append(line);
        });
        document.body.append(overlay);
      }, metrics);
      await page.screenshot({ path: testInfo.outputPath(name + '.png') });
      await page.locator('#hint-measurement-overlay').evaluate(node => node.remove());
    }
    return box;
  }
  await page.setViewportSize({ width: 390, height: 884 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  for (const entry of cases) {
    let hintLevel = 0;
    const step = { ...firstStep, answerFormat: 'INTEGER', title: 'Tính kết quả', expression: '' };
    const lesson = { sessionId: 'lesson-center-' + entry.name + '-00001', revision: 0, topic: 'Tính toán',
      goal: 'Tính từng bước.', outline: [step.title], stepIndex: 0, completed: [], step,
      status: 'READY', hintCount: 2, hintLevel: 0, revealedHints: [], feedback: '' };
    app.responses.set('POST /student/tutor/lesson', ({ json }) => json(lesson));
    app.responses.set('POST /student/tutor/lesson/answer', ({ json }) => {
      const hints = ['Em tìm cách làm trước.', 'Dựa vào dữ kiện để tự tính.'];
      return json({ ...lesson, hintLevel: ++hintLevel, status: 'HINT',
        step: hintLevel === 2 ? { ...step, expression: entry.expression } : step,
        revealedHints: hints.slice(0, hintLevel), feedback: hints[hintLevel - 1] });
    });
    await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText: entry.problem }));
    await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
    await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
    await page.getByRole('button', { name: 'Gợi ý cách làm bước này', exact: true }).click();
    await page.getByRole('button', { name: 'Gợi ý sau', exact: true }).click();
    await page.getByRole('button', { name: 'Em muốn hiểu gợi ý rõ hơn', exact: true }).click();
    const panel = page.getByTestId('hint-sheet-panel');
    await expect(panel.getByText('Dựa vào dữ kiện để tự tính.', { exact: true })).toBeVisible();
    await expect(panel.locator('img[src*="robot-mascot"]')).toHaveCount(0);
    if (entry.title) await expect(page.getByText(entry.title, { exact: true })).toBeVisible();
    const expanded = await captureCenter(entry.name + '-390', true);
    if (entry.title) {
      await page.getByRole('button', { name: /Thu gọn hình/ }).click();
      const collapsed = await captureCenter(entry.name + '-collapsed', true);
      expect(collapsed.height).toBeLessThan(expanded.height);
      await page.getByRole('button', { name: /Nhìn phân số trong đề|Xem hình minh họa/ }).click();
    } else {
      expect(expanded.height).toBeLessThan(500);
      const cta = await page.getByRole('button', { name: 'Em đã hiểu, để em thử' }).boundingBox();
      expect(expanded.y + expanded.height - cta.y - cta.height).toBeLessThan(28);
    }
    if (entry.name === 'multiply') {
      const add = page.getByRole('button', { name: 'Thêm một hàng' });
      for (let i = 0; i < 5; i++) await add.click();
      await expect(add).toBeDisabled();
      await page.getByRole('button', { name: 'Kiểm tra cách xếp' }).click();
      await expect(page.getByText(/Đúng số hàng rồi/)).toBeVisible();
      await captureCenter('multiply-completed', true);
    }
    if (entry.name === 'divide') {
      await expect(page.getByText('Còn 12 chấm chưa chia')).toBeVisible();
      await page.getByRole('button', { name: 'Nhóm 1, có 0 chấm' }).click();
      await expect(page.getByText('Còn 11 chấm chưa chia')).toBeVisible();
      await page.getByRole('button', { name: 'Bỏ lượt cuối' }).click();
      await expect(page.getByText('Còn 12 chấm chưa chia')).toBeVisible();
    }
    if (entry.name === 'fraction') {
      for (const width of [320, 360, 412]) {
        await page.setViewportSize({ width, height: 540 });
        await captureCenter('fraction-' + width, true);
      }
      await page.setViewportSize({ width: 320, height: 380 });
      await captureCenter('fraction-reduced-viewport', true);
      await expect(page.getByRole('button', { name: 'Đóng Cùng hiểu gợi ý' })).toBeInViewport();
      await page.setViewportSize({ width: 390, height: 884 });
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('hint-sheet-panel')).toHaveCount(0);
  }
  for (const [button, title] of [['Nghe giảng', 'Nghe giảng'], ['Hỏi bài', 'Hỏi bài'], ['Xem thêm', 'Em cần gì thêm?']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(page.getByTestId('hint-sheet-panel')).toHaveCount(0);
    await page.getByRole('button', { name: 'Đóng ' + title, exact: true }).click();
  }
});

function lessonFixtures(app) {
  let hints = 0;
  const lesson = { sessionId: 'lesson-fixture-polish-000001', revision: 0, topic: 'Phân số', goal: 'Cộng hai phân số khác mẫu.',
    outline: [firstStep.title], stepIndex: 0, completed: [], step: { ...firstStep, expression: '' }, status: 'READY', feedback: '',
    hintCount: 2, hintLevel: 0, revealedHints: [] };
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  app.responses.set('POST /student/tutor/lesson/media/prepare', ({ json }) => json({ phase: 'ready' }));
  app.responses.set('POST /student/tutor/lesson/narration/prepare', ({ reject }) => reject(422));
  app.responses.set('POST /student/tutor/lesson/narration/status', ({ reject }) => reject(422));
  app.responses.set('POST /student/tutor/lesson/narration', ({ reject }) => reject(422));
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json(lesson));
  app.responses.set('POST /student/tutor/lesson/answer', ({ body, json }) => {
    if (body.hint) {
      const available = ['Quy đồng hai phân số về cùng mẫu số.', 'Đưa hai phân số về mẫu số 15, rồi cộng hai tử số.'];
      return json({ ...lesson, status: 'HINT', feedback: available[hints++], hintLevel: hints,
        revealedHints: available.slice(0, hints), step: hints === 2 ? firstStep : lesson.step });
    }
    expect(body.answer).toBe('11/15');
    return json({ ...lesson, revision: 1, status: 'COMPLETE', stepIndex: 1, step: null, hintCount: 0,
      completed: [{ ...firstStep, answer: '11/15', calculationDetails: ['5/15 + 6/15 = 11/15'] }],
      feedback: 'Đúng bước này rồi! Mình cùng tiếp tục nhé.', conclusion: 'Đáp số: 11/15 số cây.' });
  });
  app.responses.set('POST /student/quizzes/from-learning', ({ json }) => json({ offered: false, quiz: null }));
}

test('Sổ học tập keeps an unfinished lesson, its completed solution and manual bookmarks separate', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  app.responses.set('POST /student/tutor/lesson/resume', app.responses.get('POST /student/tutor/lesson'));
  const savedUrl = sites.portal.origin + '/study/saved';
  const learnedUrl = savedUrl + '?tab=work';
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText: problem }));
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    Object.keys(localStorage).some(key => key.startsWith('mathvision_progress_')))).toBe(true);

  await page.goto(learnedUrl);
  await expect(page.getByRole('button', { name: 'Bài đã học', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Xem lại bài đã học và bài làm đã lưu trên thiết bị này.', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Học tiếp bài đang dở', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Học tiếp: Trong vườn có/ }).click();
  await expect(page.getByText('Đã khôi phục bước đang học của em.', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true }).fill('11');
  await page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true }).fill('15');
  await page.getByRole('button', { name: 'Kiểm tra bước này', exact: true }).click();
  await page.getByRole('button', { name: 'Xem bài giải', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bài giải', exact: true })).toBeVisible();

  await page.goto(learnedUrl);
  await expect(page.getByText('Học tiếp bài đang dở', { exact: true })).toHaveCount(0);
  const learned = page.getByTestId('notebook-tile');
  await expect(learned).toHaveCount(1);
  await expect(learned.getByText(/Đã hoàn thành/)).toBeVisible();
  await learned.getByRole('button', { name: /^Xem lại: Trong vườn có/ }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByText('Các bước đã học', { exact: true })).toBeVisible();
  await expect(detail.getByLabel(/Đáp số: 11 phần 15 số cây/)).toBeVisible();
  await detail.getByRole('button', { name: 'Đóng Bài học của em', exact: true }).click();
  await page.getByRole('button', { name: 'Ghi chú', exact: true }).click();
  await expect(learned).toHaveCount(0);
  await expect(page.getByText('Chưa có ghi chú', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Xem bài đã học', exact: true }).click();
  await learned.getByRole('button', { name: /^Xem lại: Trong vườn có/ }).click();
  await detail.getByRole('button', { name: 'Viết ghi chú', exact: true }).click();
  await detail.getByRole('textbox', { name: 'Nội dung ghi chú' }).fill('Em nhớ quy đồng mẫu số trước.');
  await detail.getByRole('button', { name: 'Lưu ghi chú', exact: true }).click();
  await expect(detail).toHaveCount(0);
  await page.getByRole('button', { name: 'Bài đã lưu', exact: true }).click();
  await expect(learned).toHaveCount(0);
  await expect(page.getByText('Em nhớ quy đồng mẫu số trước.', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ghi chú', exact: true }).click();
  await expect(learned.getByText('Em nhớ quy đồng mẫu số trước.', { exact: true })).toBeVisible();
  await learned.getByRole('button', { name: 'Tùy chọn bài 1' }).click();
  await detail.getByRole('button', { name: 'Sửa ghi chú', exact: true }).click();
  await detail.getByRole('textbox', { name: 'Nội dung ghi chú' }).fill('Quy đồng rồi cộng các tử số.');
  await detail.getByRole('button', { name: 'Lưu ghi chú', exact: true }).click();
  await expect(learned.getByText('Quy đồng rồi cộng các tử số.', { exact: true })).toBeVisible();
  await learned.getByRole('button', { name: 'Tùy chọn bài 1' }).click();
  await detail.getByRole('button', { name: 'Xóa ghi chú', exact: true }).click();
  await detail.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await expect(learned).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem bài đã học', exact: true }).click();
  await expect(learned).toHaveCount(1);
  await learned.getByRole('button', { name: 'Tùy chọn bài 1' }).click();
  await detail.getByRole('button', { name: 'Xóa khỏi bài đã học', exact: true }).click();
  await detail.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await expect(learned).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Chưa có bài đã học', { exact: true })).toBeVisible();
  await expect(page.getByText('Học tiếp bài đang dở', { exact: true })).toHaveCount(0);
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson')).toHaveLength(1);
});

test('refreshing a guided lesson preserves both answer input drafts', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const startLesson = app.responses.get('POST /student/tutor/lesson');
  app.responses.set('POST /student/tutor/lesson/resume', startLesson);
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const params = new URLSearchParams({ problemText: problem });
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${params}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
  const number = page.getByRole('textbox', { name: 'Câu trả lời của em', exact: true });
  const numerator = page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true });
  const denominator = page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true });
  await page.getByRole('button', { name: 'Nhập số thường', exact: true }).click();
  await number.fill('2');
  await page.getByRole('button', { name: 'Nhập kết quả phân số', exact: true }).click();
  await numerator.fill('11');
  await denominator.fill('15');

  await page.reload();
  await expect(page.getByText('Đã khôi phục bước đang học của em.', { exact: true })).toBeVisible();
  await expect(numerator).toHaveValue('11');
  await expect(denominator).toHaveValue('15');
  await page.getByRole('button', { name: 'Nhập số thường', exact: true }).click();
  await expect(number).toHaveValue('2');
  await page.getByRole('button', { name: 'Nhập kết quả phân số', exact: true }).click();
  await expect(numerator).toHaveValue('11');
  await expect(denominator).toHaveValue('15');
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson')).toHaveLength(1);
});

test('device speech recovery returns to the last selected online voice', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  await page.addInitScript(() => {
    if (window.speechSynthesis) Object.defineProperty(window.speechSynthesis, 'getVoices', { value: () => [] });
    localStorage.setItem('mathvision.lesson-voice', JSON.stringify({
      voiceId: 'device', onlineVoiceId: 'vi-VN-HoaiMyNeural',
    }));
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  await page.getByRole('button', { name: 'Nghe giảng', exact: true }).click();
  await page.getByRole('button', { name: 'Quay lại giọng đã chọn', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Giọng nữ', exact: true })).toBeChecked();
});

test('initial lesson reconnects with the same operation and waits for an empty preparation receipt', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const source = 'Tính 17 + 23.';
  const ready = { sessionId: 'initial-preparation-fixture', revision: 0, topic: 'Tính toán', goal: 'Tự tính.',
    understandingSteps: 0, outline: [firstStep.title], stepIndex: 0, completed: [],
    step: { ...firstStep, question: 'Tổng bằng bao nhiêu?', expression: '' }, status: 'READY', feedback: '',
    preparingMath: false, hintCount: 2, hintLevel: 0, revealedHints: [] };
  const operationIds = [];
  app.responses.set('POST /student/tutor/lesson', ({ body, json, reject }) => {
    expect(body.operationId).toMatch(/^[a-f0-9-]{36}$/);
    operationIds.push(body.operationId);
    return operationIds.length === 1 ? reject(503) : json({
      ...ready, status: 'PREPARING', step: null, outline: [], preparingMath: true,
    });
  });
  app.responses.set('POST /student/tutor/lesson/preparation', ({ body, json }) => {
    expect(body).toEqual({ sessionId: ready.sessionId, revision: 0, retry: false });
    return json(ready);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: source })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await expect(page.getByText('Tổng bằng bao nhiêu?', { exact: true })).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(operationIds).toHaveLength(2);
  expect(new Set(operationIds).size).toBe(1);
});

for (const failures of [0, 1, 2]) test(`reloading during initial preparation resumes the existing lesson after ${failures} connection failures`, async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const source = 'Tính 17 + 23.';
  const ready = { sessionId: 'reload-initial-preparation', revision: 0, topic: 'Tính toán', goal: 'Tự tính.',
    understandingSteps: 0, outline: [firstStep.title], stepIndex: 0, completed: [],
    step: { ...firstStep, question: 'Tổng bằng bao nhiêu?', expression: '' }, status: 'READY', feedback: '',
    preparingMath: false, hintCount: 2, hintLevel: 0, revealedHints: [] };
  const pending = { ...ready, status: 'PREPARING', step: null, outline: [], preparingMath: true };
  let starts = 0;
  let resumes = 0;
  app.responses.set('POST /student/tutor/lesson', ({ json }) => {
    starts++;
    return json(pending);
  });
  app.responses.set('POST /student/tutor/lesson/preparation', ({ json }) => json(pending));
  app.responses.set('POST /student/tutor/lesson/resume', ({ body, json, reject }) => {
    expect(body).toEqual({ sessionId: ready.sessionId, problemText: source });
    resumes++;
    return resumes <= failures ? reject(503) : json(ready);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: source })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await expect(page.getByTestId('lesson-preparation-screen')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chuẩn bị các bước học' })).toBeVisible();
  await page.reload();
  if (failures === 2) {
    await expect(page.getByText('Chưa kết nối được với bài đang học. Em bấm Bắt đầu từng bước để tiếp tục.')).toBeVisible();
    await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  }
  await expect(page.getByText('Tổng bằng bao nhiêu?', { exact: true })).toBeVisible();
  expect(starts).toBe(1);
  expect(resumes).toBe(failures + 1);
});

test('persistent initial transport failure offers recovery only after 60 seconds', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const ids = [];
  let recovered = false;
  app.responses.set('POST /student/tutor/lesson', ({ body, json, reject }) => {
    ids.push(body.operationId);
    if (!recovered) return reject(503);
    return json({ sessionId: 'recovered-initial-operation', revision: 0, topic: 'Tính toán', goal: 'Tự tính.',
      understandingSteps: 0, outline: [firstStep.title], stepIndex: 0, completed: [],
      step: { ...firstStep, question: 'Tổng bằng bao nhiêu?', expression: '' }, status: 'READY', feedback: '',
      preparingMath: false, hintCount: 2, hintLevel: 0, revealedHints: [] });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: 'Tính 17 + 23.' })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.clock.install();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await expect.poll(() => ids.length).toBe(1);
  await expect(page.getByText('Thời gian chờ tối đa 60s')).toBeVisible();
  await page.clock.fastForward(46000);
  await expect(page.getByText('Chờ lâu hơn dự kiến')).toHaveCount(0);
  await page.clock.fastForward(13000);
  const dialog = page.getByRole('alertdialog', { name: 'Chưa mở được bài học' });
  await expect(dialog).toHaveCount(0);
  await page.clock.fastForward(1500);
  const retry = dialog.getByRole('button', { name: 'Bắt đầu lại bài học' });
  await expect(retry).toBeVisible();
  recovered = true;
  await retry.click();
  await expect(page.getByText('Tổng bằng bao nhiêu?', { exact: true })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(ids.length).toBeGreaterThan(1);
  expect(new Set(ids).size).toBe(1);
});

test('lesson preparation recovers two temporary service failures without a manual retry', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const readingTitles = ['Dữ kiện', 'Câu hỏi', 'Đối chiếu'];
  const completed = readingTitles.map(title => ({ kind: 'UNDERSTAND', title, expression: '', unit: '', answer: 'Đã kiểm tra', explanation: 'Em đọc đề.' }));
  const ready = { sessionId: 'lesson-poll-recovery-000001', revision: 3, topic: 'Phân số', goal: 'Tự tính.', understandingSteps: 3,
    outline: [...readingTitles, firstStep.title], stepIndex: 3, completed, step: { ...firstStep, expression: '' }, status: 'READY', feedback: '',
    hintCount: 2, hintLevel: 0, revealedHints: [], preparingMath: false };
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json({ ...ready, outline: readingTitles, status: 'PREPARING', preparingMath: true, step: null }));
  let checks = 0;
  const readyGate = Promise.withResolvers();
  app.responses.set('POST /student/tutor/lesson/preparation', async ({ body, json, reject }) => {
    expect(body.retry).toBe(false);
    if (++checks <= 2) return reject(503);
    await readyGate.promise;
    return json(ready);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  try {
    await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
    const progress = page.getByRole('progressbar', { name: 'Đang chuẩn bị các bước giải' });
    await expect(progress).toHaveAttribute('data-sakuga-progress', 'running');
    await expect(progress).toHaveAttribute('aria-valuenow', /^\d{1,2}$/);
    const bar = progress.locator('sakuga-progress').locator('[part="bar"]');
    await expect(bar).toBeVisible();
    await expect(bar.locator('i')).toHaveCSS('background-color', 'rgb(255, 95, 168)');
  } finally {
    readyGate.resolve();
  }
  await beginSolving(page);
  await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
  expect(checks).toBe(3);
  await expect(page.getByRole('button', { name: 'Thử chuẩn bị lại', exact: true })).toHaveCount(0);
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson')).toHaveLength(1);
});

test('retryable preparation waits for the server cooldown and restarts the same lesson automatically', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const titles = ['Dữ kiện', 'Câu hỏi', 'Đối chiếu'];
  const ready = { sessionId: 'lesson-auto-retry-fixture-0001', revision: 3, topic: 'Phân số', goal: 'Tự tính.', understandingSteps: 3,
    outline: [...titles, firstStep.title], stepIndex: 3, completed: titles.map(title => ({ kind: 'UNDERSTAND', title, expression: '', unit: '', answer: 'Đã kiểm tra', explanation: 'Em đọc đề.' })),
    step: { ...firstStep, expression: '' }, status: 'READY', feedback: '', preparingMath: false, hintCount: 2, hintLevel: 0, revealedHints: [] };
  const waiting = { ...ready, outline: titles, status: 'PREPARING', preparingMath: true, step: null };
  let cooldownStarted = 0;
  const calls = [];
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json(waiting));
  app.responses.set('POST /student/tutor/lesson/preparation', ({ body, json }) => {
    expect(body).toEqual({ sessionId: ready.sessionId, revision: 3, retry: body.retry });
    calls.push(body.retry);
    if (calls.length === 1) {
      cooldownStarted = Date.now();
      return json({ ...waiting, status: 'RETRYABLE', retryAfterSeconds: 2 });
    }
    if (body.retry) {
      expect(Date.now() - cooldownStarted).toBeGreaterThanOrEqual(1950);
      return json(waiting);
    }
    return json(ready);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await expect.poll(() => calls.length).toBe(1);
  await expect(page.getByRole('alertdialog', { name: 'Chưa chuẩn bị được bước giải' })).toHaveCount(0);
  await beginSolving(page);
  await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
  expect(calls).toEqual([false, true, false]);
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson')).toHaveLength(1);
});

test('unavailable preparation explains the cooldown immediately and unlocks manual retry at 60 seconds', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const titles = ['Dữ kiện', 'Câu hỏi', 'Đối chiếu'];
  const ready = { sessionId: 'lesson-cooldown-fixture-0001', revision: 3, topic: 'Phân số', goal: 'Tự tính.', understandingSteps: 3,
    outline: [...titles, firstStep.title], stepIndex: 3, completed: titles.map(title => ({ kind: 'UNDERSTAND', title, expression: '', unit: '', answer: 'Đã kiểm tra', explanation: 'Em đọc đề.' })),
    step: { ...firstStep, expression: '' }, status: 'READY', feedback: '', preparingMath: false, retryAfterSeconds: 0, hintCount: 2, hintLevel: 0, revealedHints: [] };
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json({ ...ready, outline: titles, status: 'UNAVAILABLE', preparingMath: true, retryAfterSeconds: 60, step: null }));
  app.responses.set('POST /student/tutor/lesson/preparation', ({ body, json }) => {
    expect(body).toEqual({ sessionId: ready.sessionId, revision: 3, retry: true });
    return json(ready);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.clock.install();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Chưa chuẩn bị được bước giải' });
  const retry = dialog.getByRole('button', { name: 'Thử chuẩn bị lại', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Đề và phần em đã làm vẫn được giữ');
  await expect(page.getByLabel('Đang chuẩn bị các bước giải')).toHaveCount(0);
  await expect(retry).toBeDisabled();
  await page.clock.fastForward(58000);
  await expect(retry).toBeDisabled();
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/preparation')).toHaveLength(0);
  await page.clock.fastForward(2500);
  await expect(retry).toBeEnabled();
  await retry.click();
  await beginSolving(page);
  await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/preparation')).toHaveLength(1);
});

for (const queued of [false, true]) test(`manual preparation retry ${queued ? 'keeps polling a queued session' : 'respects a long server cooldown'}`, async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const titles = ['Dữ kiện', 'Câu hỏi', 'Đối chiếu'];
  const ready = { sessionId: 'lesson-manual-cooldown-0001', revision: 3, topic: 'Phân số', goal: 'Tự tính.', understandingSteps: 3,
    outline: [...titles, firstStep.title], stepIndex: 3, completed: titles.map(title => ({ kind: 'UNDERSTAND', title, expression: '', unit: '', answer: 'Đã kiểm tra', explanation: 'Em đọc đề.' })),
    step: { ...firstStep, expression: '' }, status: 'READY', feedback: '', preparingMath: false, retryAfterSeconds: 0, hintCount: 2, hintLevel: 0, revealedHints: [] };
  const preparing = { ...ready, outline: titles, status: 'PREPARING', preparingMath: true, retryAfterSeconds: 0, step: null };
  const deferred = { ...preparing, status: queued ? 'RETRYABLE' : 'UNAVAILABLE', retryAfterSeconds: queued ? 2 : 55 };
  let phase = 'initial';
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json(preparing));
  app.responses.set('POST /student/tutor/lesson/preparation', ({ body, json }) => {
    if (phase === 'initial') return json(preparing);
    if (phase === 'cooldown-response') {
      expect(body.retry).toBe(true);
      phase = 'cooldown-elapsed';
      return json(deferred);
    }
    expect(body.retry).toBe(true);
    return json(ready);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.clock.install();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await expect(page.getByLabel('Đang chuẩn bị các bước giải')).toBeVisible();
  await page.clock.fastForward(60500);
  const dialog = page.getByRole('alertdialog', { name: 'Chưa chuẩn bị được bước giải' });
  await expect(dialog).toBeVisible();
  phase = 'cooldown-response';
  await dialog.getByRole('button', { name: 'Thử chuẩn bị lại', exact: true }).click();
  await expect.poll(() => phase).toBe('cooldown-elapsed');
  if (queued) {
    await expect(dialog).toHaveCount(0);
    await page.clock.fastForward(2100);
    await beginSolving(page);
    await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
    return;
  }
  const retry = dialog.getByRole('button', { name: 'Thử chuẩn bị lại', exact: true });
  await expect(retry).toBeDisabled();
  await expect(dialog.getByText(/thử lại sau 55 giây/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Xem lại đề' })).toBeEnabled();
  await page.clock.fastForward(56000);
  await expect(retry).toBeEnabled();
  await retry.click();
  await beginSolving(page);
  await expect(page.getByText(firstStep.question, { exact: true })).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

function narrationFixtureWav() {
  // Deterministic one-second PCM fixture verifies download/player UI, not a live voice provider.
  const wav = Buffer.alloc(44 + 32000);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(32000, 40);
  return wav;
}

test('voice preparation recovers repeated brief outages while preserving the selected male voice', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  lessonFixtures(app);
  await page.addInitScript(() => localStorage.setItem('mathvision.lesson-voice', JSON.stringify({ voiceId: 'device' })));
  const ready = { phase: 'ready', mode: 'online', percent: 100, elapsedMs: 1, completedChunks: 1, totalChunks: 1 };
  let prepares = 0;
  app.responses.set('POST /student/tutor/lesson/narration/prepare', ({ body, json, reject }) =>
    body.voice === 'vi-VN-NamMinhNeural' && ++prepares <= 4 ? reject(503) : json(ready));
  app.responses.set('POST /student/tutor/lesson/narration/status', ({ json }) => json(ready));
  const wav = narrationFixtureWav();
  app.responses.set('POST /student/tutor/lesson/narration', ({ route }) => route.fulfill({ body: wav, contentType: 'audio/wav' }));
  await page.setViewportSize({ width: 360, height: 800 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  await page.getByRole('button', { name: 'Nghe giảng', exact: true }).click();
  await page.getByRole('radio', { name: 'Giọng nam', exact: true }).click();
  await expect(page.getByTestId('narration-player')).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('radio', { name: 'Giọng nam', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Tải lại lời giảng', exact: true })).toHaveCount(0);
  expect(prepares).toBeGreaterThanOrEqual(5);
  await page.screenshot({ path: testInfo.outputPath('voice-device-first-recovered.png') });
});

test('prepared example answers questions, gives hints, restarts, and plays both narration voices', async ({ page, app }, info) => {
  app.realStudent = true;
  const path = '/student/tutor/lesson/example/narration';
  const askPath = '/student/tutor/lesson/example/ask';
  const question = 'Vì sao đưa 48 ra ngoài ngoặc?';
  const answer = 'Số 48 có mặt trong cả hai tích nên em có thể đặt nó ra ngoài ngoặc.';
  const wav = narrationFixtureWav();
  app.responses.set(`POST ${path}`, ({ route }) => route.fulfill({ body: wav, contentType: 'audio/wav' }));
  let attempts = 0;
  app.responses.set(`POST ${askPath}`, ({ body, json, reject }) => {
    expect(body).toEqual({ lessonId: 'grade-5-review-natural', level: 'easy', part: 'step-1', question });
    if (++attempts === 1) return reject(503);
    return json({ answer, spokenExplanation: answer, followUp: 'Trong ngoặc còn những số nào?', guarded: false });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?exampleId=grade-5-review-natural&exampleLevel=easy`);
  const dock = page.getByTestId('lesson-fixed-tools');
  const tools = dock.getByRole('button');
  await expect(tools).toHaveCount(3);
  for (const [index, label] of ['Nghe giảng', 'Hỏi bài', 'Xem thêm'].entries()) {
    await expect(tools.nth(index)).toHaveAccessibleName(label);
  }
  const ask = dock.getByRole('button', { name: 'Hỏi bài', exact: true });
  await ask.click();
  await expect(page.getByRole('button', { name: 'Ghi âm câu hỏi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi câu hỏi', exact: true })).toBeDisabled();
  await page.screenshot({ path: info.outputPath('vi-du-hop-thoai-hoi-bai.png') });
  const field = page.getByRole('textbox', { name: 'Câu hỏi của em' });
  await field.fill(question);
  await page.getByRole('button', { name: 'Đóng Hỏi bài' }).click();
  await ask.click();
  await expect(field).toHaveValue(question);
  await page.getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click();
  await expect(page.getByText('Chưa có câu trả lời', { exact: true })).toBeVisible();
  await expect(field).toHaveValue(question);
  await page.getByRole('button', { name: 'Gửi lại câu hỏi' }).click();
  await expect(page.getByText(answer, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Em đã hiểu' }).click();
  await expect(page.getByRole('button', { name: '48', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Gợi ý cách làm bước này' }).click();
  await expect(page.getByText(/Đặt 48 ra ngoài ngoặc và gộp 13 với 7/)).toBeVisible();
  await page.getByRole('button', { name: 'Đóng Gợi ý cách làm', exact: true }).click();

  const restart = async () => {
    await page.getByRole('button', { name: 'Xem thêm', exact: true }).click();
    await page.getByRole('button', { name: 'Học lại ví dụ', exact: true }).click();
    await expect(page.getByText('Đã bắt đầu lại ví dụ.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '48', exact: true })).toBeEnabled();
    await expect(page.getByRole('heading', { name: 'Em cần gì thêm?' })).toHaveCount(0);
  };
  await restart();
  await page.getByRole('button', { name: '48', exact: true }).click();
  await page.getByRole('button', { name: 'Bước tiếp theo', exact: true }).click();
  await expect(page.getByTestId('prepared-example-step')).toContainText('Tính nhẩm 48 × (13 + 7).');
  await ask.click();
  await expect(field).toHaveValue('');
  await page.getByRole('button', { name: 'Đóng Hỏi bài' }).click();
  await restart();

  await page.getByRole('button', { name: 'Nghe giảng', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Giọng thiết bị', exact: true })).toBeVisible();
  for (const [label, voice] of [['Giọng nam', 'vi-VN-NamMinhNeural'], ['Giọng nữ', 'vi-VN-HoaiMyNeural']]) {
    const radio = page.getByRole('radio', { name: label, exact: true });
    await radio.click();
    await expect(radio).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => app.requests.some(request => request.path === path && request.role === 'STUDENT'
      && request.body.lessonId === 'grade-5-review-natural' && request.body.level === 'easy'
      && request.body.part === 'step-1' && request.body.voice === voice)).toBe(true);
    await expect(page.getByTestId('narration-player')).toBeVisible();
  }
});

async function stableDock(page, dock, area) {
  await expect(dock).toBeVisible();
  const before = await dock.boundingBox();
  const viewport = page.viewportSize();
  expect(before.y).toBeGreaterThan(0);
  expect(before.y + before.height).toBeLessThanOrEqual(viewport.height + 1);
  await area.evaluate(node => { node.scrollTop = node.scrollHeight; });
  const after = await dock.boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
}

test('parent guidance stays on the current step and preserves the child’s draft', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(`${sites.portal.origin}/study/`);
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await expect(page.getByText(/Bố mẹ và con có thể cùng đọc đề/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu từng bước' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước' }).click();
  await beginSolving(page);

  const numerator = page.getByRole('textbox', { name: 'Tử số câu trả lời' });
  await numerator.fill('11');
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByRole('button', { name: 'Xem thêm', exact: true }).click();
    await page.getByRole('button', { name: 'Gợi ý cho bố mẹ', exact: true }).click();
    await expect(page.getByRole('heading', { name: `Bước 1/1 · ${firstStep.title}` })).toBeVisible();
    await expect(page.getByText(/Cho con giải thích cách nghĩ và thử lại/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bài giải', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Đóng Gợi ý cho bố mẹ', exact: true }).click();
    await expect(numerator).toHaveValue('11');
  }
  expect(app.requests.filter(item => item.path === '/student/tutor/lesson/answer')).toHaveLength(0);
});

test('the prepared example keeps the problem open on desktop and collapsible on mobile', async ({ page, app, isMobile }, info) => {
  test.skip(isMobile, 'Checks both widths in one session using browser resize.');
  app.realStudent = true;
  await page.setViewportSize({ width: 1440, height: 880 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?exampleId=grade-5-review-natural&exampleLevel=easy`);
  const reference = page.getByTestId('lesson-problem-reference');
  const content = reference.getByTestId('lesson-problem-content');
  const collapse = reference.getByRole('button', { name: 'Thu gọn đề bài', exact: true });
  const expand = reference.getByRole('button', { name: 'Mở đề bài', exact: true });
  await expect(reference.getByRole('heading', { name: 'Đề bài', exact: true })).toBeVisible();
  await expect(content).toContainText(/48.*13/);
  await expect(collapse.or(expand)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '48', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('de-bai-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await collapse.click();
  await expect(content).toHaveCount(0);
  await expand.click();
  await expect(content).toBeVisible();
  await collapse.click();
  await page.setViewportSize({ width: 1440, height: 880 });
  await expect(content).toBeVisible();
  await expect(collapse.or(expand)).toHaveCount(0);
});

for (const width of [360, 390, 430, 768, 1024, 1280, 1440]) {
  test(`guided lesson keeps current tools fixed and pages hints at ${width}px`, async ({ page, app }, testInfo) => {
    app.realStudent = true;
    lessonFixtures(app);
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
    await expect(page.getByRole('button', { name: 'Lưu bài để học tiếp', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Chụp bài khác', exact: true })).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
    await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
    await beginSolving(page);
    await expect(page.getByTestId('lesson-problem-content')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thu gọn đề bài', exact: true })).toHaveCount(width < 768 ? 1 : 0);
    const dock = page.getByTestId('lesson-fixed-tools');
    const area = page.getByTestId('lesson-working-area');
    await stableDock(page, dock, area);
    for (const name of ['Nghe giảng', 'Hỏi bài', 'Xem thêm']) await expect(dock.getByRole('button', { name, exact: true })).toBeVisible();

    const numerator = page.getByRole('textbox', { name: 'Tử số câu trả lời', exact: true });
    const denominator = page.getByRole('textbox', { name: 'Mẫu số câu trả lời', exact: true });
    await expect(page.getByTestId('lesson-calculation')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nhập số thường', exact: true }).click();
    await page.getByRole('textbox', { name: 'Câu trả lời của em', exact: true }).fill('2');
    await page.getByRole('button', { name: 'Nhập kết quả phân số', exact: true }).click();
    await expect(numerator).toHaveValue('2');
    await expect(denominator).toHaveValue('1');
    await numerator.fill('11');
    await denominator.fill('0');
    await expect(page.getByRole('button', { name: 'Kiểm tra bước này', exact: true })).toBeDisabled();
    await denominator.fill('15');
    await page.getByRole('button', { name: 'Nhập số thường', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Câu trả lời của em', exact: true })).toHaveValue('2');
    await expect(page.getByText(/Mỗi kiểu nhập giữ bản nháp riêng/)).toBeVisible();
    await page.getByRole('button', { name: 'Nhập kết quả phân số', exact: true }).click();
    await expect(numerator).toHaveValue('11');
    await expect(denominator).toHaveValue('15');
    await page.getByRole('button', { name: 'Gợi ý cách làm bước này', exact: true }).click();
    const hint = page.getByTestId('lesson-hint-panel');
    await expect(hint).toContainText('Quy đồng hai phân số về cùng mẫu số.');
    await page.getByRole('button', { name: 'Gợi ý sau', exact: true }).click();
    await expect(hint).toContainText('Đưa hai phân số về mẫu số 15');
    await page.getByRole('button', { name: 'Gợi ý trước', exact: true }).click();
    await expect(hint).toContainText('Quy đồng hai phân số về cùng mẫu số.');
    await expect(numerator).toHaveValue('11');
    await expect(denominator).toHaveValue('15');
    expect(app.requests.filter(item => item.path === '/student/tutor/lesson/answer' && item.body.hint)).toHaveLength(2);
    await page.getByRole('button', { name: 'Thu gọn gợi ý', exact: true }).click();
    await expect(hint).toHaveCount(0);
    await expect(page.getByTestId('lesson-calculation')).toHaveCount(0);
    await page.getByRole('button', { name: 'Gợi ý cách làm bước này', exact: true }).click();
    await expect(hint).toContainText('Quy đồng hai phân số về cùng mẫu số.');
    await page.getByRole('button', { name: 'Gợi ý sau', exact: true }).click();
    await expect(hint).toContainText('Đưa hai phân số về mẫu số 15');
    await expect(page.getByLabel('1 phần 3 + 2 phần 5 = ?', { exact: true })).toBeVisible();
    expect(app.requests.filter(item => item.path === '/student/tutor/lesson/answer' && item.body.hint)).toHaveLength(2);
    await expect(numerator).toHaveValue('11');
    await expect(denominator).toHaveValue('15');
    await stableDock(page, dock, area);
    await testInfo.attach(`guided-hint-polish-${width}`, { body: await page.screenshot(), contentType: 'image/png' });

    await dock.getByRole('button', { name: 'Nghe giảng', exact: true }).click();
    const voices = page.getByRole('radiogroup', { name: 'Chọn giọng đọc', exact: true });
    await expect(voices.getByRole('radio')).toHaveText([/Giọng thiết bị/, /Giọng nam/, /Giọng nữ/]);
    await expect(voices.getByText(width < 768 ? 'Chờ 5–15 giây' : '5–15 giây', { exact: true })).toHaveCount(2);
    await expect(voices.getByRole('radio', { name: 'Giọng thiết bị', exact: true })).toHaveAttribute('aria-checked', 'true');
    const deviceBox = await voices.getByRole('radio', { name: 'Giọng thiết bị', exact: true }).boundingBox();
    const maleBox = await voices.getByRole('radio', { name: 'Giọng nam', exact: true }).boundingBox();
    expect(deviceBox.y + deviceBox.height).toBeLessThanOrEqual(maleBox.y);
    await expect(page.getByRole('button', { name: 'Đọc lời giảng chi tiết', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đọc lời giảng chi tiết', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Em đã đọc lời giảng', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đóng Nghe giảng', exact: true }).click();
    await dock.getByRole('button', { name: 'Hỏi bài', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Ghi âm câu hỏi', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Câu hỏi của em', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đóng Hỏi bài', exact: true }).click();
    await expect(numerator).toHaveValue('11');
    await expect(denominator).toHaveValue('15');

    await page.getByRole('button', { name: 'Kiểm tra bước này', exact: true }).click();
    await expect(page.getByText('Đúng rồi!', { exact: true })).toBeVisible();
    await expect(page.getByText('Đúng bước này rồi! Mình cùng tiếp tục nhé.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Về trang chủ', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Làm bài khác', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Xem bài giải', exact: true }).click();
    await expect(page.getByLabel('Đáp số: 11 phần 15 số cây.', { exact: true })).toBeVisible();
    const detail = page.getByRole('button', { name: 'Xem chi tiết: Gộp hai phần đã biết', exact: true });
    await expect(page.getByLabel('5 phần 15 + 6 phần 15 = 11 phần 15', { exact: true })).toHaveCount(0);
    await detail.click();
    await expect(page.getByRole('button', { name: 'Thu gọn: Gộp hai phần đã biết', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByLabel('5 phần 15 + 6 phần 15 = 11 phần 15', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Thu gọn: Gộp hai phần đã biết', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Về trang chủ', exact: true })).toBeVisible();
    await testInfo.attach(`guided-lesson-polish-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
  });

  test(`Quiz keeps existing tool controls fixed at ${width}px`, async ({ page, app }, testInfo) => {
    app.realStudent = true;
    await page.setViewportSize({ width, height: 900 });
    lessonFixtures(app);
    const id = 'quiz-polish-fixture';
    const now = '2026-11-16T08:00:00Z';
    const path = `/student/quizzes/${id}`;
    const quiz = { quizId: id, sourceType: 'LESSON', sourceId: 'fixture', topicCode: 'ADD', topicName: 'Phép cộng', skillCode: 'ADD',
      gradeLevel: 5, taxonomyVersion: '1', verificationStatus: 'VERIFIED', confidencePercent: 100,
      questionText: 'Tính 17 + 25. Em có thể nhẩm bằng cách cộng hàng chục rồi cộng hàng đơn vị.', unit: '', answerFormat: 'INTEGER',
      status: 'IN_PROGRESS', createdAt: now, startedAt: now, completedAt: null, serverNow: now, elapsedMillis: 0,
      stars: 0, wrongAttempts: 0, solutionViewed: false, completedWithSolution: false, canRevealSolution: false,
      attempts: [], explanationText: null, correctAnswer: null, timerRunning: false };
    app.responses.set(`GET ${path}`, ({ json }) => json(quiz));
    app.responses.set(`POST ${path}/activity`, ({ json }) => json(quiz));
    app.responses.set(`POST ${path}/help`, ({ json }) => json({ ...quiz, solutionViewed: true }));
    app.responses.set(`POST ${path}/narration`, ({ reject }) => reject(422));
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    await page.goto(`${sites.portal.origin}/study/quiz/${id}`);
    const dock = page.getByTestId('quiz-fixed-tools');
    await expect(dock).toBeVisible();
    const before = await dock.boundingBox();
    await page.getByRole('button', { name: 'Trở về danh sách', exact: true }).scrollIntoViewIfNeeded();
    const after = await dock.boundingBox();
    expect(Math.abs(before.y - after.y)).toBeLessThan(2);
    expect(after.y + after.height).toBeLessThanOrEqual(901);
    await dock.getByRole('button', { name: 'Nghe giảng', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Đọc lời giảng chi tiết', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đóng Nghe giảng', exact: true }).click();
    await dock.getByRole('button', { name: 'Hỏi bài', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Đóng Hỏi bài', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Câu hỏi của em', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đóng Hỏi bài', exact: true }).click();
    await testInfo.attach(`quiz-polish-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
  });
}

for (const width of [375, 1440]) test(`lesson reference switches between text and photo at ${width}px`, async ({ page, app, isMobile }, info) => {
  test.skip(width === 1440 && isMobile, 'The wide desktop layout requires a fine pointer.');
  app.realStudent = true;
  lessonFixtures(app);
  const desktop = width > 1000;
  // Desktop also checks both sidebar states on five screens before starting the lesson.
  if (desktop) test.setTimeout(60000);
  const inspect = Promise.withResolvers();
  if (!desktop) inspect.resolve();
  let inspectAttempts = 0;
  app.responses.set('POST /student/tutor/inspect', async ({ json }) => {
    inspectAttempts++;
    if (inspectAttempts === 1) return json({ error: { code: 'TUTOR_BUSY' } }, 503);
    await inspect.promise;
    return json({ kind: 'PROBLEM', problemText: problem, lines: [], needsProblem: false });
  });
  await page.setViewportSize({ width, height: 800 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const box = async id => {
    const locator = page.getByTestId(id);
    await expect(locator).toBeVisible();
    return locator.boundingBox();
  };
  const checkGutters = async (left, right = left) => {
    const main = await page.getByRole('main').boundingBox();
    const search = await page.locator('.student-workspace-search').boundingBox();
    const gutter = search.x - main.x;
    expect(gutter).toBeGreaterThan(20);
    const menu = page.getByRole('button', { name: /Thu gọn menu|Mở rộng menu/ });
    const expanded = await menu.getAttribute('aria-expanded');
    const check = async () => {
      await expect.poll(async () => {
        const [area, start, end] = await Promise.all([page.getByRole('main').boundingBox(), box(left), box(right)]);
        return Math.max(Math.abs(start.x - area.x - gutter), Math.abs(area.x + area.width - end.x - end.width - gutter));
      }).toBeLessThan(3);
    };
    await check();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', expanded === 'true' ? 'false' : 'true');
    await check();
  };
  const sideBySide = async (left, right) => {
    const [a, b] = await Promise.all([box(left), box(right)]);
    expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
    expect(b.x + b.width).toBeLessThanOrEqual(width + 1);
    expect(Math.abs(a.y - b.y)).toBeLessThan(32);
  };
  if (desktop) {
    await page.evaluate(problemText => {
      const owner = Array.from('550e8400-e29b-41d4-a716-446655440000', char => char.codePointAt(0).toString(16)).join('_');
      localStorage.setItem(`mathvision_lessons_${owner}`, JSON.stringify([{ id: 'single-layout-check', timestamp: Date.now(), problemText, workText: '', reflection: '', reviewedSteps: 0 }]));
    }, problem);
    await page.goto(`${sites.portal.origin}/study/saved`);
    await expect(page.getByTestId('notebook-tile')).toHaveCount(1);
    expect((await box('notebook-tile')).width).toBeCloseTo((await box('notebook-list')).width, 0);
    await page.screenshot({ path: info.outputPath('notebook.png') });
    await page.getByRole('navigation', { name: 'Điều hướng học sinh' }).getByRole('link', { name: 'Trang chủ' }).click();
    await page.getByRole('button', { name: 'Chụp bài toán', exact: true }).click();
    await checkGutters('photo-capture-hero');
  } else {
    await page.goto(`${sites.portal.origin}/study/camera?mode=MATH_TUTOR`);
  }
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click();
  await (await chooser).setFiles(fileURLToPath(new URL('../../backend/business-api/src/test/resources/fixtures/worksheet-addition.jpg', import.meta.url)));
  if (desktop) await checkGutters('privacy-editor-frame', 'privacy-editor-tools');
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' }).click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại' }).click();
  await expect(page.getByRole('button', { name: /(?:Chọn|Dùng) ảnh khác/ })).toHaveCount(0);
  if (desktop) {
    await sideBySide('crop-canvas', 'crop-tools');
    await checkGutters('crop-canvas', 'crop-tools');
    expect((await box('crop-canvas')).height).toBeGreaterThanOrEqual(440);
    await page.getByRole('slider', { name: 'Góc căn thẳng ảnh' }).press('ArrowRight');
    await expect(page.getByRole('slider', { name: 'Góc căn thẳng ảnh' })).toHaveValue('0.1');
    await page.screenshot({ path: info.outputPath('crop.png') });
  } else {
    const canvas = await box('crop-canvas');
    const corner = page.getByLabel('Kéo góc trên trái');
    const opposite = page.getByLabel('Kéo góc dưới phải');
    await expect(corner).toBeVisible();
    const topLeft = await corner.boundingBox();
    const bottomRight = await opposite.boundingBox();
    expect(topLeft.x).toBeGreaterThanOrEqual(canvas.x);
    expect(topLeft.y).toBeGreaterThanOrEqual(canvas.y);
    expect(bottomRight.x + bottomRight.width).toBeLessThanOrEqual(canvas.x + canvas.width + 1);
    expect(bottomRight.y + bottomRight.height).toBeLessThanOrEqual(canvas.y + canvas.height + 1);
    const x = topLeft.x + topLeft.width / 2, y = topLeft.y + topLeft.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 26, y + 24, { steps: 6 });
    await page.mouse.up();
    // Compare the selection in the original view, not its auto-refitted projection.
    await page.getByRole('button', { name: 'Thu nhỏ, giữ vùng cắt', exact: true }).click();
    await expect.poll(async () => (await corner.boundingBox()).x).toBeGreaterThan(topLeft.x + 10);
  }
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh' }).click();
  await expect(page).toHaveURL(/\/study\/learning\/math-guide/);
  if (desktop) {
    try {
      await sideBySide('recognition-progress-preview', 'recognition-progress-details');
      await checkGutters('recognition-progress-preview', 'recognition-progress-details');
      await expect(page.getByRole('button', { name: 'Dừng chờ, giữ ảnh' })).toBeInViewport();
      await page.screenshot({ path: info.outputPath('reading.png') });
    } finally { inspect.resolve(); }
    await sideBySide('guide-source-panel', 'lesson-working-area');
    await checkGutters('guide-source-panel', 'lesson-working-area');
    await page.screenshot({ path: info.outputPath('confirmation.png') });
  }
  await expect.poll(() => inspectAttempts).toBe(2);
  const calculator = page.getByRole('button', { name: 'Mở máy tính bỏ túi' });
  const topbar = page.locator('.student-workspace-topbar');
  await expect(calculator).toHaveCount(1);
  if (desktop) {
    const notification = topbar.getByRole('button', { name: 'Thông báo', exact: true });
    const [button, bell] = await Promise.all([topbar.getByRole('button', { name: 'Mở máy tính bỏ túi' }).boundingBox(), notification.boundingBox()]);
    expect(button.x + button.width).toBeLessThanOrEqual(bell.x);
    expect(button.y).toBeCloseTo(bell.y, 0);
  } else {
    await expect(topbar.getByRole('button', { name: 'Mở máy tính bỏ túi' })).toHaveCount(0);
  }
  await calculator.click();
  await expect(page.getByTestId('calculator-popup')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng máy tính', exact: true }).click();
  await expect(page.getByTestId('calculator-popup')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  const body = page.getByTestId('lesson-problem-content');
  await expect(body).toContainText('Trong vườn');
  if (desktop) {
    await sideBySide('guide-source-panel', 'lesson-working-area');
    await expect(page.getByText('Hiểu từng bước', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('lesson-working-area').getByTestId('lesson-problem-reference')).toHaveCount(0);
  }
  await expect(body.getByRole('img')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Xem ảnh đề bài', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Xem ảnh đề bài', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(body.getByRole('img', { name: 'Ảnh đề bài đã che thông tin', exact: true })).toBeVisible();
  if (desktop) await page.screenshot({ path: info.outputPath('lesson-photo.png') });
  await expect(body).not.toContainText('Trong vườn');
  await page.getByRole('radio', { name: 'Xem đề bài bằng chữ', exact: true }).click();
  await expect(body).toContainText('Trong vườn');
  await expect(body.getByRole('img')).toHaveCount(0);
});

test('web work recovery offers capture and typing while retaining the original problem', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await page.getByRole('button', { name: 'Chụp thêm bài làm', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/camera\?mode=MATH_TUTOR/);
  await expect(page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem })}`);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Chụp thêm bài làm', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nhập bài làm bằng chữ', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nội dung bài làm', exact: true }).fill('1/3 + 2/5 = 11/15');
  await page.getByRole('button', { name: 'Dùng nội dung này', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đối chiếu đề bài', exact: true })).toBeVisible();
  expect(app.requests.filter(item => item.path === '/student/tutor/lesson')).toHaveLength(0);
});

test('grade library topic links and keyboard accordions preserve search and grade boundaries', async ({ page, app }) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const section = 'Số và phép tính';
  await page.goto(`${sites.portal.origin}/study/lessons?${new URLSearchParams({ section })}`);
  const topic = page.getByRole('button', { name: 'Chương 2: Số thập phân', exact: true });
  await expect(page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true })).toBeVisible();
  await topic.focus();
  await page.keyboard.press('Enter');
  await expect(topic).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true }).fill('cong so thap phan');
  await expect(page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true })).toBeVisible();
  await expect(topic).toHaveAttribute('aria-expanded', 'true');
  await page.goto(`${sites.portal.origin}/study/lessons?section=unknown-topic`);
  await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Chọn Lớp / })).toHaveCount(0);
});

test('grade library explains unavailable saved-work storage', async ({ page, app }) => {
  app.realStudent = true;
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith('mathvision_lessons_')) throw new DOMException('Storage unavailable', 'SecurityError');
      return read.call(this, key);
    };
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/lessons`);
  await expect(page.getByText('Chưa tải được bài đã lưu. Em mở lại trang để thử nhé.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Toán lớp 5', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(0);
});

test('printed choices open after teaching and keep the explanation in the solution', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const source = 'Chữ số 7 trong số thập phân 46,071 có giá trị là: A. 7/10 B. 7 C. 7/100 D. 7/1000';
  const choices = ['7/10', '7', '7/100', '7/1000'];
  const guidance = ['Xác định vị trí chữ số 7 ở bên phải dấu phẩy.',
    'Hàng đầu tiên là phần mười, hàng kế tiếp là phần trăm. Ghép chữ số với giá trị của hàng đó.'];
  const step = { ...firstStep, title: 'Đọc giá trị theo hàng', question: 'Chữ số 7 có giá trị bao nhiêu?',
    explanation: 'Đối chiếu với từng phương án.', choices, expression: '', unit: '', solutionSentence: '', guidance };
  const ready = { sessionId: 'printed-choice-lesson-0001', revision: 0, topic: 'Giá trị theo hàng',
    goal: 'Đọc giá trị của chữ số trong số thập phân.', outline: [step.title], stepIndex: 0, completed: [],
    step, status: 'READY', feedback: '', revealedHints: [], hintLevel: 0, hintCount: 2 };
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json(ready));
  app.responses.set('POST /student/tutor/lesson/answer', ({ body, json }) => {
    if (body.answer !== '7/100') return json({ ...ready, status: 'TRY_AGAIN', feedback: 'Em kiểm tra lại vị trí của chữ số.' });
    return json({ ...ready, revision: 1, stepIndex: 1, step: null, status: 'COMPLETE', hintCount: 0,
      feedback: 'Em đã xác định đúng hàng.',
      completed: [{ ...step, answer: '7/100' }], conclusion: 'Đáp số: 7/100. Chọn C.' });
  });

  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: source })}`);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  await expect(page.getByText(/Hàng đầu tiên là phần mười/)).toBeVisible();
  const choiceButton = (name) => page.getByRole('button', { name, exact: true });
  for (const choice of choices) await expect(choiceButton(choice)).toHaveCount(0);
  expect(app.requests.filter(request => request.path === '/student/tutor/lesson/answer')).toHaveLength(0);
  await choiceButton('Đối chiếu với các phương án').click();
  await choiceButton('7/10').click();
  await expect(page.getByTestId('incorrect-answer-feedback')).toBeVisible();
  await choiceButton('7/100').click();
  await choiceButton('Xem bài giải').click();
  await expect(page.getByRole('heading', { name: 'Bài giải' })).toBeVisible();
  await expect(page.getByText(/Hàng đầu tiên là phần mười/)).toBeVisible();
  await expect(page.getByText('Chọn C.', { exact: false })).toBeVisible();
});

test('unit worksheet cards swap, skip, resume, and teach the selected part', async ({ page, app, isMobile }) => {
  test.setTimeout(65000);
  app.realStudent = true;
  lessonFixtures(app);
  const source = [
    'Câu 1. Điền số thích hợp vào chỗ trống:',
    'a) 18 m 36 cm = ................ m',
    'b) 7 m² 4 dm² = ................ m²',
    'c) 6 tấn 58 kg = ................ tấn',
    'd) 4 200 ml = ................ l',
  ].join('\n');
  const cases = [
    ['a', 'm', '18,36', '18 + 36 ÷ 100'],
    ['b', 'm²', '7,04', '7 + 4 ÷ 100'],
    ['c', 'tấn', '6,058', '6 + 58 ÷ 1000'],
    ['d', 'l', '4,2', '4200 ÷ 1000'],
  ];
  const steps = cases.map(([label, unit]) => ({
    kind: 'MATH', title: 'Ý ' + label + ' · Đổi sang ' + unit,
    question: 'Viết số đo ở ý ' + label + ' theo đơn vị ' + unit + ' dưới dạng số thập phân.',
    explanation: 'Tìm phần số đo cần đổi để điền vào chỗ trống.', expression: '', choices: [], unit, workExcerpt: '', answerFormat: 'DECIMAL',
  }));
  let current = 0, completed = [];
  const sessionId = () => 'unit-worksheet-browser-' + current;
  const state = (status = 'READY', feedback = '') => ({
    sessionId: sessionId(), topic: 'Đổi đơn vị đo', goal: 'Đổi số đo về đơn vị bên phải.',
    revision: completed.length, outline: [steps[current].title], stepIndex: completed.length,
    step: completed.length ? null : steps[current], completed, status, feedback,
    hintCount: completed.length ? 0 : 2, hintLevel: 0, revealedHints: [],
  });
  app.responses.set('POST /student/tutor/lesson', ({ body, json }) => {
    current = 'abcd'.indexOf(body.worksheetPart);
    expect(body.problemText).toBe(source);
    expect(current).toBeGreaterThanOrEqual(0);
    completed = [];
    return json(state());
  });
  app.responses.set('POST /student/tutor/lesson/resume', ({ body, json }) => {
    expect(body.sessionId).toBe(sessionId());
    expect(body.problemText).toBe(source);
    return json(state(completed.length ? 'COMPLETE' : 'READY'));
  });
  app.responses.set('POST /student/tutor/lesson/answer', ({ body, json }) => {
    expect(body.revision).toBe(completed.length);
    const [label, unit, answer, expression] = cases[current];
    if (body.answer !== answer) return json(state('TRY_AGAIN', 'Em kiểm tra lại hệ số đổi đơn vị.'));
    completed.push({ ...steps[current], expression, answer, solutionSentence: 'Số đo ở ý ' + label + ' theo đơn vị ' + unit + ' là:' });
    return json(state('COMPLETE', 'Em đã kiểm tra đúng bước này.'));
  });
  // Optional loopback smoke uses the real tutoring HTTP router. Login and unrelated services stay on fixtures.
  if (process.env.MATHVISION_TEST_TUTOR_RUNTIME) {
    const runtime = new URL(process.env.MATHVISION_TEST_TUTOR_RUNTIME);
    expect(runtime.hostname).toBe('127.0.0.1');
    for (const suffix of ['', '/answer', '/resume']) {
      app.responses.set('POST /student/tutor/lesson' + suffix, async ({ body, json }) => {
        const response = await fetch(runtime.href + '/lesson' + suffix, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Internal-API-Key': 'local-worksheet-fixture' },
          body: JSON.stringify({ ...body, owner: 'worksheet-browser-' + (isMobile ? 'touch' : 'mouse') }),
        });
        return json(await response.json(), response.status);
      });
    }
  }

  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText: source }));
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  const center = async locator => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  };
  const drag = async (from, to, during) => {
    const move = async send => {
      if (during) {
        const away = { x: from.x, y: 80 };
        await send(away);
        await during(away);
      }
      const destination = typeof to === 'function' ? await to() : to;
      await send(destination);
    };
    if (isMobile) {
      const session = await page.context().newCDPSession(page);
      try {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        await move(point => session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] }));
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally { await session.detach(); }
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await move(point => page.mouse.move(point.x, point.y, { steps: 5 }));
      await page.mouse.up();
    }
  };
  const tile = label => page.getByRole('button', { name: new RegExp('^Làm ý ' + label) });
  const order = () => page.locator('[data-worksheet-part]').evaluateAll(nodes => nodes.map(node => node.dataset.worksheetPart));
  const lifted = page.getByTestId('worksheet-lifted-card');
  const tray = page.getByTestId('worksheet-remove-target');
  await expect(tile('c')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Thao tác với ý / })).toHaveCount(0);
  await expect(tray).toHaveCount(0);
  await drag(await center(tile('c')), { x: 8, y: 80 });
  await expect.poll(order).toEqual(['a', 'b', 'c', 'd']);
  await expect(tile('c')).toHaveCSS('opacity', '1');
  await drag(await center(tile('c')), await center(tile('a')), async away => {
    await expect(lifted).toHaveText('Ý c');
    await expect(lifted).toBeInViewport();
    await expect(tile('c')).toHaveCSS('opacity', '0');
    const box = await lifted.boundingBox();
    const slot = await tile('c').boundingBox();
    expect(Math.abs(box.width - slot.width)).toBeLessThan(2);
    expect(Math.abs(box.x + box.width / 2 - away.x)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - away.y)).toBeLessThan(2);
    await expect.poll(order).toEqual(['a', 'b', 'c', 'd']);
    await expect(tray).toBeInViewport();
  });
  await expect(lifted).toHaveCount(0);
  await expect(tray).toHaveCount(0);
  await expect.poll(order).toEqual(['c', 'b', 'a', 'd']);
  await tile('b').press('Shift+F10');
  await page.getByRole('button', { name: 'Đổi với ý d' }).press('Enter');
  await expect.poll(order).toEqual(['c', 'd', 'a', 'b']);
  await expect(tile('b')).toBeFocused();
  await drag(await center(tile('b')), () => center(tray), async () => {
    await expect(tray).toBeInViewport();
  });
  await expect(tile('b')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Hoàn tác' })).toBeFocused();
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect.poll(order).toEqual(['c', 'd', 'a', 'b']);
  await expect(tile('b')).toBeFocused();
  await tile('b').press('Shift+F10');
  await page.keyboard.press('Escape');
  await expect(tile('b')).toBeFocused();
  if (isMobile) {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await center(tile('b'))] });
      await page.waitForTimeout(550);
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await session.detach(); }
  } else {
    await tile('b').click({ button: 'right' });
  }
  await page.getByRole('button', { name: 'Bỏ ý này', exact: true }).click();
  if (isMobile) await tile('c').tap();
  else await tile('c').click();

  const reference = page.getByTestId('lesson-problem-reference');
  const content = reference.getByTestId('lesson-problem-content');
  const handle = reference.getByRole('separator', { name: 'Đổi chiều cao khung đề' });
  const bodyHeight = () => content.evaluate(element => element.clientHeight);
  const adjust = async distance => {
    const from = await center(handle);
    await drag(from, { ...from, y: from.y + distance });
  };
  await expect(content).toContainText('7 m');
  if (isMobile) {
    await expect(handle).toBeVisible();
    const initial = await bodyHeight();
    await adjust(-54);
    await expect.poll(bodyHeight).toBeLessThan(initial);
    const smaller = await bodyHeight();
    await adjust(58);
    await expect.poll(bodyHeight).toBeGreaterThan(smaller);
    await handle.press('Home');
    await expect.poll(bodyHeight).toBeLessThanOrEqual(64);
    await expect.poll(() => content.evaluate(element => {
      element.scrollTop = element.scrollHeight;
      return element.scrollTop;
    })).toBeGreaterThan(0);
    await reference.getByRole('button', { name: 'Đọc toàn bộ đề bài' }).click();
    await expect(page.getByRole('heading', { name: 'Toàn bộ đề bài' })).toBeVisible();
    await page.getByRole('button', { name: 'Đóng Toàn bộ đề bài' }).click();
    if (isMobile) await handle.tap();
    else await handle.press('End');
    await expect.poll(bodyHeight).toBeGreaterThan(smaller);
  } else {
    await expect(handle).toHaveCount(0);
    await expect(content).toHaveCSS('overflow-y', 'visible');
  }

  const response = page.getByRole('textbox', { name: 'Câu trả lời của em' });
  const check = page.getByRole('button', { name: 'Kiểm tra bước này' });
  await expect(response).toHaveAttribute('inputmode', 'decimal');
  await response.fill('6,58');
  await page.reload();
  await expect(response).toHaveValue('6,58');
  await check.click();
  await expect(page.getByTestId('incorrect-answer-feedback')).toBeVisible();
  for (const index of [2, 3, 0]) {
    const [label, unit, answer] = cases[index];
    await expect(page.getByText('Viết số đo ở ý ' + label + ' theo đơn vị ' + unit + ' dưới dạng số thập phân.', { exact: true })).toBeVisible();
    await response.fill(answer);
    await check.click();
    await page.getByRole('button', { name: 'Xem bài giải', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Bài giải', exact: true })).toBeVisible();
    await expect(page.getByText(new RegExp('= ' + answer))).toBeVisible();
    if (label !== 'a') await page.getByRole('button', { name: 'Làm ý tiếp theo', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'Làm ý tiếp theo', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Dừng tại đây', exact: true }).click();
  await page.reload();
  await expect(page.getByText('Đã làm 3/4 ý. Bỏ qua 1 ý.')).toBeVisible();
  await page.getByRole('button', { name: 'Học tiếp', exact: true }).click();
  await expect(tile('c')).toHaveAccessibleName('Làm ý c · Đã xong');
  await expect(tile('b')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect.poll(order).toEqual(['c', 'd', 'a', 'b']);
  await expect(tile('c')).toHaveAccessibleName('Làm ý c · Đã xong');
  await expect(tile('b')).toBeFocused();
});

test('skipped worksheet cards can all be restored individually or together after resuming', async ({ page, app }) => {
  app.realStudent = true;
  const source = [
    'Câu 1. Điền số thích hợp vào chỗ trống:',
    'a) 18 m 36 cm = ... m',
    'b) 7 m² 4 dm² = ... m²',
    'c) 6 tấn 58 kg = ... tấn',
  ].join('\n');
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText: source }));
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  const tile = label => page.getByRole('button', { name: 'Làm ý ' + label, exact: true });
  const order = () => page.locator('[data-worksheet-part]').evaluateAll(nodes => nodes.map(node => node.dataset.worksheetPart));
  const undo = page.getByRole('button', { name: 'Hoàn tác', exact: true });
  const undoAll = page.getByRole('button', { name: 'Hoàn tác tất cả', exact: true });
  const remove = async label => {
    await tile(label).press('Shift+F10');
    await page.getByRole('button', { name: 'Bỏ ý này', exact: true }).press('Enter');
    await expect(tile(label)).toHaveCount(0);
    await expect(undo).toBeFocused();
  };
  const pause = page.getByRole('button', { name: 'Dừng tại đây', exact: true });
  const resume = page.getByRole('button', { name: 'Học tiếp', exact: true });

  await tile('a').press('Shift+F10');
  await page.getByRole('button', { name: 'Đổi với ý c', exact: true }).press('Enter');
  await expect.poll(order).toEqual(['c', 'b', 'a']);
  for (const label of ['c', 'a', 'b']) await remove(label);

  await pause.click();
  await resume.click();
  await expect(undoAll).toBeVisible();
  await pause.click();
  await page.reload();
  await resume.click();
  await expect.poll(order).toEqual([]);

  for (const [label, restoredOrder] of [['b', ['b']], ['a', ['b', 'a']], ['c', ['c', 'b', 'a']]]) {
    await undo.press('Enter');
    await expect.poll(order).toEqual(restoredOrder);
    await expect(tile(label)).toBeFocused();
  }
  await expect(undo).toHaveCount(0);

  for (const label of ['c', 'a', 'b']) await remove(label);
  await pause.click();
  await page.reload();
  await resume.click();
  await undoAll.click();
  await expect.poll(order).toEqual(['c', 'b', 'a']);
  await expect(tile('b')).toBeFocused();
  await expect(undoAll).toHaveCount(0);
});

test('editing after Home resume opens a new source and reload keeps only its lesson', async ({ page, app }) => {
  app.realStudent = true;
  lessonFixtures(app);
  const original = 'Quãng đường AB dài 156 km. Xe A xuất phát trước xe B. Hai xe gặp nhau cách A bao xa?';
  const edited = 'Một bể đang chứa một lượng nước. Buổi sáng lấy ra 2/7 lượng nước ban đầu. Buổi chiều lấy ra 3/5 lượng nước còn lại sau buổi sáng. Trong bể còn 48 lít. Hỏi lúc đầu bể có bao nhiêu lít nước?';
  const oldStep = { ...firstStep, title: 'Tìm quãng đường xe A', question: 'Hai xe gặp nhau cách A bao xa?', unit: 'km' };
  const newStep = { ...firstStep, title: 'Tìm lượng nước ban đầu', question: 'Lúc đầu có bao nhiêu lít nước?', unit: 'lít', answerFormat: 'INTEGER' };
  const oldId = 'home-resume-old-source-0001';
  const newId = 'edited-source-new-session-01';
  const ready = (sessionId, step) => ({ sessionId, revision: 0, topic: step.title, goal: 'Giải theo đề đã xác nhận.',
    outline: [step.title], stepIndex: 0, completed: [], step: { ...step, expression: '' },
    status: 'READY', feedback: '', hintLevel: 0, hintCount: 0, revealedHints: [] });
  const done = (sessionId, step, answer) => ({ ...ready(sessionId, step), revision: 1,
    stepIndex: 1, step: null, completed: [{ ...step, answer, expression: '' }],
    status: 'COMPLETE', conclusion: 'Đáp số: ' + answer + ' ' + step.unit + '.' });
  app.responses.set('POST /student/tutor/lesson', ({ body, json }) =>
    json(body.problemText === original ? ready(oldId, oldStep) : ready(newId, newStep)));
  app.responses.set('POST /student/tutor/lesson/answer', ({ body, json }) =>
    json(body.sessionId === oldId ? done(oldId, oldStep, '84') : done(newId, newStep, '168')));
  app.responses.set('POST /student/tutor/lesson/resume', ({ body, json }) => {
    expect(body.problemText).toBe(body.sessionId === oldId ? original : edited);
    return json(body.sessionId === oldId ? done(oldId, oldStep, '84') : done(newId, newStep, '168'));
  });
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(/\/study\//);
  await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText: original }));
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  const submit = async value => {
    await page.getByRole('textbox', { name: 'Câu trả lời của em', exact: true }).fill(value);
    await page.getByRole('button', { name: 'Kiểm tra bước này', exact: true }).click();
    await page.getByRole('button', { name: 'Xem bài giải', exact: true }).click();
  };
  await submit('84');
  await expect(page.getByText('Đáp số: 84 km.', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some(value =>
    value.includes('home-resume-old-source-0001') && value.includes('"stepIndex":1')))).toBe(true);
  await page.goto(sites.portal.origin + '/study/');
  await page.getByRole('button', { name: 'Tiếp tục bài đang học' }).click();
  const restored = page.getByText('Đã khôi phục bước đang học của em.', { exact: true });
  await expect(restored).toBeVisible();
  await page.getByRole('button', { name: 'Chỉnh đề bài' }).first().click();
  await page.getByRole('textbox', { name: 'Nội dung đề bài' }).fill(edited);
  await page.getByRole('button', { name: 'Dùng nội dung này' }).click();
  await expect(restored).toHaveCount(0);
  await expect(page.getByText(/84 km/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await beginSolving(page);
  await submit('168');
  await expect(page.getByText('Đáp số: 168 lít.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(restored).toBeVisible();
  await expect(page.getByText('Đáp số: 168 lít.', { exact: true })).toBeVisible();
  await expect(page.getByText(/84 km/)).toHaveCount(0);
});

for (const size of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 412, height: 839 }, { width: 1280, height: 720 }]) {
  test(`keeps the final reading action reachable at ${size.width}x${size.height} without pointer auto-scroll`, async ({ page, app, isMobile }, testInfo) => {
    test.skip(isMobile === (size.width >= 1280), 'Desktop uses keyboard and compact viewports use direct touch.');
    await page.setViewportSize(size);
    const problemText = 'Một tam giác có đáy dài 8,4 m, chiều cao tương ứng là 7,5 m. Hỏi diện tích của tam giác là bao nhiêu mét vuông?';
    const steps = [
      { kind: 'UNDERSTAND', title: 'Tìm số đo', question: 'Đề cho biết số đo nào?', choices: ['8,4 m và 7,5 m', 'Diện tích tam giác'] },
      { kind: 'UNDERSTAND', title: 'Tìm yêu cầu', question: 'Đề hỏi gì?', choices: ['8,4 m và 7,5 m', 'Diện tích tam giác'] },
      { kind: 'UNDERSTAND', title: 'Kiểm tra cách hiểu', question: 'Chiều cao của tam giác là 7,5 m và tương ứng với cạnh đáy 8,4 m. Đây có phải là dữ kiện đã biết của bài toán không?', choices: ['Đúng', 'Sai'] },
      { ...firstStep, title: 'Tính diện tích', question: 'Diện tích tam giác là bao nhiêu?', unit: 'm²', expression: '' },
    ].map(step => ({ expression: '', workExcerpt: '', unit: '', explanation: 'Em đối chiếu câu hỏi với hai số đo mà đề bài đã cho.', ...step }));
    const completed = [];
    const state = (status = 'READY', feedback = '') => ({
      sessionId: 'lesson-triangle-touch-case', topic: 'Diện tích tam giác', goal: 'Hiểu đề và tính diện tích.',
      outline: steps.map(step => step.title), understandingSteps: 3, revision: completed.length, stepIndex: completed.length,
      step: steps[completed.length], completed, status, feedback, hintLevel: 0, hintCount: 0, revealedHints: [],
      summary: completed.length >= 2 ? { givens: ['Đáy 8,4 m', 'Chiều cao 7,5 m'], question: 'Diện tích tam giác là bao nhiêu?' } : null,
    });
    app.realStudent = true;
    lessonFixtures(app);
    app.responses.set('POST /student/tutor/lesson', ({ json }) => json(state()));
    app.responses.set('POST /student/tutor/lesson/resume', ({ json }) => json(state()));
    app.responses.set('POST /student/tutor/lesson/answer', ({ body, json }) => {
      completed.push({ ...steps[completed.length], answer: body.answer });
      return json(state('CORRECT', 'Đề bài đã cho chiều cao tương ứng. Em dùng chiều cao này cùng cạnh đáy để tính diện tích.'));
    });
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText }));
    await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
    await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
    for (const choice of ['8,4 m và 7,5 m', 'Diện tích tam giác']) {
      await page.getByRole('button', { name: choice, exact: true }).click();
      await page.getByRole('button', { name: 'Tiếp tục bước tiếp theo', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Đúng', exact: true }).click();
    const next = page.getByRole('button', { name: 'Tiếp tục', exact: true });
    await expect(next).toBeVisible();
    await expect.poll(() => next.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return [rect.top + 4, rect.bottom - 4].every(y =>
        button.contains(document.elementFromPoint(rect.left + rect.width / 2, y)));
    }), { timeout: 4000 }).toBe(true);
    const box = await next.boundingBox();
    if (isMobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + 5);
    else {
      await next.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(next).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('heading', { name: 'Tóm tắt bài toán', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Hỏi bài', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Đóng Hỏi bài', exact: true })).toBeVisible();
    const screenshot = testInfo.outputPath('triangle-summary-fixture.png');
    await page.screenshot({ path: screenshot });
    await testInfo.attach('triangle-summary-fixture', { path: screenshot, contentType: 'image/png' });
  });
}
