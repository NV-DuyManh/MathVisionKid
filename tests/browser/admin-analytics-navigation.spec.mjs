import { test, expect, login, openNavigation } from './fixtures.mjs';
import { sites } from './sites.mjs';

test('Admin landing and sidebar group analytics into dedicated routes', async ({ page, app }) => {
  app.responses.set('GET /admin/dashboard/learning-engagement', ({ json }) => json({
    weeks: Array.from({ length: 8 }, (_, index) => ({
      weekStart: new Date(Date.UTC(2026, 9, 5 + index * 7)).toISOString().slice(0, 10),
      quizSubmitters: index === 0 ? 2 : 0,
      newAccounts: index === 7 ? null : 3,
      answeredWithinSevenDays: index === 7 ? null : 1,
      firstQuizSubmitters: index === 7 ? null : 1,
      returnedNextWeek: index === 7 ? null : 0,
    })),
  }));
  app.responses.set('GET /admin/learning/quiz-outcomes', ({ json }) => json({
    grades: Array.from({ length: 5 }, (_, index) => ({
      grade: index + 1, firstGraded: 0, firstIncorrect: 0,
      completed: 0, withoutSolution: 0, withSolution: 0, unknownSolution: 0,
      observedForSevenDays: 0, completedWithinSevenDays: 0,
    })),
  }));
  app.responses.set('GET /admin/usage-analytics', ({ json }) => json({
    parentControls: { students: 0, pinConfigured: 0, appOnly: 0, gameOnly: 0, both: 0, neither: 0 },
    days: Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.UTC(2026, 10, 25 + i)).toISOString().slice(0, 10) })),
    appDuration: { studentDays: 0, zero: 0, under30: 0, from30To60: 0, from60To120: 0, atLeast120: 0 },
  }));
  await login(page, 'ADMIN');

  const landing = page.getByRole('region', { name: 'Phân tích', exact: true });
  await expect(landing.getByRole('link')).toHaveCount(4);
  await landing.getByRole('link', { name: /Phân tích luyện tập/ }).click();
  await expect(page).toHaveURL(`${sites.admin.origin}/analytics/learning`);
  await expect(page.getByRole('heading', { name: 'Tương tác học tập' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Kết quả làm Quiz theo khối' })).toBeVisible();

  await openNavigation(page, 'ADMIN');
  const menu = page.getByRole('navigation', { name: 'Điều hướng quản trị' }).getByRole('list', { name: 'Phân tích' });
  await expect(menu.getByRole('link', { name: 'Phân tích luyện tập' })).toHaveAttribute('aria-current', 'page');
  await menu.getByRole('link', { name: 'Giới hạn và sử dụng' }).click();
  await expect(page).toHaveURL(`${sites.admin.origin}/usage/analytics`);
  await expect(page.getByRole('heading', { name: /Thời gian sử dụng/ }).first()).toBeVisible();

  await openNavigation(page, 'ADMIN');
  await menu.getByRole('link', { name: 'Tài khoản và lớp' }).click();
  await expect(page).toHaveURL(`${sites.admin.origin}/analytics/organization`);
  await expect(page.getByRole('heading', { name: 'Phân bố theo khối' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
