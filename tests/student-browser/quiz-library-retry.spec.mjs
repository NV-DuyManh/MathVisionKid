import { test, expect, login, sites } from '../browser/fixtures.mjs';

async function openQuiz(page, app) {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(new URL('/study/quiz', sites.portal.origin).href);
}

test('quiz recovers from a brief list and progress outage without opening a dialog', async ({ page, app }) => {
  let reads = 0, counts = 0;
  await page.route('**/api/v1/student/quizzes?**', route => {
    reads++;
    return reads === 1 ? route.fulfill({ status: 503, json: {} }) : route.fallback();
  });
  await page.route('**/api/v1/student/quizzes/pending-count', route => {
    counts++;
    return counts === 1 ? route.abort('failed') : route.fallback();
  });
  await openQuiz(page, app);
  await expect(page.getByText('Chưa có câu đố mới', { exact: true })).toBeVisible();
  await expect.poll(() => counts).toBe(2);
  expect(reads).toBe(2);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('quiz stops after three failed reads and keeps manual retry', async ({ page, app }) => {
  let reads = 0, failing = true;
  await page.route('**/api/v1/student/quizzes?**', route => {
    reads++;
    return failing ? route.fulfill({ status: 503, json: {} }) : route.fallback();
  });
  await openQuiz(page, app);
  const dialog = page.getByRole('alertdialog', { name: 'Chưa mở được danh sách câu đố' });
  await expect(dialog).toBeVisible();
  expect(reads).toBe(3);
  failing = false;
  await dialog.getByRole('button', { name: 'Tải lại danh sách' }).click();
  await expect(page.getByText('Chưa có câu đố mới', { exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();
  expect(reads).toBe(4);
});

test('quiz does not retry after the session expires', async ({ page, app }) => {
  let reads = 0;
  await page.route('**/api/v1/student/quizzes?**', route => {
    reads++;
    return route.fulfill({ status: 401, json: {} });
  });
  await openQuiz(page, app);
  await expect(page).toHaveURL(new URL('/session-expired', sites.portal.origin).href);
  expect(reads).toBe(1);
});
