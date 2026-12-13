import { test, expect, sites, login } from '../browser/fixtures.mjs';

async function prepare(page, app) {
  app.realStudent = true;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled viewport'); }; });
  await login(page, 'STUDENT');
  await expect(page.locator('.student-workspace')).toBeVisible();
}

test('touch Terrain retains the escape role and original five-stage HUD', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'Touch policy.'); test.setTimeout(60000);
  app.realStudent = true;
  await page.setViewportSize({ width: 900, height: 500 });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled viewport'); }; });
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(`${sites.portal.origin}/study/`);
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/terrain-racing`);
  const question = page.getByTestId('supercar-question');
  await expect(question).toBeVisible({ timeout: 15000 });
  await expect(question).not.toContainText('XE CẢNH SÁT');
  await expect(page.getByTestId('supercar-objective')).toHaveCount(0);
  await expect(page.getByTestId('supercar-progress')).toHaveCount(0);
  const values = (await question.innerText()).match(/Quãng đường\s*(\d+)\s*m\s*Thời gian\s*(\d+)\s*s/);
  const speed = Number(values[1]) / Number(values[2]);
  await page.getByTestId(`supercar-answer-${speed}`).click();
  await expect(page.getByTestId('supercar-stage')).toHaveText('Chặng 2/5', { timeout: 20000 });
});
async function inside(page, locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox(), size = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(-1); expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
}
async function start(page, game) {
  await page.goto(`${sites.portal.origin}/study/games/${game}`);
  if (game === 'race-to-finish') {
    await page.getByTestId('start-race-button').click();
    await expect(page.getByTestId('roll-dice-button')).toBeEnabled({ timeout: 15000 });
  } else if (game === 'energy-defense') await page.getByTestId('energy-start').click();
  else if (game === 'planet-rescue') { await page.getByTestId('rescue-mode-medium').click(); await page.getByTestId('rescue-start').click(); }
  else if (game === 'block-island') { await page.getByTestId('island-start').click(); await page.getByTestId('island-confirm-new').click(); }
  else if (game === 'arithmetic-quest') await page.getByRole('button', { name: 'Bắt đầu đường đua', exact: true }).click();
}
const layouts = {
  'terrain-racing': ['supercar-road', 'supercar-question'],
  'energy-defense': ['energy-battlefield', 'energy-console'],
  'planet-rescue': ['rescue-arena', 'rescue-lab-column'],
  'block-island': ['island-world-frame', 'island-control-dock'],
  'arithmetic-quest': ['quest-track', 'quest-question'],
};
for (const game of ['race-to-finish', ...Object.keys(layouts)]) {
  test(`approved desktop design keeps ${game} controls working through menu and resize`, async ({ page, app, isMobile }, info) => {
    test.skip(isMobile, 'Fine pointer design.'); test.setTimeout(90000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await prepare(page, app);
    let answerRequests = 0;
    if (game === 'arithmetic-quest') await page.route('**/api/v1/student/game-runs**', route => {
      if (route.request().url().includes('/answers')) { answerRequests++; expect(route.request().postDataJSON().answer).toBe(63); }
      return route.fulfill({ json: { id: 'desktop-layout-run', mode: 'ARITHMETIC_QUEST', question: answerRequests ? 3 : 2, length: 5,
        correct: answerRequests ? 3 : 2, completed: false, stars: 0, prompt: answerRequests ? '40 + 25' : '36 + 27' } });
    });
    await start(page, game);
    if (game === 'terrain-racing') {
      await expect(page.getByTestId('supercar-question')).toContainText('XE CẢNH SÁT', { timeout: 15000 });
      const police = await page.getByTestId('supercar-police').boundingBox(), target = await page.getByTestId('supercar-hero').boundingBox();
      expect(police.y).toBeGreaterThan(target.y);
    }
    if (game === 'energy-defense') {
      const crystals = page.locator('[data-testid^="energy-crystal-"]');
      const decimal = text => Number(text.trim().replace(',', '.'));
      const target = decimal(await page.getByTestId('energy-target').innerText());
      const values = await crystals.evaluateAll(elements => elements.map(el => el.getAttribute('aria-label').replace('Pha lê ', '')));
      const numbers = values.map(decimal);
      const mask = Array.from({ length: 15 }, (_, i) => i + 1).find(bits => Math.abs(numbers.reduce((sum, value, i) => sum + (bits & 1 << i ? value : 0), 0) - target) < 1e-6);
      expect(mask, 'The displayed crystals can make the displayed target').toBeTruthy();
      for (let i = 0; i < values.length; i++) if (mask & 1 << i) await crystals.nth(i).click();
      await expect(page.getByTestId('energy-match-status')).toContainText('Vừa đủ');
      await page.getByTestId('energy-fire').click();
      await expect(page.getByTestId('energy-score')).toContainText('25');
    }
    if (game === 'block-island') {
      const scene = page.getByTestId('island-scene');
      let previous, stable = 0;
      await expect.poll(async () => {
        const transform = await scene.evaluate(el => getComputedStyle(el).transform);
        stable = transform === previous ? stable + 1 : 0; previous = transform; return stable;
      }).toBeGreaterThanOrEqual(2);
      const box = await scene.boundingBox();
      await page.mouse.click(box.x + 696 * box.width / 1440, box.y + 324 * box.height / 980);
      await expect(page.getByTestId('island-entity-floor:0:7,8')).toBeAttached();
      await page.getByTestId('island-undo').click();
      await expect(page.getByTestId('island-entity-floor:0:7,8')).toHaveCount(0);
    }
    if (game === 'arithmetic-quest') {
      await page.getByRole('textbox', { name: 'Đáp án', exact: true }).fill('63');
      await page.getByRole('button', { name: 'Gửi đáp án', exact: true }).click();
      await expect(page.getByText('40 + 25 = ?', { exact: true })).toBeVisible(); expect(answerRequests).toBe(1);
    }
    const checkLayout = async () => {
      if (game === 'race-to-finish') { await inside(page, page.getByTestId('game-camera')); await inside(page, page.getByTestId('race-pause')); }
      else {
        const [scene, panel] = layouts[game].map(id => page.getByTestId(id));
        await inside(page, scene); await inside(page, panel);
        await expect.poll(async () => { const a = await scene.boundingBox(), b = await panel.boundingBox(); return a && b && a.x + a.width <= b.x + 1; }).toBe(true);
        if (game === 'energy-defense') {
          const bounds = await page.getByTestId('energy-layout').boundingBox();
          expect((await panel.boundingBox()).height).toBeGreaterThan(bounds.height * .95);
          expect((await scene.boundingBox()).height).toBeGreaterThan(bounds.height * .95);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    };
    await checkLayout();
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(image => image.decode().catch(() => {}))); });
    // Let the existing one-shot click feedback finish before taking a review image.
    await page.waitForTimeout(1200);
    await page.screenshot({ path: info.outputPath(`${game}-open.jpg`), type: 'jpeg', quality: 90 });
    await page.getByRole('button', { name: 'Thu gọn menu', exact: true }).click();
    await expect.poll(() => page.locator('.student-workspace-sidebar').evaluate(el => el.clientWidth)).toBe(80);
    await checkLayout();
    await page.screenshot({ path: info.outputPath(`${game}-closed.jpg`), type: 'jpeg', quality: 90 });
    await page.setViewportSize({ width: 600, height: 850 });
    await expect.poll(() => page.locator('.student-workspace-page').evaluate(el => el.clientWidth)).toBe(600);
    await page.setViewportSize({ width: 1440, height: 900 });
    await checkLayout();
    if (game === 'terrain-racing') await expect(page.getByTestId('supercar-stage')).toHaveText('Chặng 1/5');
    if (game === 'arithmetic-quest') await expect(page.getByText('40 + 25 = ?', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
