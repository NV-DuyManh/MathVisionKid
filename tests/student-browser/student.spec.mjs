import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expectTrainingGameReady } from './game-controls.mjs';
import { test, expect, sites, login } from '../browser/fixtures.mjs';
import { fileURLToPath } from 'node:url';
import { studentPort } from '../browser/sites.mjs';

test('Student can open and close camera tips and recover from an unreadable file', async ({ page, app }) => {
  app.realStudent = true;
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera?mode=MATH_TUTOR`);
  const help = page.getByRole('button', { name: 'Xem hướng dẫn chụp ảnh' });
  await help.focus();
  await page.keyboard.press('Enter');
  const openHelp = page.getByRole('button', { name: 'Ẩn hướng dẫn chụp ảnh' });
  await expect(openHelp).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/Chọn nơi đủ sáng, giữ chắc tay/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(help).toHaveAttribute('aria-expanded', 'false');

  const gallery = page.getByRole('button', { name: 'Chọn ảnh từ thư viện' });
  let chooser = page.waitForEvent('filechooser');
  await gallery.click();
  await (await chooser).setFiles({ name: 'unreadable.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('invalid image') });
  const invalidPhoto = page.getByRole('alertdialog', { name: 'Chưa mở được ảnh đã chọn' });
  await expect(invalidPhoto).toContainText('Chưa mở được ảnh này');
  chooser = page.waitForEvent('filechooser');
  await invalidPhoto.getByRole('button', { name: 'Chọn ảnh khác' }).click();
  await (await chooser).setFiles(fileURLToPath(new URL('../../backend/business-api/src/test/resources/fixtures/worksheet-addition.jpg', import.meta.url)));
  await expect(page).toHaveURL(/\/study\/privacy/);
  expect(app.requests.some(request => request.path === '/student/tutor/inspect')).toBe(false);
});

test('Student can add missing written work from the solved-work action on web', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ status: 'READY' }));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const url = `${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: 'Tính: 23 + 17' })}`;
  await page.goto(url);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Thêm bài em đã làm', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chụp thêm bài làm', exact: true })).toBeVisible();
  await testInfo.attach('Add missing work choices on web', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Chụp thêm bài làm', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/camera\?mode=MATH_TUTOR/);
  await page.goto(url);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await page.getByRole('button', { name: 'Đóng Thêm bài em đã làm', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Thêm bài em đã làm', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bài đã làm', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await page.getByRole('button', { name: 'Nhập bài làm bằng chữ', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nội dung bài làm', exact: true }).fill('23 + 17 = 40');
  await page.getByRole('button', { name: 'Dùng nội dung này', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bài đã làm', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('23 + 17 = 40', { exact: true }).first()).toBeVisible();
  expect(app.requests.some(request => request.path === '/student/tutor/work-review')).toBe(false);
});

test('Work Review edits all affected calculations with compact stacked fractions and celebrates a verified correction', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  const problem = 'Có 30 kg táo, bán 15 kg. Sau đó bán một nửa số táo còn lại. Hỏi lần sau bán bao nhiêu kg táo?';
  const work = 'Bài giải:\n30 - 15 = 14 (kg)\n14 × 1/2 = 7 (kg)';
  const corrected = 'Bài giải:\n30 - 15 = 15 (kg)\n15 × 1/2 = 7,5 (kg)';
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => {
    expect(body.problemText).toBe(problem);
    expect(body.problemConfirmed && body.workConfirmed).toBe(true);
    const correct = body.workText === corrected;
    if (!correct) expect(body.workText).toBe(work);
    return json({ sourceId: body.sourceId, status: correct ? 'CORRECT' : 'NEEDS_REVISION',
      summary: 'Đã kiểm tra bài làm.', praise: correct ? 'Em đã tính đúng và giữ đúng đơn vị.' : '',
      nextAction: 'Em xem lại phép tính nhé.', alternative: '', complete: true, missingPart: '', arithmeticVerified: correct,
      rows: body.workText.split('\n').map((sourceText, lineIndex) => ({ sourceText, lineIndex,
        rowKind: lineIndex === 0 ? 'HEADING' : 'CALCULATION', arithmeticCorrect: lineIndex === 0 ? null : correct || lineIndex === 2,
        status: correct || lineIndex === 0 ? 'OK' : 'FIX',
        errorKind: correct || lineIndex === 0 ? 'NONE' : lineIndex === 1 ? 'CALCULATION' : 'DEPENDENT',
        feedback: 'Em tính lại sau khi sửa bước trước nhé.', hints: [] })) });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText: problem, workText: work })}`);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await expect(page.getByText('Sai tính toán', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Cần tính lại sau khi sửa bước trước', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Cần đối chiếu', { exact: true })).toHaveCount(0);
  const rewriteToggle = page.getByRole('button', { name: 'Em nhập các dòng vừa sửa', exact: true });
  await expect(page.getByTestId(/^work-rewrite-row-/)).toHaveCount(0);
  await rewriteToggle.click();
  await expect(page.getByRole('textbox', { name: 'Dòng 2 em vừa sửa', exact: true })).toBeFocused();
  await expect(rewriteToggle).toHaveAttribute('aria-expanded', 'true');
  for (const lineIndex of [1, 2]) {
    const correction = page.getByTestId(`work-rewrite-row-${lineIndex}`);
    await expect(correction).toBeVisible();
    expect(await correction.evaluate(node => node.previousElementSibling?.getAttribute('data-testid')))
      .toBe(`work-evidence-card-${lineIndex}`);
  }
  expect(await rewriteToggle.evaluate(node => node.getAttribute('aria-controls').split(' ')
    .every(id => document.getElementById(id)?.getAttribute('data-testid')?.startsWith('work-rewrite-row-')))).toBe(true);
  await rewriteToggle.click();
  await expect(page.getByTestId(/^work-rewrite-row-/)).toHaveCount(0);
  await rewriteToggle.click();
  await expect(page.getByTestId(/^work-rewrite-row-/)).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Chụp lại bài em đã sửa', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Dòng 2 em vừa sửa', exact: true }).fill('30 - 15 = 15 (kg)');
  await page.getByTestId('work-evidence-line-2').click();
  await expect(page.getByRole('textbox', { name: 'Dòng 2 em vừa sửa', exact: true })).toHaveValue('30 - 15 = 15 (kg)');
  await page.getByRole('textbox', { name: 'Dòng 3 em vừa sửa, phần 1', exact: true }).fill('15 × ');
  await page.getByRole('textbox', { name: 'Dòng 3 em vừa sửa, phần 2', exact: true }).fill(' = 7,5 (kg)');
  const numerator = page.getByRole('textbox', { name: 'Dòng 3 em vừa sửa, tử số 1', exact: true });
  const denominator = page.getByRole('textbox', { name: 'Dòng 3 em vừa sửa, mẫu số 1', exact: true });
  const top = await numerator.boundingBox(), bottom = await denominator.boundingBox();
  expect(top.y + top.height).toBeLessThanOrEqual(bottom.y);
  const editor = page.getByTestId('work-line-expression');
  expect((await editor.boundingBox()).height).toBeLessThan(90);
  await testInfo.attach('Work Review synthetic correction', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Nhận xét lại bài', exact: true }).click();
  await expect(page.getByText('Em làm đúng rồi!', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chụp lại bài em đã sửa', exact: true })).toHaveCount(0);
  const reviews = app.requests.filter(request => request.path === '/student/tutor/work-review');
  expect(reviews).toHaveLength(2);
  expect(reviews[1].body.sourceId).not.toBe(reviews[0].body.sourceId);
  expect(app.requests.filter(({ path }) => path === '/student/quizzes/prepare' || path === '/student/quizzes/from-learning')).toEqual([]);
});

test('Student retries photo reading after a temporary service failure', async ({ page, app, browserName }) => {
  app.realStudent = true;
  let firstUpload;
  let inspections = 0;
  const problemText = 'Tính 384 + 219';
  app.responses.set('POST /student/tutor/inspect', async ({ route, json }) => {
    const request = route.request();
    expect(request.headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/);
    const body = request.postDataBuffer();
    expect(body.toString('latin1')).toContain('filename="notebook.jpg"');
    expect(body.toString('latin1')).toMatch(/name="privacyConfirmed"\r\n\r\ntrue/);
    // WebKit interception omits Blob-backed file bytes from postDataBuffer.
    if (browserName !== 'webkit') {
      const start = body.indexOf('\r\n\r\n') + 4;
      const jpeg = body.subarray(start, body.indexOf('\r\n--', start));
      expect([...jpeg.subarray(0, 3)]).toEqual([255, 216, 255]);
      if (firstUpload) expect(jpeg.equals(firstUpload)).toBe(true);
      else firstUpload = jpeg;
    }
    if (++inspections <= 2) return json({ error: { code: 'TUTOR_BUSY' } }, 503);
    return json({ kind: 'PROBLEM', problemText, lines: [], needsProblem: false });
  });
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera?mode=MATH_TUTOR`);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click();
  await (await chooser).setFiles(fileURLToPath(new URL('../../backend/business-api/src/test/resources/fixtures/worksheet-addition.jpg', import.meta.url)));
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' }).click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại' }).click();
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh' }).click();
  await expect(page).toHaveURL(/\/study\/learning\/math-guide/);
  await expect(page.getByText(problemText, { exact: true })).toBeVisible();
  await expect(page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' })).toHaveCount(0);
  expect(app.requests.filter(({ path }) => path === '/student/tutor/inspect')).toHaveLength(3);
});

test('Student previews and crops a local worksheet without sending it', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera?mode=ARITHMETIC`);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click();
  await (await chooser).setFiles(fileURLToPath(new URL('../../backend/business-api/src/test/resources/fixtures/worksheet-addition.jpg', import.meta.url)));
  await expect(page).toHaveURL(/\/study\/privacy/);
  const privacyImage = page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư');
  await expect(privacyImage).toBeVisible();
  const imageBounds = await privacyImage.boundingBox();
  await page.mouse.move(imageBounds.x + imageBounds.width * 0.2, imageBounds.y + imageBounds.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(imageBounds.x + imageBounds.width * 0.5, imageBounds.y + imageBounds.height * 0.5, { steps: 8 });
  await page.mouse.up();
  const undoMask = page.getByRole('button', { name: 'Hoàn tác vùng che vừa vẽ' });
  await expect(undoMask).toBeVisible();
  await undoMask.click();
  await expect(undoMask).toHaveCount(0);
  await expect(page.getByText('Chỉnh vùng che bằng số', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  const dragMask = async (fromX, fromY, toX, toY) => {
    await privacyImage.scrollIntoViewIfNeeded();
    const imageBounds = await privacyImage.boundingBox();
    await page.mouse.move(imageBounds.x + imageBounds.width * fromX, imageBounds.y + imageBounds.height * fromY);
    await page.mouse.down();
    await page.mouse.move(imageBounds.x + imageBounds.width * toX, imageBounds.y + imageBounds.height * toY, { steps: 8 });
    await page.mouse.up();
  };
  await dragMask(0.1, 0.1, 0.55, 0.5);
  await expect(undoMask).toBeVisible();
  const confirmation = page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' });
  await confirmation.click();
  await expect(confirmation).toBeChecked();
  await dragMask(0.15, 0.15, 0.25, 0.2);
  await expect(confirmation).not.toBeChecked();
  await confirmation.click();
  await dragMask(0.65, 0.55, 0.75, 0.65);
  await expect(confirmation).not.toBeChecked();
  await testInfo.attach('Privacy uses direct dragging', { body: await page.screenshot(), contentType: 'image/png' });
  await confirmation.click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại' }).click();
  await expect(page).toHaveURL(/\/study\/crop/);
  const cropImage = page.getByLabel('Ảnh bài tập đang căn chỉnh');
  await expect(cropImage).toBeVisible();
  await expect.poll(() => cropImage.evaluate(async element => {
    const source = element instanceof HTMLImageElement ? element : element.querySelector('img');
    if (!source?.src) return false;
    const image = new Image();
    image.src = source.src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const rgb = (x, y) => [...context.getImageData(Math.floor(canvas.width * x), Math.floor(canvas.height * y), 1, 1).data].slice(0, 3);
    return rgb(0.3, 0.25).every(channel => channel < 24) && rgb(0.9, 0.9).some(channel => channel > 64);
  })).toBe(true);
  await page.setViewportSize({ width: 320, height: 300 });
  await expect.poll(async () => (await cropImage.boundingBox()).height).toBeGreaterThan(60);
  await page.getByRole('button', { name: 'Xoay ảnh 90 độ' }).click();
  await page.getByRole('button', { name: 'Đặt lại ảnh và khung cắt' }).click();
  const angle = page.getByRole('slider', { name: 'Góc căn thẳng ảnh' });
  await angle.focus();
  await angle.press('ArrowRight');
  await expect(angle).toHaveAttribute('aria-valuetext', '0,1 độ');
  await angle.press('ArrowLeft');
  await expect(angle).toHaveValue('0');
  await expect(page.getByRole('combobox', { name: 'Cạnh cần chỉnh' })).toHaveCount(0);
  const edge = page.getByLabel('Kéo cạnh trên', { exact: true });
  await edge.focus();
  await expect(edge).toBeFocused();
  for (let i = 0; i < 5; i++) await edge.press('ArrowDown');
  const sourceHeight = await cropImage.evaluate(async element => {
    const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
    await image.decode();
    return image.naturalHeight;
  });
  await testInfo.attach('Student worksheet crop fixture', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh' }).click();
  await expect(page).toHaveURL(/\/study\/preview/);
  const resultImage = page.getByLabel('Ảnh bài toán em đã chọn');
  await expect.poll(() => resultImage.evaluate(async element => {
    const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
    await image.decode();
    return image.naturalHeight;
  })).toBe(Math.round(sourceHeight * 0.9));
  await expect(page.getByRole('button', { name: 'Chỉnh lại vùng bài toán' })).toBeVisible();
  await testInfo.attach('Student worksheet preview fixture', { body: await page.screenshot(), contentType: 'image/png' });
  expect(app.requests.filter(({ method, path }) => method === 'POST' && path !== '/student/app-usage/heartbeat')
    .map(({ path }) => path)).toEqual(['/auth/login']);
});

const arithmeticOutcomes = [
  { status: 'NEEDS_RETAKE', imageQualityIssue: 'BLUR', route: 'quality-failure',
    title: 'Ảnh bị rung hoặc hơi mờ', action: 'Chụp lại thật rõ', next: /\/study\/camera\?/ },
  { status: 'OUT_OF_SCOPE', route: 'out-of-scope',
    title: 'Dạng bài này MathVision đang học thêm', action: 'Chụp phép tính đặt dọc khác', next: /\/study\/camera\?/ },
  { status: 'FEEDBACK_READY', validation: { diagnosisState: 'VALID', isValid: true }, route: 'correct',
    title: 'Bài làm đúng', studentFeedback: { title: 'Bài làm đúng', hint: 'Em đã cộng đúng.' },
    action: 'Kiểm tra bài toán khác', next: /\/study\/camera\?/ },
];

for (const { route, title, action, next, ...response } of arithmeticOutcomes) {
  test(`Student submits a worksheet and can act on the ${route} result`, async ({ page, app }, testInfo) => {
    app.realStudent = true;
    const submission = { submissionId: 'worksheet-1', ...response };
    let imageReceived = false;
    app.responses.set('POST /student/submissions', async ({ route: requestRoute, json }) => {
      const request = requestRoute.request();
      const body = request.postDataBuffer();
      imageReceived = request.headers()['content-type']?.startsWith('multipart/form-data;') &&
        body?.includes(Buffer.from('name="image";')) && body?.includes(Buffer.from([0xff, 0xd8, 0xff]));
      await expect(page.getByRole('heading', { name: 'Đang gửi bài toán' })).toBeVisible();
      return json(submission, 201);
    });
    app.responses.set('GET /student/submissions/worksheet-1', ({ json }) => json(submission));
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    await page.goto(`${sites.portal.origin}/study/camera?mode=ARITHMETIC`);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click();
    await (await chooser).setFiles(fileURLToPath(new URL('../../backend/business-api/src/test/resources/fixtures/worksheet-addition.jpg', import.meta.url)));
    await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' }).click();
    await page.getByRole('button', { name: 'Tiếp tục xem lại' }).click();
    await page.getByRole('button', { name: 'Xác nhận cắt ảnh' }).click();
    await page.getByRole('button', { name: 'KIỂM TRA BÀI TOÁN' }).click();
    await expect(page).toHaveURL(new RegExp(`/study/results/${route}\\?`));
    expect(imageReceived).toBe(true);
    await expect(page.getByRole('heading', { name: title, level: 2 })).toBeInViewport();
    await expect(page.locator('[aria-live="polite"]').filter({ hasText: title })).toBeVisible();
    const nextAction = page.getByRole('button', { name: action, exact: true });
    await expect(nextAction).toBeInViewport();
    expect((await nextAction.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await testInfo.attach('Student worksheet result', { body: await page.screenshot(), contentType: 'image/png' });
    await nextAction.focus();
    await nextAction.press('Enter');
    await expect(page).toHaveURL(next);
    expect(app.requests.filter(request => request.method === 'POST' && request.path !== '/student/app-usage/heartbeat')
      .map(request => request.path)).toEqual(['/auth/login', '/student/submissions']);
  });
}

test('Portal retries opening the Student app after a connection failure', async ({ page, app }) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const profileEndpoint = '**/api/v1/me';
  await page.route(profileEndpoint, route => route.abort('internetdisconnected'));
  await page.goto(`${sites.portal.origin}/student`);
  await expect(page.getByRole('heading', { name: 'Chưa mở được bài học' })).toBeVisible();
  await page.unroute(profileEndpoint);
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/`);
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
});

test('Portal login enters the real Student bundle, navigates and survives a deep-link reload', async ({ page, app }) => {
  app.realStudent = true;
  await page.addInitScript(() => {
    if (location.pathname !== '/study/') return;
    window.studentSplashRendered = false;
    const observer = new MutationObserver(records => {
      if (records.some(record => Array.from(record.addedNodes).some(node =>
        node.textContent?.includes('Toán học thật dễ, thật vui!')))) window.studentSplashRendered = true;
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(`${sites.portal.origin}/study/`);
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.studentSplashRendered)).toBe(false);
  await page.reload();
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.studentSplashRendered)).toBe(false);
  const lessonNavigation = page.viewportSize().width >= 768 ? 'link' : 'tab';
  await page.getByRole(lessonNavigation, { name: 'Bài học', exact: true }).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/lessons`);
  await expect(page.getByRole('heading', { name: 'Toán lớp 5', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Toán lớp 5', exact: true })).toBeVisible();
  const originalViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(page.getByRole('button', { name: /^Chọn Lớp / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Mở bài:/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Chương 2: Số thập phân', exact: true }).click();
  await page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true }).click();
  await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).click();
  await page.getByRole('button', { name: 'Bài 1 · Cộng số thập phân', exact: true }).click();
  await page.getByRole('textbox', { name: 'Đáp án: Bài 1', exact: true }).fill('0');
  await page.getByRole('button', { name: 'Kiểm tra đáp án: Bài 1', exact: true }).click();
  await expect(page.getByText('Gợi ý cách giải', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize(originalViewport);
  await page.goto(`${sites.portal.origin}/study/quiz`);
  await expect(page.getByText('Câu đố của em', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Unmatched Route', { exact: true })).toHaveCount(0);
  expect(app.requests.some(request => request.path === '/student/quizzes')).toBe(true);
});

test('Student navigation reuses the verified profile and aligns the main tabs', async ({ page, app, isMobile }, testInfo) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await expect.poll(() => app.studentProfile?.gradeLevel).toBe(5);
  await expect(page.getByText(/^Lớp 5 · /).first()).toBeVisible();
  const initialReads = () => app.requests.filter(({ method, path }) => method === 'GET' && path === '/student/profile').length;
  expect(initialReads()).toBe(1);

  await page.evaluate(() => { window.studentNavigationProbe = true; });
  const nav = name => isMobile ? page.getByRole('tab', { name, exact: true })
    : page.getByRole('navigation', { name: 'Điều hướng học sinh' }).getByRole('link', { name, exact: true });
  const timings = [];
  const open = async (name, content) => {
    const start = await page.evaluate(() => performance.now());
    await nav(name).click();
    await expect(content).toBeVisible();
    timings.push({ name, milliseconds: Math.round(await page.evaluate(() => performance.now()) - start) });
  };
  const lessons = page.getByRole('heading', { name: 'Toán lớp 5', exact: true });
  await open('Bài học', lessons);
  await expect(page.getByText('Đang mở chương trình học của em…')).toBeHidden();
  const chapter = page.getByRole('button', { name: 'Chương 2: Số thập phân', exact: true });
  await chapter.click();
  const lesson = page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true });
  await expect(lesson).toBeVisible();
  const lessonHeader = page.getByRole('heading', { name: 'Bài học', exact: true });
  const lessonHeaderBox = isMobile ? await lessonHeader.boundingBox() : null;
  await open('Thành tích', page.getByRole('button', { name: 'Xem các bậc xếp hạng', exact: true }));
  await expect(page).toHaveURL(/\/study\/achievements\/?$/);
  const leaderboardHeading = page.getByRole('heading', { name: 'Bảng xếp hạng', exact: true })
    .and(page.locator(':not([inert] *)'));
  await expect(leaderboardHeading).toBeVisible();
  if (lessonHeaderBox) {
    const box = await page.getByRole('heading', { name: 'Thành tích', exact: true }).boundingBox();
    expect(Math.abs(box.y + box.height / 2 - lessonHeaderBox.y - lessonHeaderBox.height / 2)).toBeLessThan(2);
  }
  await open('Của em', page.getByRole('heading', { name: 'Kiểm thử STUDENT', exact: true }));
  if (lessonHeaderBox) {
    const box = await page.getByRole('heading', { name: 'Của em', exact: true }).boundingBox();
    expect(Math.abs(box.y + box.height / 2 - lessonHeaderBox.y - lessonHeaderBox.height / 2)).toBeLessThan(2);
  }
  if (!isMobile) {
    await open('Câu đố', page.getByRole('heading', { name: 'Câu đố của em', exact: true }));
    await open('Trò chơi', page.getByRole('heading', { name: 'Khu trò chơi toán học', exact: true }));
    await open('Bài đã lưu', page.getByRole('heading', { name: 'Sổ học tập', exact: true }));
  }
  await open('Trang chủ', page.getByRole('heading', { name: 'Tiện ích nhanh', exact: true }));
  await open('Bài học', lessons);
  await expect(lesson).toBeVisible();
  expect(await page.evaluate(() => window.studentNavigationProbe)).toBe(true);
  expect(initialReads()).toBe(1);
  await testInfo.attach('tab-navigation-timings', { body: JSON.stringify(timings), contentType: 'application/json' });
});

test('Home saved-work shortcut opens the correct notebook on desktop and scrolls to it on mobile', async ({ page, app, isMobile }) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const shortcut = page.getByRole('button', { name: 'Bài đã lưu. Xem lại bài làm của em', exact: true });
  if (!isMobile) {
    await shortcut.click();
    await expect(page).toHaveURL(`${sites.portal.origin}/study/saved`);
    await expect(page.getByRole('heading', { name: 'Sổ học tập', exact: true })).toBeVisible();
    return;
  }
  const saved = page.getByRole('button', { name: 'Bài đã lưu', exact: true });
  const heading = page.getByRole('heading', { name: 'Những bài học của em', exact: true });
  const profile = page.getByRole('tab', { name: 'Của em', exact: true });
  const home = page.getByRole('tab', { name: 'Trang chủ', exact: true });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await profile.tap();
    await page.getByRole('button', { name: 'Ghi chú', exact: true }).tap();
    await home.tap();
    await shortcut.tap();
    await expect(page).toHaveURL(`${sites.portal.origin}/study/profile`);
    await expect(saved).toHaveAttribute('aria-pressed', 'true');
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect.poll(() => saved.evaluate(element => {
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (parent.scrollTop > 0) return parent.scrollTop;
      }
      return 0;
    })).toBeGreaterThan(0);
    await home.tap();
  }
});

test('Của em keeps saved work and offers logout without opening account settings', async ({ page, app }) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const owner = Array.from('550e8400-e29b-41d4-a716-446655440000', char => char.codePointAt(0).toString(16)).join('_');
    const saved = JSON.stringify([{
      id: 'fixture-saved-lesson', timestamp: Date.now() - 1000, problemText: '17 + 25',
      workText: '42', reflection: 'Em nhớ cộng hàng đơn vị trước.', reviewedSteps: 3,
    }]);
    localStorage.setItem(`mathvision_lessons_${owner}`, saved);
    localStorage.setItem(`mathvision_lesson_notes_${owner}`, saved);
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.getByRole('tab', { name: 'Thành tích', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nhiệm vụ của em' })).toBeVisible();
  await expect(page.getByText(/Hoàn thành bài học/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('tab', { name: 'Của em', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeInViewport();
  await page.getByRole('button', { name: 'Ghi chú', exact: true }).click();
  await expect(page.getByText('Em nhớ cộng hàng đơn vị trước.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Trang cá nhân của em', exact: true }).and(page.locator(':not([inert], [inert] *)')).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/account`);
  await expect(page.getByRole('heading', { name: 'Hồ sơ của em', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/profile`);
  const logout = page.getByRole('button', { name: 'Đăng xuất', exact: true });
  await logout.click();
  const confirmation = page.getByTestId('confirmation-sheet-panel');
  const cancel = page.getByRole('button', { name: 'Ở lại', exact: true });
  const confirm = page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true });
  await expect(confirmation).toBeInViewport();
  await expect(cancel).toBeInViewport();
  await expect(confirm).toBeInViewport();
  await cancel.click();
  await expect(logout).toBeFocused();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/profile`);
  expect(app.requests.filter(({ path }) => path === '/auth/logout')).toHaveLength(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await logout.click();
  await expect(confirmation).toBeInViewport({ ratio: 1 });
  expect(await confirmation.evaluate(panel => panel.offsetWidth)).toBeLessThanOrEqual(420);
  const [cancelBox, confirmBox] = await Promise.all([cancel.boundingBox(), confirm.boundingBox()]);
  expect(cancelBox.y).toBeCloseTo(confirmBox.y, 0);
  expect(cancelBox.x + cancelBox.width).toBeLessThan(confirmBox.x);
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  await expect(logout).toBeFocused();
  expect(app.requests.filter(({ path }) => path === '/auth/logout')).toHaveLength(0);

  await logout.click();
  const logoutNavigations = [];
  const logoutLocations = [];
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) logoutLocations.push(new URL(frame.url()).pathname);
  });
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      logoutNavigations.push(new URL(request.url()).pathname);
    }
  });
  const revocation = Promise.withResolvers();
  await page.route('**/api/v1/auth/logout', async route => {
    await revocation.promise;
    await route.fallback();
  });
  try {
    await confirm.click();
    await expect(page.getByRole('status').getByText('Đang đăng xuất…')).toBeVisible();
    await expect(confirmation).toBeHidden();
    await expect(logout).toBeHidden();
    expect(logoutNavigations).toEqual([]);
    expect(logoutLocations).toEqual([]);
  } finally {
    revocation.resolve();
  }
  await expect(page).toHaveURL(`${sites.portal.origin}/`);
  await expect(page.getByRole('heading', { level: 1, name: /học toán từng bước/ })).toBeVisible();
  expect(logoutNavigations).toEqual(['/']);
  expect([...new Set(logoutLocations)]).toEqual(['/']);
  await expect.poll(() => app.requests.filter(({ path }) => path === '/auth/logout').length).toBe(1);
  await page.goBack();
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('portal_access_token'))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem('portal_refresh_token'))).toBeNull();
  await page.goto(`${sites.portal.origin}/study/profile`);
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
});

test('Avatar account page edits name beside the header, uploads through the avatar, and validates password change', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const workspaceAvatar = page.getByRole('link', { name: 'Mở trang Của em', exact: true });
  const desktop = page.viewportSize().width >= 768;
  if (desktop) await workspaceAvatar.click();
  await page.getByRole('button', { name: desktop ? 'Chỉnh sửa hồ sơ' : 'Trang cá nhân của em', exact: true }).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/account`);
  await expect(page.getByRole('textbox', { name: 'Tên hiển thị', exact: true })).toHaveCount(0);
  await expect(page.getByText('Ảnh và tên hiển thị của em', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Góc học tập', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Chọn ảnh từ thiết bị', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Chọn hình / })).toHaveCount(0);
  await page.getByRole('button', { name: 'Đổi tên hiển thị', exact: true }).click();
  await page.getByRole('textbox', { name: 'Tên hiển thị', exact: true }).fill('Sao Thông Minh');
  await page.getByRole('button', { name: 'Lưu tên', exact: true }).click();
  await expect(page.getByText('Đã lưu hồ sơ của em.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sao Thông Minh', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thay ảnh đại diện', exact: true }).focus();
  await expect(page.getByTestId('avatar-change-overlay')).toHaveCSS('opacity', '1');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Thay ảnh đại diện', exact: true }).click();
  await (await chooser).setFiles(fileURLToPath(new URL('../../apps/student-mobile/assets/illustrations/student-avatar.png', import.meta.url)));
  await expect(page.getByText('Đã cập nhật ảnh đại diện.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thay ảnh đại diện', exact: true }).locator('img[src^="data:image/"]')).toBeVisible();
  if (desktop) {
    const currentPhoto = workspaceAvatar.locator('img[src^="data:image/"]');
    await expect(currentPhoto).toBeVisible();
    await expect.poll(() => currentPhoto.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  }
  await page.reload();
  await expect.poll(() => page.locator('img[src^="data:image/"]').count()).toBeGreaterThan(0);
  await testInfo.attach('Account settings with selected photo', { body: await page.screenshot({ path: testInfo.outputPath('account-settings.png') }), contentType: 'image/png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await page.getByRole('switch', { name: 'Tham gia bảng xếp hạng', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByText('Đã lưu hồ sơ của em.', { exact: true })).toBeVisible();
  await page.reload();
  await expect.poll(() => page.locator('img[src^="data:image/"]').count()).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('incorrect-password');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('NewPassword-123');
  await page.getByLabel('Nhập lại mật khẩu mới', { exact: true }).fill('different-password');
  await page.getByRole('button', { name: 'Cập nhật mật khẩu', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Hai lần nhập mật khẩu mới chưa giống nhau.');
  expect(app.requests.filter(request => request.path === '/student/profile/password')).toHaveLength(0);
  await page.getByLabel('Nhập lại mật khẩu mới', { exact: true }).fill('NewPassword-123');
  await page.getByLabel('Nhập lại mật khẩu mới', { exact: true }).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Mật khẩu hiện tại chưa đúng. Em kiểm tra lại nhé.');
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('CurrentPassword-123');
  await page.getByRole('button', { name: 'Cập nhật mật khẩu', exact: true }).click();
  await expect(page.getByText('Đã đổi mật khẩu. Các phiên đăng nhập khác đã kết thúc.', { exact: true })).toBeVisible();
  if (desktop) {
    await workspaceAvatar.click();
    await expect(page).toHaveURL(`${sites.portal.origin}/study/profile`);
  } else {
    await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
    await expect(page).toHaveURL(`${sites.portal.origin}/study/profile`);
    await expect(page.getByRole('button', { name: 'Góc phụ huynh', exact: true })).toBeVisible();
  }
});

test('A photo picker opened in an old session cannot upload into a new session', async ({ page, app }) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const workspaceAvatar = page.getByRole('link', { name: 'Mở trang Của em', exact: true });
  const desktop = page.viewportSize().width >= 768;
  if (desktop) await workspaceAvatar.click();
  await page.getByRole('button', { name: desktop ? 'Chỉnh sửa hồ sơ' : 'Trang cá nhân của em', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Thay ảnh đại diện', exact: true }).click();
  const selected = await chooser;
  await page.evaluate(() => window.localStorage.setItem('mvk_portal_web_session', crypto.randomUUID()));
  await selected.setFiles(fileURLToPath(new URL('../../apps/student-mobile/assets/illustrations/student-avatar.png', import.meta.url)));
  await expect(page.getByRole('alertdialog', { name: 'Chưa đổi được ảnh đại diện' })).toContainText('Chưa cập nhật được ảnh. Em kiểm tra ảnh và kết nối rồi thử lại nhé.');
  expect(app.requests.filter(request => request.path === '/student/profile/photo')).toHaveLength(0);
});

test('anonymous Student deep link returns to login and missing bundles return 404', async ({ page, app }) => {
  app.realStudent = true;
  await page.goto(`${sites.portal.origin}/study/login`);
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator('.oly-grid-paper')).toHaveCount(0);
  }
  await page.goto(`${sites.portal.origin}/study/quiz`);
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  const missing = await page.request.get(`http://127.0.0.1:${studentPort}/study/_expo/static/js/web/missing.js`);
  expect(missing.status()).toBe(404);
});

for (const reducedMotion of ['reduce', 'no-preference']) test(`Student quiz starts, shows feedback and completes with motion preference ${reducedMotion}`, async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await page.emulateMedia({ reducedMotion });
  await page.addInitScript(() => {
    const reward = '[aria-label="3 sao"]';
    window.quizRewardWasDimmed = false;
    window.quizBurst = null;
    new MutationObserver(() => {
      const element = document.querySelector(reward);
      if (element && Number(getComputedStyle(element).opacity) < 1) window.quizRewardWasDimmed = true;
      const burst = document.querySelector('[data-testid="quiz-success-celebration"]');
      if (burst && !window.quizBurst) {
        window.quizBurst = { tone: burst.getAttribute('data-tone'), pointerEvents: getComputedStyle(burst).pointerEvents };
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
  });
  const id = 'notebook-fixture';
  const path = `/student/quizzes/${id}`;
  const now = new Date().toISOString();
  let quiz = {
    quizId: id, sourceType: 'LESSON', sourceId: 'fixture', topicCode: 'ADD', topicName: 'Phép cộng',
    skillCode: 'ADD', gradeLevel: 3, taxonomyVersion: '1', verificationStatus: 'VERIFIED', confidencePercent: 100,
    questionText: 'Tính 17 + 25', unit: '', answerFormat: 'INTEGER', status: 'READY',
    createdAt: now, startedAt: null, completedAt: null, serverNow: now, elapsedMillis: 0,
    stars: 0, wrongAttempts: 0, solutionViewed: false, completedWithSolution: false, canRevealSolution: false,
    attempts: [], explanationText: null, correctAnswer: null, timerRunning: false,
  };
  app.responses.set(`GET ${path}`, ({ json }) => json(quiz));
  app.responses.set(`POST ${path}/start`, ({ json }) => {
    quiz = { ...quiz, status: 'IN_PROGRESS', startedAt: now, timerRunning: true };
    return json(quiz);
  });
  app.responses.set(`POST ${path}/activity`, ({ json }) => json(quiz));
  // The browser can prefetch narration as soon as a quiz starts. This scenario covers text feedback.
  app.responses.set(`POST ${path}/narration`, ({ reject }) => reject(422));
  let firstRequestId;
  let firstAttempt;
  app.responses.set(`POST ${path}/submit`, ({ json, body }) => {
    expect(body.requestId).toEqual(expect.any(String));
    if (body.requestId === firstRequestId) {
      expect(body.answer).toBe('41');
      return json({ quiz, attempt: firstAttempt });
    }
    expect(body.answer).toBe(quiz.attempts.length ? '42' : '41');
    const correct = body.answer === '42';
    const attempt = { number: quiz.attempts.length + 1, answer: body.answer, correct, submittedAt: now, elapsedMillis: 1000 };
    quiz = { ...quiz, attempts: [...quiz.attempts, attempt], wrongAttempts: correct ? 1 : quiz.wrongAttempts + 1,
      ...(correct ? { status: 'COMPLETED', completedAt: now, timerRunning: false, stars: 3 } : {}) };
    if (!correct) {
      firstRequestId = body.requestId;
      firstAttempt = attempt;
      return json({}, 503);
    }
    return json({ quiz, attempt });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/quiz/${id}`);
  await page.getByRole('button', { name: 'Bắt đầu thử thách' }).click();
  const answer = page.getByRole('textbox', { name: 'Đáp án của em' });
  await answer.fill('41');
  await page.reload();
  await expect(answer).toHaveValue('41');
  expect(app.requests.filter(request => request.path === `${path}/submit`)).toHaveLength(0);
  const submit = page.getByRole('button', { name: 'Hoàn thành', exact: true });
  const buttonOffset = (await submit.boundingBox()).y - (await answer.boundingBox()).y;
  await submit.click();
  await expect(page.getByRole('alertdialog', { name: 'Chưa xác nhận được đáp án' })).toBeVisible();
  await page.reload();
  await expect(answer).toHaveValue('41');
  await submit.click();
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Chưa đúng rồi, nhưng em thử kiểm tra lại nhé!' })).toBeVisible();
  await expect(page.getByTestId('quiz-success-celebration')).toHaveCount(0);
  // Measure the layout after the button's decorative transform has settled.
  await submit.evaluate(button => Promise.allSettled(button.getAnimations().map(animation => animation.finished)));
  const nextOffset = (await submit.boundingBox()).y - (await answer.boundingBox()).y;
  expect(Math.abs(nextOffset - buttonOffset)).toBeLessThan(2);
  await testInfo.attach('Student quiz fixture feedback', { body: await page.screenshot(), contentType: 'image/png' });
  await answer.fill('42');
  await page.getByRole('button', { name: 'Hoàn thành', exact: true }).click();
  await expect(page.getByText('Em đã hoàn thành rồi!', { exact: true })).toBeVisible();
  const burst = page.getByTestId('quiz-success-celebration');
  await expect.poll(() => page.evaluate(() => window.quizBurst)).toEqual(
    reducedMotion === 'no-preference' ? { tone: 'gold', pointerEvents: 'none' } : null,
  );
  await expect(burst).toHaveCount(0);
  const reward = page.getByLabel('3 sao', { exact: true });
  await expect(reward).toBeVisible();
  await expect(reward).toHaveCSS('opacity', '1');
  expect(await page.evaluate(() => window.quizRewardWasDimmed)).toBe(false);
  await testInfo.attach('Student quiz fixture completed', { body: await page.screenshot(), contentType: 'image/png' });
  await page.reload();
  await expect(page.getByText('Em đã hoàn thành rồi!', { exact: true })).toBeVisible();
  await expect(burst).toHaveCount(0);
  expect(await page.evaluate(() => window.quizBurst)).toBeNull();
});

test('Student Web forwards its old login route to the shared form', async ({ page, app }) => {
  app.realStudent = true;
  await page.goto(`${sites.portal.origin}/study/login`);
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute('type', 'password');
});

test('recommended lesson cards truncate long titles and keep their full accessible labels', async ({ page, app, isMobile }, testInfo) => {
  test.skip(isMobile, 'The three-card row is a desktop layout.');
  app.realStudent = true;
  await page.setViewportSize({ width: 1024, height: 768 });
  await login(page, 'STUDENT');
  await expect.poll(() => app.studentProfile?.gradeLevel).toBe(5);
  app.studentProfile.gradeLevel = 2;
  await page.reload();
  const card = page.getByRole('button', { name: 'Học bài Số học sinh nam lớp 2A', exact: true });
  const title = card.getByText('Số học sinh nam lớp 2A', { exact: true });
  await expect(title).toHaveCSS('text-overflow', 'ellipsis');
  await expect.poll(() => title.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await card.locator('..').screenshot({ path: testInfo.outputPath('recommendations-desktop.png') });
  await card.click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/lessons?lesson=grade-2-number-100-more-less`);
  await expect(page.getByRole('button', { name: 'Mở bài: Bài toán nhiều hơn và ít hơn', exact: true }))
    .toHaveAttribute('aria-expanded', 'true');
});

test('learning journey and private achievements show avatar and paginate the complete star history', async ({ page, app, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const suffix = isMobile ? 'mobile' : 'desktop';
  const base = sites.portal.origin + '/study/';
  app.realStudent = true;
  await login(page, 'STUDENT');
  const journey = page.getByTestId('learning-journey');
  await expect(journey.getByRole('button')).toHaveCount(4);
  const trees = journey.locator('img');
  await expect(trees).toHaveCount(isMobile ? 0 : 9);
  await expect.poll(() => trees.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
  await journey.screenshot({ path: testInfo.outputPath(`journey-${suffix}.png`) });

  const photo = 'data:image/png;base64,' + readFileSync(new URL('../../apps/student-mobile/assets/illustrations/student-avatar.png', import.meta.url)).toString('base64');
  const profile = { ...app.studentProfile, displayName: 'Bạn nhỏ yêu Toán', avatar: 'leaf', avatarPhoto: photo, leaderboardVisible: true, leaderboardNameHidden: false, stars: 24 };
  const rank = profile.rank;
  const history = Array.from({ length: 24 }, (_, index) => ({
    source: ['QUIZ', 'LESSON', 'GAME'][index % 3],
    completedAt: new Date(Date.UTC(2026, 10, 24 - index, 5)).toISOString(),
    stars: 1,
  }));
  profile.history = history.slice(0, 20);
  await page.route('**/api/v1/student/star-history*', async route => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get('page'));
    await route.fulfill({ json: { entries: history.slice((pageNumber - 1) * 10, pageNumber * 10), page: pageNumber, totalPages: 3 } });
  });
  await page.route('**/api/v1/student/profile', async route => route.fulfill({ json: profile }));
  await page.route('**/api/v1/student/leaderboard*', async route => route.fulfill({ json: { ownPosition: 1, gradeLevel: null, entries: [
    { self: true, position: 1, alias: profile.displayName, avatar: 'star', avatarPhoto: photo, stars: 24, rank },
    { self: false, position: 2, alias: 'Bé chăm học', avatar: 'rocket', stars: 8, rank },
  ] } }));
  await page.goto(base + 'achievements');
  if (isMobile) {
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await page.goto(base);
    await expect(journey.getByRole('button')).toHaveCount(4);
    await expect(trees).toHaveCount(0);
    await page.setViewportSize(viewport);
    await page.goto(base + 'achievements');
  }
  const localPhoto = '[src^="data:image/png;base64,"]';
  const rankCard = page.getByTestId('achievement-rank-card');
  const headerAvatar = isMobile
    ? page.getByRole('button', { name: 'Trang cá nhân của em', exact: true })
    : page.getByRole('link', { name: 'Mở trang Của em', exact: true });
  await expect(rankCard).not.toContainText(profile.displayName);
  await expect(rankCard.locator(localPhoto)).toHaveCount(0);
  await expect(headerAvatar.locator(localPhoto)).toBeVisible();
  const rows = page.getByTestId('leaderboard-entry');
  await expect(rows.first()).toContainText(profile.publicAlias);
  await expect(rows.first().locator(localPhoto)).toHaveCount(0);
  await expect(rows.last().locator(localPhoto)).toHaveCount(0);
  if (isMobile) {
    await rows.first().scrollIntoViewIfNeeded();
  }
  await page.screenshot({ path: testInfo.outputPath(`achievements-${suffix}.png`) });
  const card = page.getByTestId('achievement-star-history');
  const awards = card.getByTestId('star-history-entry');
  await expect(awards).toHaveCount(3);
  await expect(awards.first()).toContainText('12:00 · 24/11/2026');
  await card.screenshot({ path: testInfo.outputPath(`history-preview-${suffix}.png`) });
  await card.getByRole('button', { name: 'Xem thêm lịch sử nhận sao' }).click();
  await expect(awards).toHaveCount(10);
  const next = card.getByRole('button', { name: 'Trang lịch sử sau' });
  const previous = card.getByRole('button', { name: 'Trang lịch sử trước' });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(card.getByText('Trang 2/3')).toBeVisible();
  await next.click();
  await expect(card.getByText('Trang 3/3')).toBeVisible();
  await expect(awards).toHaveCount(4);
  await expect(awards.last()).toContainText('12:00 · 1/11/2026');
  await expect(next).toBeDisabled();
  await card.screenshot({ path: testInfo.outputPath(`history-last-page-${suffix}.png`) });
  await previous.click();
  await expect(card.getByText('Trang 2/3')).toBeVisible();
  await card.getByRole('button', { name: 'Thu gọn lịch sử nhận sao' }).click();
  await expect(awards).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  profile.leaderboardVisible = false;
  await page.reload();
  await expect(headerAvatar.locator(localPhoto)).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator(localPhoto)).toHaveCount(0);
});

test('student sees only a ranking alias after editing profile privacy and can open all six games at 320 px', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  const rank = { name: 'Thách Đấu', masterStars: 127, progress: 0, goal: 0, scheme: 2 };
  let profile = {
    displayName: 'Bạn nhỏ yêu toán', gradeLevel: 5, joinedAt: null, classrooms: [{ id: 'class-5a', name: 'Lớp 5A' }],
    avatar: 'star', leaderboardVisible: true, leaderboardNameHidden: true, leaderboardPhotoVisible: false,
    publicAlias: 'Sư Tử', selectedTitle: null, privacyRevision: randomUUID(),
    stars: 214, rank, highestRank: rank.name, position: null,
    stats: { lessons: 1, quizzes: 0, games: 0, days: 1, week: 1, month: 1, today: 1, streak: 1 },
    titles: [], history: [],
  };
  const entries = Array.from({ length: 12 }, (_, index) => ({
    position: index + 1, alias: `Bạn Sao ${index + 1}`, gradeLevel: 5, avatar: 'star', stars: 200 - index, rank, self: index === 0,
  }));
  entries.push({ position: 1, alias: 'Bạn Khác Khối', gradeLevel: 4, avatar: 'moon', stars: 300, rank, self: false });
  await page.route('**/api/v1/student/profile', async route => {
    if (route.request().method() === 'PUT') profile = { ...profile, ...route.request().postDataJSON() };
    await route.fulfill({ json: profile });
  });
  await page.route('**/api/v1/student/leaderboard*', async route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.has('classroom')).toBe(false);
    expect(params.get('allGrades')).toBe('true');
    const page = Number(params.get('page'));
    expect(params.get('pageSize')).toBe('3');
    const globalEntries = entries.toSorted((a, b) => b.stars - a.stars).map(({ gradeLevel, ...entry }, index) => ({
      ...entry, position: index + 1, alias: entry.self ? profile.publicAlias : entry.alias,
    }));
    await route.fulfill({ json: { entries: globalEntries.slice((page - 1) * 3, page * 3), ownPosition: 2,
      ownEntry: globalEntries.find(entry => entry.self),
      gradeLevel: null, page, totalPages: 5 } });
  });
  app.responses.set('GET /student/rank-milestones', ({ json }) => json([
    { name: 'Đồng', stars: 0, top: null, scheme: 2 },
    { name: 'Huyền Thoại', stars: 162, top: 200, scheme: 2 },
  ]));
  await page.setViewportSize({ width: 320, height: 660 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/account`);
  await page.getByRole('button', { name: 'Đổi tên hiển thị', exact: true }).click();
  await page.getByRole('textbox', { name: 'Tên hiển thị' }).fill('Bạn nhỏ thích tính nhẩm');
  await page.getByRole('button', { name: 'Lưu tên', exact: true }).click();
  await page.getByRole('switch', { name: 'Hiện tên trên bảng xếp hạng', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bạn nhỏ thích tính nhẩm' })).toBeVisible();
  await expect.poll(() => profile.leaderboardNameHidden).toBe(false);
  await testInfo.attach('Profile and rank at 320 px', { body: await page.screenshot(), contentType: 'image/png' });
  await page.goto(`${sites.portal.origin}/study/achievements`);
  await expect(page.getByText('Đạt Top 200 toàn hệ thống để lên Huyền Thoại.')).toBeVisible();
  await page.getByRole('button', { name: 'Xem các bậc xếp hạng' }).click();
  await expect(page.getByText('Từ 162 sao và thuộc Top 200 toàn hệ thống')).toBeVisible();
  await testInfo.attach('Rank milestones at 320 px', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Đóng Các bậc xếp hạng' }).click();
  const board = page.getByRole('heading', { name: 'Bảng xếp hạng', exact: true });
  await board.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('leaderboard-entry').getByText('Sư Tử', { exact: true })).toBeVisible();
  await expect(page.getByTestId('leaderboard-entry').getByText('Bạn nhỏ thích tính nhẩm', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Bạn Khác Khối', { exact: true })).toBeVisible();
  await expect(page.getByTestId('student-leaderboard').getByRole('button', { name: /^(Toàn trường|Khối)/ })).toHaveCount(0);
  await expect(page.getByText('Bạn Sao 2', { exact: true })).toBeVisible();
  await expect(page.getByText('Bạn Sao 3', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Trang xếp hạng sau' }).click();
  await expect(page.getByText('Bạn Sao 5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Trang xếp hạng sau' }).click();
  await expect(page.getByTestId('leaderboard-entry')).toHaveCount(3);
  await expect(page.getByText('Bạn Sao 8', { exact: true })).toBeVisible();
  await expect(page.getByTestId('leaderboard-own-entry').getByText('Sư Tử', { exact: true })).toBeVisible();
  await testInfo.attach('Global leaderboard at 320 px', { body: await page.screenshot(), contentType: 'image/png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto(`${sites.portal.origin}/study/account`);
  await page.getByRole('switch', { name: 'Hiện tên trên bảng xếp hạng', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByText('Đã lưu hồ sơ của em.', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/achievements`);
  await expect(page.getByTestId('leaderboard-own-entry').getByText('Sư Tử', { exact: true })).toBeVisible();
  await expect(page.getByTestId('leaderboard-entry').getByText('Bạn nhỏ thích tính nhẩm', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Của em', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Trò chơi rèn luyện cho em' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Trò chơi', exact: true }).click();
  await expect(page.getByTestId('game-star-quest')).toBeVisible();
  const cards = page.getByTestId(/^training-card-/);
  await expect(cards).toHaveCount(5);
  const covers = page.locator('img[src*="illustrations/games/"]');
  await expect(covers).toHaveCount(6);
  for (const cover of await covers.all()) await cover.scrollIntoViewIfNeeded();
  await expect.poll(() => covers.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0
    && Math.abs(image.naturalWidth / image.naturalHeight - 16 / 9) < 0.01))).toBe(true);
  await expect(page.getByRole('button', { name: /^Mở thử thách tính sao/ })).toHaveCount(0);
  await expect(cards.getByText(/^Toán lớp |^Giải 5 câu để có cơ hội nhận sao/)).toHaveCount(0);
  await expect(cards.getByText('Toán theo lớp · Đếm bước · Tư duy chiến thuật', { exact: true })).toHaveCount(0);
  for (const card of await cards.all()) {
    const box = await card.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await testInfo.attach('Game covers at 320 px', { body: await page.screenshot({ path: testInfo.outputPath('student-game-covers.png'), fullPage: true }), contentType: 'image/png' });
  await page.getByTestId('game-star-quest').click();
  await expect(page.getByTestId('quest-workspace').getByRole('heading', { name: 'Đường đua sao', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu đường đua', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Quay lại danh sách trò chơi' }).click();
  await expect(page.getByTestId('game-star-quest')).toBeVisible();
});

test('race challenge recovers a lost answer response and explains the reward limit', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  const id = 'race-fixture';
  let answered = 0;
  let retried = false;
  const payload = () => ({ id, question: answered, prompt: answered < 5 ? '3 × 4' : null,
    correct: answered, length: 5, completed: answered === 5, stars: 0, rewardStatus: answered === 5 ? 'GAME_LIMIT' : null });
  await page.route('**/api/v1/student/game-runs?mode=RACE_TO_FINISH', async route => {
    expect(route.request().method()).toBe('POST');
    await route.fulfill({ json: payload() });
  });
  await page.route('**/api/v1/student/game-runs/race-fixture/answers', async route => {
    const { question, answer } = route.request().postDataJSON();
    expect(answer).toBe(12);
    if (question === 0 && answered === 1) retried = true;
    else {
      expect(question).toBe(answered);
      answered++;
      if (answered === 1) return route.abort('connectionreset');
    }
    await route.fulfill({ json: payload() });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/arithmetic-quest?mode=race-to-finish`);
  await page.getByRole('button', { name: 'Bắt đầu hoặc học tiếp' }).click();
  const input = page.getByRole('textbox', { name: 'Đáp án' });
  const submit = page.getByRole('button', { name: 'Gửi đáp án', exact: true });
  await input.fill('12');
  await submit.click();
  await expect(input).not.toBeEditable();
  await page.getByRole('button', { name: 'Gửi lại đáp án', exact: true }).click();
  await expect(page.getByText('Chặng 2/5 · 1 câu đúng', { exact: true })).toBeVisible();
  expect(retried).toBe(true);
  for (let i = 1; i < 5; i++) {
    await input.fill('12');
    await submit.click();
    if (i < 4) await expect(page.getByText(`Chặng ${i + 2}/5 · ${i + 1} câu đúng`, { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Hôm nay em đã nhận đủ sao từ các trò chơi. Ngày mai em có thể nhận thêm.')).toBeVisible();
  await testInfo.attach('Race challenge reward limit', { body: await page.screenshot(), contentType: 'image/png' });
});

test('all five games load their artwork and keep desktop navigation during gameplay', async ({ page, app, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  app.realStudent = true;
  // This test changes the viewport itself. The orientation test covers the
  // fullscreen request, which can prevent Chromium from resizing the window.
  await page.addInitScript(() => {
    HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Resize-controlled viewport'); };
  });
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && /\/study\/(?:assets|_expo)\//.test(response.url())) {
      failures.push(`${response.status()} ${new URL(response.url()).pathname}`);
    }
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const viewport = page.viewportSize();
  for (const [game, start] of [
    ['race-to-finish', 'start-race-button'],
    ['terrain-racing', null],
    ['energy-defense', null],
    ['planet-rescue', 'rescue-start'],
    ['block-island', null],
  ]) {
    if (viewport.height > viewport.width) {
      await page.setViewportSize(game === 'race-to-finish'
        ? { width: viewport.height, height: viewport.width } : viewport);
    }
    await page.goto(`${sites.portal.origin}/study/games/${game}`);
    await expect(page.getByTestId(`training-player-${game}`)).toBeVisible();
    await expectTrainingGameReady(page,game);
    if (start) {
      await expect(page.getByTestId(start)).toBeEnabled();
      await page.getByTestId(start).click();
      await expect(page.getByTestId(start)).toHaveCount(0);
    } else if (game === 'energy-defense') {
      await page.getByRole('button', { name: 'BẮT ĐẦU', exact: true }).click();
      await expect(page.getByTestId('energy-wave-count')).toBeVisible();
    } else if (game === 'block-island') {
      await page.getByRole('button', { name: 'Bắt đầu hành trình mới', exact: true }).click();
      await page.getByRole('button', { name: 'Xác nhận bắt đầu', exact: true }).click();
      await expect(page.getByTestId('island-material-items')).toBeVisible();
    } else {
      await expect(page.getByTestId('supercar-question')).toBeVisible({ timeout: 15000 });
    }
    await expect.poll(() => page.locator('img').evaluateAll(images =>
      images.filter(image => image.currentSrc && (!image.complete || image.naturalWidth === 0)).length,
    )).toBe(0);
    expect(failures).toEqual([]);
    const navigation = page.getByRole('navigation', { name: 'Điều hướng học sinh' });
    if (isMobile) await expect(navigation).toHaveCount(0);
    else {
      await expect(navigation.getByRole('link', { name: 'Trò chơi' })).toHaveAttribute('aria-current', 'page');
      await expect(navigation).toBeVisible();
    }
    await testInfo.attach(`${game} gameplay`, {
      body: await page.screenshot({ path: testInfo.outputPath(`${game}.png`) }), contentType: 'image/png',
    });
  }
});

test('each game opens with its own mobile display policy', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'The web orientation request is for touch devices.');
  app.realStudent = true;
  await page.addInitScript(() => {
    const calls = [];
    window.gameDisplayCalls = calls;
    let fullscreen = null;
    Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreen });
    HTMLElement.prototype.requestFullscreen = async function () { fullscreen = this; calls.push('fullscreen'); };
    document.exitFullscreen = async () => { fullscreen = null; calls.push('exit'); };
    screen.orientation.lock = async direction => { calls.push(direction); };
    screen.orientation.unlock = () => { calls.push('unlock'); };
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();

  for (const [game, selector, direction] of [
    ['race-to-finish', '[data-testid="race-setup-exit"]', 'landscape'],
    ['terrain-racing', '[data-testid^="supercar-state-"]', 'portrait'],
    ['energy-defense', '[data-testid="energy-mode-selection"]', 'portrait'],
    ['planet-rescue', '[data-testid="rescue-mode-select"]', null],
    ['block-island', '[data-testid="island-intro"]', null],
  ]) {
    await page.goto(`${sites.portal.origin}/study/games`);
    await page.getByTestId(`training-play-${game}`).click();
    await expect.poll(() => page.evaluate(() => window.gameDisplayCalls)).toEqual(direction ? ['fullscreen', direction] : []);
    await expect(page.getByRole('button', { name: 'Mở trò chơi toàn màn hình và xoay ngang' })).toHaveCount(direction === 'landscape' ? 1 : 0);
    if (game === 'race-to-finish') {
      const viewport = page.viewportSize();
      await expect(page.locator(selector)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Về danh sách trò chơi' })).toBeVisible();
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expectTrainingGameReady(page,game);
      await expect(page.locator(selector)).toBeVisible();
      await page.setViewportSize(viewport);
      await expect(page.locator(selector)).toBeHidden();
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expectTrainingGameReady(page,game);
      await page.getByRole('button', { name: 'Tiếp tục chơi', exact: true }).click();
      await page.locator(selector).click();
      await expect(page.getByTestId(`training-play-${game}`)).toBeVisible();
      expect(await page.evaluate(() => window.gameDisplayCalls.slice(-2))).toEqual(['exit', 'unlock']);
      await page.setViewportSize(viewport);
    } else {
      await expectTrainingGameReady(page,game);
      await expect(page.locator(selector)).toBeVisible();
    }
  }
});

test('camera denial leaves the gallery available and sends the selected image to privacy review', async ({ page, app }) => {
  app.realStudent = true;
  await page.addInitScript(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = options => options.name === 'camera' ? Promise.resolve({ state: 'denied' }) : query(options);
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Camera denied', 'NotAllowedError'));
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera`);
  await expect(page.getByText(/Chưa mở được máy ảnh/)).toBeVisible();
  if (page.viewportSize().width < 780) {
    await expect(page.getByRole('button', { name: 'Chụp ảnh bài toán' })).toBeDisabled();
  } else {
    await expect(page.getByRole('button', { name: 'Thử mở lại máy ảnh' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chụp ảnh bài toán' })).toHaveCount(0);
  }
  await expect(page.getByRole('button', { name: 'Chụp bằng máy ảnh điện thoại' })).toHaveCount(0);
  const recovery = page.getByRole('alertdialog', { name: 'Chưa mở được máy ảnh' });
  const gallery = await recovery.isVisible() ? recovery.getByRole('button', { name: 'Dùng ảnh trong thư viện' })
    : page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true });
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), gallery.click()]);
  expect(await picker.element().getAttribute('capture')).toBeNull();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 160;
    return canvas.toDataURL().split(',')[1];
  });
  await picker.setFiles({ name: 'synthetic-math.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page).toHaveURL(`${sites.portal.origin}/study/privacy`);
  await expect(page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư')).toBeVisible();
});

test('camera permission, live preview and shutter work with a simulated video stream', async ({ page, app }) => {
  app.realStudent = true;
  await page.addInitScript(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = options => options.name === 'camera' ? Promise.resolve({ state: 'prompt' }) : query(options);
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#c4ddff';
      ctx.fillRect(0, 0, 320, 240);
      return canvas.captureStream(15);
    };
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera`);
  await expect(page.getByRole('button', { name: 'Chụp bằng máy ảnh điện thoại' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cho phép mở máy ảnh' }).click();
  const shutter = page.getByRole('button', { name: 'Chụp ảnh bài toán' });
  await expect(shutter).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Chụp bằng máy ảnh điện thoại' })).toHaveCount(0);
  await shutter.click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/privacy`);
  await expect(page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư')).toBeVisible();
});

test('Student calculator omits mixed-number controls and preserves fractions and exact unit conversion', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  // Complete the Portal -> Student handoff before starting another navigation.
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  // Calculator is independent of lesson generation; open it without a source draft.
  await page.goto(`${sites.portal.origin}/study/learning/math-guide`);
  await page.getByRole('button', { name: 'Mở máy tính bỏ túi', exact: true }).click();
  const expression = page.getByRole('textbox', { name: 'Phép tính', exact: true });
  await expression.fill('2+3');
  await page.getByRole('button', { name: 'Tính kết quả', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xem cách tính', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nhập hỗn số', exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /hỗn số/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nhập phân số', exact: true })).toBeVisible();
  await expression.fill('1/3+2/5');
  await page.getByRole('button', { name: 'Tính kết quả', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xem cách tính', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Đổi đơn vị', exact: true }).click();
  await page.getByRole('textbox', { name: 'Số đo cần đổi', exact: true }).fill('15');
  await page.getByRole('button', { name: 'Thêm số đo', exact: true }).click();
  await page.getByRole('textbox', { name: 'Số đo thêm', exact: true }).fill('25');
  await page.getByRole('button', { name: 'Đơn vị đích: cm', exact: true }).click();
  await page.getByRole('button', { name: 'Chọn m', exact: true }).click();
  await page.getByRole('button', { name: 'Đổi đơn vị ngay', exact: true }).click();
  await expect(page.getByText('15,25 m', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Đổi diện tích', exact: true }).click();
  await page.getByRole('textbox', { name: 'Số đo cần đổi', exact: true }).fill('2');
  await page.getByRole('button', { name: 'Đổi đơn vị ngay', exact: true }).click();
  await expect(page.getByText('200 dm²', { exact: true })).toBeVisible();
  await testInfo.attach('calculator-unit-conversion', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Tính toán', exact: true }).click();
  await expect(expression).toHaveValue('1/3+2/5');
  await page.getByRole('button', { name: 'Đóng máy tính', exact: true }).click();
  await expect(expression).toHaveCount(0);
});

for (const viewport of [{ width: 360, height: 640 }, { width: 640, height: 360 }]) {
  test(`calculator keeps ordinary fraction keys and recovery usable at ${viewport.width}x${viewport.height}`, async ({ page, app }, testInfo) => {
    app.realStudent = true;
    await page.setViewportSize(viewport);
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Mở máy tính bỏ túi', exact: true }).click();
    const popup = page.getByTestId('calculator-popup');
    const bounds = await popup.boundingBox();
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1);
    await expect(popup.getByRole('button', { name: 'Nhập hỗn số', exact: true })).toHaveCount(0);
    for (const name of ['Nhập 1', 'Nhập phân số', 'Nhập 3', 'Cộng', 'Nhập 2', 'Nhập phân số', 'Nhập 5', 'Tính kết quả']) {
      await popup.getByRole('button', { name, exact: true }).click();
    }
    await expect(popup.getByRole('textbox', { name: 'Phép tính', exact: true })).toHaveValue('1/3+2/5');
    await expect(popup.getByLabel('11 phần 15', { exact: true })).toBeVisible();
    await popup.getByRole('button', { name: 'Xóa phép tính', exact: true }).click();
    for (const name of ['Nhập 1', 'Chia', 'Nhập 0', 'Tính kết quả']) {
      await popup.getByRole('button', { name, exact: true }).click();
    }
    await expect(popup.getByRole('alert')).toContainText('Không thể chia cho 0');
    await popup.getByRole('button', { name: 'Xóa chữ số cuối', exact: true }).click();
    await popup.getByRole('button', { name: 'Nhập 2', exact: true }).click();
    await popup.getByRole('button', { name: 'Tính kết quả', exact: true }).click();
    await expect(popup.getByRole('alert')).toHaveCount(0);
    await expect(popup.getByRole('textbox', { name: 'Phép tính', exact: true })).toHaveValue('1÷2');
    await popup.getByRole('button', { name: 'Tính kết quả', exact: true }).scrollIntoViewIfNeeded();
    await testInfo.attach(`calculator-compact-${viewport.width}x${viewport.height}`, { body: await page.screenshot(), contentType: 'image/png' });
    await popup.getByRole('button', { name: 'Đóng máy tính', exact: true }).click();
    await expect(popup).toHaveCount(0);
  });
}

test('A catalog lesson opened directly and refreshed goes back to the lesson list', async ({ page, app }) => {
  app.realStudent = true;
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const problemText = encodeURIComponent('Lan có 12 viên bi, Minh cho Lan thêm 3 viên. Hỏi Lan có bao nhiêu viên bi?');
  await page.goto(sites.portal.origin + '/study/learning/math-guide?problemText=' + problemText);
  await page.reload();
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(page).toHaveURL(sites.portal.origin + '/study/lessons');
});

test('a new Student tab restores a protected profile and follows logout', async ({ page, app }) => {
  app.realStudent = true;
  const sibling = await page.context().newPage();
  try {
    await login(page, 'STUDENT');
    const profileUrl = sites.portal.origin + '/study/profile';
    await sibling.goto(profileUrl);
    if (sibling.viewportSize().width < 768) {
      await expect(sibling.getByRole('button', { name: 'Trang cá nhân của em', exact: true })).toBeVisible();
    } else {
      await expect(sibling.getByText('Kiểm thử STUDENT', { exact: true }).first()).toBeVisible();
    }
    await expect(sibling).toHaveURL(profileUrl);
    expect(app.requests.filter(({ path }) => path === '/auth/login')).toHaveLength(1);
    await expect(sibling.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeInViewport();
    await page.goto(profileUrl);
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
    await expect(page).toHaveURL(sites.portal.origin + '/');
    await expect(page.getByRole('heading', { level: 1, name: /học toán từng bước/ })).toBeVisible();
    await expect(sibling).toHaveURL(sites.portal.origin + '/login');
    await sibling.goto(sites.portal.origin + '/study/lessons');
    await expect(sibling).toHaveURL(sites.portal.origin + '/login');
    await expect.poll(() => app.requests.filter(({ path }) => path === '/auth/logout').length).toBe(1);
  } finally {
    await sibling.close();
  }
});
