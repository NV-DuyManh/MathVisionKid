import { test, expect, login, openNavigation } from './fixtures.mjs';
import { sites } from './sites.mjs';

test('recognition analytics explains unavailable OCR aggregates', async ({ page, app }, testInfo) => {
  await login(page, 'ADMIN');
  await openNavigation(page, 'ADMIN');
  await page.getByRole('navigation', { name: 'Điều hướng quản trị' }).getByRole('link', { name: 'Theo dõi nhận diện' }).click();

  const status = page.getByRole('region', { name: 'Chưa có nguồn thống kê tổng hợp' });
  await expect(page.getByRole('heading', { name: 'Theo dõi nhận diện AI', level: 1 })).toBeVisible();
  await expect(status.getByText(/nguồn tổng hợp đã xác minh/)).toBeVisible();
  await expect(status.getByText('Độ tin cậy', { exact: true })).toBeVisible();
  await expect(status.getByText('Độ chính xác', { exact: true })).toBeVisible();
  await expect(status.getByText(/\d|%/)).toHaveCount(0);
  expect(app.requests.filter(({ path }) => path.startsWith('/ocr/'))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  const screenshot = testInfo.outputPath('admin-recognition-analytics.png');
  await page.screenshot({ path: screenshot, animations: 'disabled' });
  await testInfo.attach('Admin recognition analytics', { path: screenshot, contentType: 'image/png' });
});

test('recognition analytics requires an Admin session', async ({ page, app }) => {
  await login(page, 'TEACHER');
  await page.goto(`${sites.admin.origin}/recognition/analytics`);

  await expect(page).toHaveURL(`${sites.teacher.origin}/dashboard`);
  await expect(page.getByRole('heading', { name: 'Xin chào, Kiểm thử TEACHER', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Theo dõi nhận diện AI' })).toHaveCount(0);
  expect(app.requests.filter(({ path }) => /^\/(admin|ocr)\//.test(path))).toEqual([]);
});
