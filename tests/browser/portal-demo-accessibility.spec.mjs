import { test, expect, sites } from './fixtures.mjs';

test('Portal has a single main landmark, working skip link, and accessible grade contrast', async ({ page, app }) => {
  void app;
  await page.goto(sites.portal.origin);

  // Single <main> landmark and skip link focus
  await expect(page.getByRole('main')).toHaveCount(1);
  const skipLink = page.getByRole('link', { name: 'Đến nội dung chính' });
  await skipLink.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();

  // Check WCAG AA contrast (>= 4.5:1) on all 5 grade tabs on desktop & mobile viewports
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(viewport);
    for (const grade of [1, 2, 3, 4, 5]) {
      const tab = page.getByRole('tab', { name: `Lớp ${grade}`, exact: true });
      await expect(tab).toBeVisible();
      const contrast = await tab.evaluate((el) => {
        const parseRgb = (str) => {
          const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
        };
        const luminance = ([r, g, b]) => {
          const toLin = (c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
        };
        const style = window.getComputedStyle(el);
        const l1 = luminance(parseRgb(style.color));
        const l2 = luminance(parseRgb(style.backgroundColor));
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      });
      expect(contrast, `Grade ${grade} contrast at ${viewport.width}px`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('Portal grade selectors and 4-step demo activate with keyboard navigation and show corrected result', async ({ page, app }) => {
  void app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(sites.portal.origin);

  const grade3 = page.getByRole('tab', { name: 'Lớp 3', exact: true });
  await expect(grade3).toBeVisible();
  await expect(grade3).toHaveAttribute('aria-selected', 'true');

  // Grade 3 renders corrected 423 and 4-step completion
  await expect(page.getByText('Bài của bé · Lớp 3A')).toBeVisible();
  await expect(page.getByTestId('demo-result-col-1')).toHaveText('2');
  await expect(page.getByText('Bé tự sửa trong vở')).toBeVisible();

  // Select Grade 2 via keyboard
  const grade2 = page.getByRole('tab', { name: 'Lớp 2', exact: true });
  await grade2.focus();
  await page.keyboard.press('Enter');
  await expect(grade2).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Bài của bé · Lớp 2A')).toBeVisible();
  await expect(page.getByText('85', { exact: true }).last()).toBeVisible();

  // Select Grade 4 via click
  const grade4 = page.getByRole('tab', { name: 'Lớp 4', exact: true });
  await grade4.click();
  await expect(grade4).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Bài của bé · Lớp 4A')).toBeVisible();
  await expect(page.getByText('6244', { exact: true }).last()).toBeVisible();
});

test('Portal socratic method, comparison tabs, and CTA navigate to login without unsupported social promises', async ({ page, app }) => {
  void app;
  await page.goto(sites.portal.origin);
  await expect(page.locator('#phuong-phap')).toBeVisible();
  await expect(page.getByText('Học cùng MathVisionKids · Hiểu cách làm, tự tìm lời giải')).toBeVisible();

  // Lightbulb capture tip popover next to Login in the navbar
  const tipBtn = page.getByRole('button', { name: 'Mẹo khi chụp bài toán', exact: true });
  await expect(tipBtn).toBeVisible();
  await tipBtn.click();
  await expect(page.getByRole('dialog', { name: 'Mẹo khi chụp ảnh bài toán' })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng mẹo khi chụp', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Mẹo khi chụp ảnh bài toán' })).toHaveCount(0);

  // Switch comparison tabs
  const solveForMeTab = page.getByRole('tab', { name: 'Giải bài hộ', exact: true });
  await solveForMeTab.click();
  await expect(solveForMeTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Giải bài hộ thương mại')).toBeVisible();

  await expect(page.getByRole('link', { name: 'Tiếp tục với Facebook' })).toHaveCount(0);

  // Test CTA button activates and navigates to login
  const ctaLogin = page.getByRole('link', { name: 'Đăng nhập', exact: true }).last();
  await expect(ctaLogin).toBeVisible();
  await ctaLogin.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
});
