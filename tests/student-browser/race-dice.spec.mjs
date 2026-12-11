import { test, expect, sites, login } from '../browser/fixtures.mjs';
import { expectTrainingGameReady, raceState } from './game-controls.mjs';

for (const reduced of [false, true]) test(`Race dice lands correctly and resumes with reduced motion ${reduced}`, async ({ page, app, isMobile }, info) => {
  test.setTimeout(90000);
  app.realStudent = true;
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw Error('Controlled browser viewport'); }; });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/race-to-finish`);
  await expectTrainingGameReady(page, 'race-to-finish');
  await page.getByTestId('start-race-button').click();
  if (!reduced) await page.evaluate(() => {
    window.raceDiceFrames = [];
    const deadline = performance.now() + 7000;
    function sample() {
      const face = document.querySelector('[data-testid="dice-face-1"]');
      if (face) window.raceDiceFrames.push(face.getAttribute('transform'));
      if (performance.now() < deadline && window.raceDiceFrames.length < 150) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.getByTestId('roll-dice-button').click();
  const overlay = page.getByTestId('dice-overlay');
  await expect(overlay).toBeVisible();
  await expect(page.getByTestId('dice-result-panel')).toHaveCSS('opacity', '1');
  await page.getByTestId('race-pause').first().click();
  await expect(page.getByTestId('race-resume')).toBeVisible();
  const result = await raceState(page);
  const value = result.currentDiceValue;
  expect(value).toBeGreaterThanOrEqual(1);
  expect(value).toBeLessThanOrEqual(6);
  if (!reduced) {
    const samples = await page.evaluate(() => window.raceDiceFrames);
    expect(new Set(samples).size).toBeGreaterThan(4);
    await info.attach('dice-motion-frames', { body: JSON.stringify(samples), contentType: 'application/json' });
  }
  await expect(page.getByTestId('dice-result')).toHaveText(String(value));
  await expect(page.getByTestId(`dice-face-${value}`)).toHaveAttribute('opacity', '1');
  const faces = await overlay.locator('g[data-testid^="dice-face-"]').evaluateAll(elements => elements.map(face => {
    const [a, b, c, d] = face.getAttribute('transform').match(/[-\d.e+]+/g).map(Number);
    return { value: Number(face.getAttribute('data-testid').slice(-1)),
      area: face.getAttribute('opacity') === '1' ? Math.abs(a * d - b * c) : 0 };
  }));
  expect(faces.sort((a, b) => b.area - a.area)[0].value).toBe(value);
  await page.screenshot({ path: info.outputPath(`dice-settled-${reduced ? 'reduced' : 'animated'}.png`),
    style: '[data-testid="race-modal-host"] { visibility: hidden !important; }' });
  const frozen = await page.getByTestId('rolling-dice').getAttribute('style');
  await page.waitForTimeout(250);
  expect(await page.getByTestId('rolling-dice').getAttribute('style')).toBe(frozen);
  await page.getByTestId('race-resume').click();
  await expect(page.getByTestId('math-prompt')).toBeVisible();
  expect((await raceState(page)).currentDiceValue).toBe(value);
  await expect(overlay).toHaveCount(0);
});

test('Race keeps the submit button fully visible for a long question after rotating a 375x812 phone', async ({ page, app, isMobile }, info) => {
  test.skip(!isMobile, 'The reproduction uses a touch viewport.');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    // Reproduce the wrapped distance question from the post-merge CI failure.
    Math.random = () => 1339.5 / 0xffffffff;
    HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled browser viewport'); };
  });
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/race-to-finish`);
  await expect(page.getByRole('button', { name: 'Về danh sách trò chơi', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 812, height: 375 });
  await page.getByRole('button', { name: 'Tiếp tục chơi', exact: true }).click();
  await page.getByTestId('start-race-button').click();
  await page.getByTestId('roll-dice-button').click();

  const prompt = page.getByTestId('math-prompt');
  await expect(prompt).toHaveText('Xe chạy đều 179 km/h trong 5 giờ. Xe đi được bao nhiêu ki-lô-mét?');
  await expect.poll(() => prompt.evaluate(element => {
    const text = document.createRange();
    text.selectNodeContents(element);
    return text.getClientRects().length;
  })).toBeGreaterThan(1);

  const submit = page.getByTestId('math-submit');
  // Check the visible area within the scrolling dialog, as well as the viewport.
  await expect(submit).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('landscape-long-question.png') });
  await page.getByTestId('math-answer-input').fill('895');
  await submit.tap();
  await expect(page.getByTestId('math-feedback')).toContainText('Đúng rồi');
});
