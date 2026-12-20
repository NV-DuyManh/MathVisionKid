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

  await expect(page.getByRole('button', { name: 'Mẹo khi chụp bài toán', exact: true })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính', includeHidden: true });
  await expect(nav.getByRole('link', { name: 'Cách bé học', includeHidden: true })).toHaveAttribute('href', '#phuong-phap');
  await expect(nav.getByRole('link', { name: 'Điểm khác biệt', includeHidden: true })).toHaveAttribute('href', '#so-sanh');
  await expect(nav.getByRole('link', { name: 'An toàn và riêng tư', includeHidden: true })).toHaveAttribute('href', '#an-toan');

  const comparison = page.locator('#so-sanh');
  const tabs = comparison.getByRole('tablist', { name: 'So sánh phương pháp' });
  const tabsBox = await tabs.boundingBox();
  const sectionBox = await comparison.boundingBox();
  const comparisonHeading = await comparison.getByRole('heading', { level: 2 }).boundingBox();
  expect(Math.abs(tabsBox.x + tabsBox.width / 2 - sectionBox.x - sectionBox.width / 2)).toBeLessThanOrEqual(1);
  expect(tabsBox.y - (comparisonHeading.y + comparisonHeading.height)).toBeGreaterThanOrEqual(0);
  expect(tabsBox.y - (comparisonHeading.y + comparisonHeading.height)).toBeLessThanOrEqual(24);
  const guidance = comparison.getByRole('tab', { name: 'Đồng hành Socratic', exact: true });
  const directAnswer = comparison.getByRole('tab', { name: 'Giải bài hộ', exact: true });
  expect(await guidance.evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const label = range.getBoundingClientRect();
    const button = element.getBoundingClientRect();
    return range.getClientRects().length === 1 && label.left >= button.left && label.right <= button.right;
  })).toBe(true);
  await expect(guidance).toHaveAttribute('aria-selected', 'true');
  await directAnswer.click();
  await expect(directAnswer).toHaveAttribute('aria-selected', 'true');
  await expect(comparison.getByRole('heading', { name: 'Giải bài hộ thương mại' })).toBeVisible();
  await guidance.click();
  await expect(comparison.getByRole('heading', { name: 'Đồng hành Socratic', exact: true })).toBeVisible();

  await expect(page.getByRole('link', { name: 'Tiếp tục với Facebook' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Tiếp tục với Google' })).toHaveCount(0);

  // Test CTA button activates and navigates to login
  const ctaLogin = page.getByRole('link', { name: 'Đăng nhập', exact: true }).last();
  await expect(ctaLogin).toBeVisible();
  await ctaLogin.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
});

test('Portal uses wide layouts and keeps example controls within narrow screens', async ({ page, app }) => {
  void app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(sites.portal.origin);
  const gradeFive = page.getByRole('tab', { name: 'Lớp 5', exact: true });
  await gradeFive.press('Enter');
  await expect(gradeFive).toHaveAttribute('aria-selected', 'true');
  const resultEnd = page.getByTestId('demo-result-col-4');

  for (const width of [320, 390, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(resultEnd).toBeVisible();
    const lastDigit = await resultEnd.boundingBox();
    const notebook = await page.locator('[aria-label^="Minh họa quy trình"]').boundingBox();
    expect(lastDigit.x + lastDigit.width).toBeLessThanOrEqual(notebook.x + notebook.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('Portal menu aligns the start of all three sections below the fixed header', async ({ page, app }) => {
  void app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(sites.portal.origin);

  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const destinations = [
    ['Cách bé học', 'phuong-phap'],
    ['Điểm khác biệt', 'so-sanh'],
    ['An toàn và riêng tư', 'an-toan'],
  ];

  for (const width of [1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [label, id] of destinations) {
      await nav.getByRole('link', { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));

      const header = await page.getByRole('banner').boundingBox();
      const heading = await page.locator(`#${id}`).getByRole('heading', { level: 2 }).boundingBox();
      const gap = heading.y - (header.y + header.height);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(60);
    }
  }
});

test('Portal scroll keeps the link and menu in sync without adding history', async ({ page, app }) => {
  void app;
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${sites.portal.origin}/?source=preview`);

  const menu = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const method = menu.getByRole('link', { name: 'Cách bé học' });
  const comparison = menu.getByRole('link', { name: 'Điểm khác biệt' });
  const safety = menu.getByRole('link', { name: 'An toàn và riêng tư' });
  await method.click();
  await expect(method).toHaveAttribute('aria-current', 'location');
  await comparison.click();
  await expect(comparison).toHaveAttribute('aria-current', 'location');
  const historyLength = await page.evaluate(() => window.history.length);

  await page.locator('#an-toan').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
  await expect(page).toHaveURL(/\?source=preview#an-toan$/);
  await expect(safety).toHaveAttribute('aria-current', 'location');
  await expect(menu.locator('[aria-current="location"]')).toHaveCount(1);
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

  await page.goBack();
  await expect(page).toHaveURL(/#phuong-phap$/);
  await expect(method).toHaveAttribute('aria-current', 'location');
  await page.goForward();
  await expect(page).toHaveURL(/#an-toan$/);
  await expect(safety).toHaveAttribute('aria-current', 'location');

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page).toHaveURL(/\?source=preview$/);
  await expect(menu.locator('[aria-current="location"]')).toHaveCount(0);
});

test('Portal grade buttons scroll with the notebook and work at both widths', async ({ page, app }) => {
  void app;
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto(sites.portal.origin);
    await page.getByRole('link', { name: 'Xem cách hoạt động' }).click();
    await expect(page).toHaveURL(/#bai-mau$/);

    const header = await page.getByRole('banner').boundingBox();
    const grades = page.getByRole('tablist', { name: 'Chọn bài mẫu theo lớp' });
    const buttons = await grades.boundingBox();
    expect(buttons.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(buttons.y + buttons.height).toBeLessThan(720);
    const initialScroll = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollBy(0, 160));
    const scrolledButtons = await grades.boundingBox();
    expect(scrolledButtons.y).toBeLessThan(buttons.y - 100);
    await page.evaluate((y) => window.scrollTo(0, y), initialScroll);

    const progress = page.locator('.mvk-demo-progress');
    const steps = page.locator('.mvk-demo-explanation');
    if (width >= 900) {
      await expect(progress).toBeHidden();
      await expect(steps).toBeVisible();
      const explanation = await page.getByRole('heading', { name: 'Gợi ý đúng chỗ bé nhầm' }).boundingBox();
      const frame = await page.locator('#hero .mvk-feature-width').boundingBox();
      const board = await page.locator('[aria-label^="Minh họa quy trình"]').boundingBox();
      expect(Math.abs(explanation.x - frame.x)).toBeLessThan(1);
      expect(Math.abs(board.x + board.width - (frame.x + frame.width))).toBeLessThan(1);
    } else {
      await expect(steps).toBeHidden();
      await expect(progress).toBeVisible();
      const title = await page.getByRole('heading', { name: 'Gợi ý đúng chỗ bé nhầm' }).boundingBox();
      expect(title.y).toBeGreaterThanOrEqual(header.y + header.height);
      expect(title.y + title.height).toBeLessThan(buttons.y);
      const stages = progress.getByRole('listitem');
      await expect(stages).toHaveCount(4);
      const stageTops = await stages.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
      expect(stageTops[0]).toBe(stageTops[1]);
      expect(stageTops[2]).toBe(stageTops[3]);
      expect(stageTops[2]).toBeGreaterThan(stageTops[0]);
    }

    const grade5 = grades.getByRole('tab', { name: 'Lớp 5', exact: true });
    await grade5.click();
    await expect(grade5).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Bài của bé · Lớp 5A', { exact: true })).toBeVisible();
    const visibleSteps = width >= 900 ? steps : progress;
    await expect(visibleSteps.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(visibleSteps.locator('[aria-current="step"]')).toContainText('Tự sửa');
    if (width >= 900) {
      await expect(visibleSteps.locator('[aria-current="step"]')).toContainText('22225');
    }
  }
});
