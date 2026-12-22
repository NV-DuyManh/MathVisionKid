import { test, expect, sites, login, openNavigation } from './fixtures.mjs';

async function expectRobotBranding(page) {
  const currentUrl = new URL(page.url());
  const isPortalLanding = currentUrl.origin === sites.portal.origin && currentUrl.pathname === '/';
  const robots = isPortalLanding
    ? page.locator('img[src="/ui/robot-logo-badge.webp"]')
    : page.locator('img[src="/ui/robot-mascot.webp"]');
  expect(await robots.count()).toBeGreaterThan(0);
  await expect.poll(() => robots.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)),
    { message: 'Every rendered robot mascot loads successfully' }).toBe(true);
  await expect(page.locator('img[src*="mathvision-star"], img[src*="icon-v2"], img[alt="Star mascot"]')).toHaveCount(0);
  const expectedIcon = new URL(page.url()).origin === sites.portal.origin
    ? '/favicon-robot.png?v=2'
    : '/ui/robot-mascot.webp';
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', expectedIcon);
  expect(await page.evaluate(async url => (await fetch(url)).ok, expectedIcon)).toBe(true);
}

test('Portal landing and shared login use the robot mascot', async ({ page, app }, testInfo) => {
  await page.goto(`${sites.portal.origin}/`);
  await expect(page.getByRole('banner')).toBeVisible();
  await expectRobotBranding(page);
  await testInfo.attach('Portal robot mascot', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('banner').getByRole('link', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expectRobotBranding(page);
  await testInfo.attach('Shared login robot mascot', { body: await page.screenshot(), contentType: 'image/png' });
});

test('Teacher dashboard and navigation exclude child mascot and stars per Day 1 redesign', async ({ page, app }, testInfo) => {
  void app;
  await login(page, 'TEACHER');
  await expect(page.locator('img[src="/ui/robot-mascot.webp"]')).toHaveCount(0);
  await openNavigation(page, 'TEACHER');
  await expect(page.locator('img[src="/ui/robot-mascot.webp"]')).toHaveCount(0);
  await expect(page.getByText('Cổng Giáo viên').first()).toBeVisible();
  await testInfo.attach('Teacher workspace branding', { body: await page.screenshot(), contentType: 'image/png' });
});

test('Admin uses the console mark in navigation and the robot mascot on the access status page', async ({ page, app }, testInfo) => {
  await login(page, 'ADMIN');
  await openNavigation(page, 'ADMIN');
  await expect(page.getByRole('link', { name: 'MathVision Kids, Tổng quan quản trị' })).toBeVisible();
  await testInfo.attach('Admin console branding', { body: await page.screenshot(), contentType: 'image/png' });
  await page.goto(`${sites.admin.origin}/403`);
  await expect(page.getByRole('heading', { name: 'Bạn không có quyền truy cập', exact: true })).toBeVisible();
  await expectRobotBranding(page);
  await testInfo.attach('Admin status robot mascot', { body: await page.screenshot(), contentType: 'image/png' });
});
