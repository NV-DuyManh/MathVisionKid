import { fileURLToPath } from 'node:url';
import { test, expect, sites, login } from '../browser/fixtures.mjs';

const sample = fileURLToPath(new URL('../../backend/business-api/src/test/resources/fixtures/worksheet-addition.jpg', import.meta.url));
const photoRoute = 'POST /student/tutor/inspect';

async function scanPhoto(page, app, file = sample) {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera?mode=MATH_TUTOR`);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true }).click();
  await (await chooser).setFiles(file);
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' }).click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
}

test('scan failure opens a keyboard-accessible dialog and still offers recovery after dismissal', async ({ page, app }, info) => {
  let reads = 0;
  app.responses.set(photoRoute, ({ route }) => {
    reads += 1;
    return route.fulfill({ status: 503, json: { error: { code: 'TUTOR_CONFIGURATION' } } });
  });
  await scanPhoto(page, app);
  const dialog = page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' });
  await expect(dialog).toBeVisible();
  const retry = dialog.getByRole('button', { name: 'Đọc lại ảnh', exact: true });
  await expect(retry).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Nhập đề bằng chữ' })).toBeFocused();
  await page.screenshot({ path: info.outputPath('scan-failure.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đọc lại ảnh', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Đọc lại ảnh', exact: true }).click();
  await expect(dialog).toBeVisible();
  expect(reads).toBe(2);
  await dialog.getByRole('button', { name: 'Nhập đề bằng chữ' }).click();
  await expect(page.getByPlaceholder('Nhập nội dung ở đây nhé…', { exact: true })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(reads).toBe(2);
});

test('unreadable photo offers cropping instead of sending the same image again', async ({ page, app }) => {
  app.responses.set(photoRoute, ({ json }) => json({ kind: 'UNREADABLE', problemText: '', lines: [], needsProblem: true }));
  const clearNonMath = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 500;
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'black';
    context.font = 'bold 54px sans-serif';
    context.fillText('VƯỜN HOA', 180, 245);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await scanPhoto(page, app, { name: 'clear-non-math.png', mimeType: 'image/png', buffer: Buffer.from(clearNonMath, 'base64') });
  const dialog = page.getByRole('alertdialog', { name: 'Chưa đọc được đề từ ảnh này' });
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText(/ảnh (?:bị )?mờ/i);
  await expect(dialog.getByRole('button', { name: 'Nhập đề bằng chữ' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Chọn lại vùng bài toán' }).click();
  await expect(page).toHaveURL(/\/study\/crop/);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh').filter({ visible: true })).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/inspect')).toHaveLength(1);
});

test('photo reading waits 60 seconds before showing recovery when the provider stays busy', async ({ page, app }) => {
  let reads = 0;
  app.responses.set(photoRoute, ({ route }) => {
    reads += 1;
    return route.fulfill({
      status: 503, headers: { 'Retry-After': '1' }, json: { error: { code: 'TUTOR_BUSY' } },
    });
  });
  await page.clock.install();
  await scanPhoto(page, app);
  await expect.poll(() => reads).toBe(1);
  const dialog = page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' });
  await page.clock.fastForward(59_000);
  await expect.poll(() => reads).toBeGreaterThan(1);
  await expect(dialog).toHaveCount(0);
  await page.clock.fastForward(1_500);
  await expect(dialog.getByRole('button', { name: 'Đọc lại ảnh', exact: true })).toBeVisible();
});

test('temporary OCR failure retries quietly and shows the word problem before lesson preparation', async ({ page, app }) => {
  const text = 'Một cửa hàng trong 2 ngày bán được 10 kg gạo. Hỏi trong 7 ngày cửa hàng bán được bao nhiêu ki-lô-gam gạo? (Biết số gạo mỗi ngày bán được là như nhau).';
  let reads = 0;
  app.responses.set(photoRoute, ({ json, route }) => {
    if (++reads === 1) {
      return route.fulfill({ status: 503, headers: { 'Retry-After': '3' }, json: { error: { code: 'TUTOR_BUSY' } } });
    }
    return json({ kind: 'PROBLEM', problemText: text, lines: [], needsProblem: false, problemNeedsReview: true });
  });
  await page.clock.install();
  await scanPhoto(page, app);
  await expect.poll(() => reads).toBe(1);
  await expect(page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' })).toHaveCount(0);
  await page.clock.fastForward(4_000);
  await expect(page.locator('#confirmed-problem-body')).toContainText('cửa hàng trong 2 ngày');
  await expect(page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bắt đầu từng bước' })).toBeDisabled();
  expect(reads).toBe(2);
  expect(app.requests.filter(request => request.path.startsWith('/student/tutor/lesson')
    || request.path === '/student/quizzes/prepare')).toHaveLength(0);
});

test('partial OCR stays visible and requires source confirmation before lesson preparation', async ({ page, app }) => {
  const text = 'Hai nhân [?] bằng mấy?';
  let reads = 0;
  app.responses.set(photoRoute, ({ json, route }) => {
    if (++reads === 1) return route.fulfill({
      status: 503, headers: { 'Retry-After': '1' }, json: { error: { code: 'TUTOR_BUSY' } },
    });
    return json({ kind: 'UNREADABLE', problemText: '', lines: [], needsProblem: true, transcribedText: text });
  });
  const confirmed = 'Hai nhân ba bằng mấy?';
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'unavailable' }));
  app.responses.set('POST /student/quizzes/prepare', ({ reject }) => reject(503));
  app.responses.set('POST /student/tutor/lesson', ({ route, body }) => {
    expect(body.problemText).toBe(confirmed);
    expect(body.problemConfirmed).toBe(true);
    return route.fulfill({ status: 503, json: { error: { code: 'TUTOR_CONFIGURATION' } } });
  });
  const preparationRequests = () => app.requests.filter(request =>
    request.path.startsWith('/student/tutor/lesson') || request.path === '/student/quizzes/prepare');
  await scanPhoto(page, app);
  const transcript = page.getByTestId('photo-transcription');
  await expect(transcript).toContainText(text);
  expect(preparationRequests()).toHaveLength(0);
  await page.reload();
  await expect(transcript).toContainText(text);
  await transcript.getByRole('button', { name: 'Kiểm tra và sửa chữ' }).click();
  const field = page.getByRole('textbox', { name: 'Nội dung đề bài' });
  await expect(field).toHaveValue(text);
  await field.fill(confirmed);
  await page.getByRole('button', { name: 'Dùng nội dung này' }).click();
  await expect(page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' })).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Bắt đầu từng bước' })).toBeDisabled();
  expect(preparationRequests()).toHaveLength(0);
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Chưa mở được bài học' })).toBeVisible();
  await expect(page.locator('#confirmed-problem-body')).toContainText(confirmed);
  expect(reads).toBe(2);
});

for (const source of [
  '1 + 1 = ?', 'Một cộng một bằng bao nhiêu?', '2,5 cộng một phẩy năm bằng ?',
  'mười 1 + 23 + ba trăm 3 mươi 3 bằng bao nhiêu',
]) {
  test(`typing after photo failure preserves the complete source: ${source}`, async ({ page, app }) => {
    app.responses.set(photoRoute, ({ route }) =>
      route.fulfill({ status: 503, json: { error: { code: 'TUTOR_CONFIGURATION' } } }));
    app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'unavailable' }));
    app.responses.set('POST /student/quizzes/prepare', ({ reject }) => reject(503));
    app.responses.set('POST /student/tutor/lesson', ({ body, route }) => {
      expect(body.problemText).toBe(source);
      expect(body.problemConfirmed).toBe(true);
      return route.fulfill({ status: 503, json: { error: { code: 'TUTOR_CONFIGURATION' } } });
    });
    await scanPhoto(page, app);
    const dialog = page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' });
    await dialog.getByRole('button', { name: 'Nhập đề bằng chữ' }).click();
    await page.getByRole('textbox', { name: 'Nội dung đề bài' }).fill(source);
    await page.getByRole('button', { name: 'Dùng nội dung này' }).click();
    await expect(page.locator('#confirmed-problem-body')).toContainText(source);
    await page.getByRole('button', { name: 'Bắt đầu từng bước' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Chưa mở được bài học' })).toBeVisible();
    await expect(page.locator('#confirmed-problem-body')).toContainText(source);
    expect(app.requests.filter(request => request.path === '/student/tutor/inspect')).toHaveLength(1);
  });
}

test('unavailable quiz shows a recovery dialog and returns to the quiz list', async ({ page, app }) => {
  app.realStudent = true;
  app.responses.set('GET /student/quizzes/unavailable-quiz', ({ reject }) => reject(503));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/quiz/unavailable-quiz`);
  const dialog = page.getByRole('alertdialog', { name: 'Chưa mở được câu đố' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trở về danh sách', exact: true, includeHidden: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Về danh sách câu đố' }).click();
  await expect(page).toHaveURL(/\/study\/quiz\/?$/);
  await expect(dialog).toHaveCount(0);
});
