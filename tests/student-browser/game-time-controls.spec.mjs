import { test, expect, sites, login } from '../browser/fixtures.mjs';

test('a failed sidebar save after expiry is visible and a catalogue exit replaces that destination', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'The workspace sidebar is a desktop control.');
  app.realStudent = true;
  let expired = false;
  app.responses.set('POST /student/app-usage/game-heartbeat', ({ body, json }) => json({
    remainingMillis: expired ? 0 : 300000,
    leaseMillis: body.active && !expired ? 10000 : 0,
    gameLimitReached: expired,
  }));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/terrain-racing`);
  await expect(page.getByTestId('supercar-question')).toBeVisible({ timeout: 18000 });
  await page.evaluate(() => {
    window.originalGameSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.includes('continuation%3A')) throw new DOMException('Storage full', 'QuotaExceededError');
      return window.originalGameSetItem.call(this, key, value);
    };
  });
  expired = true;
  const notice = page.getByRole('region', { name: 'Thông báo trò chơi' });
  await expect(notice.getByRole('heading', { name: 'Đã hết giờ chơi hôm nay', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Bài học', exact: true }).click();
  await expect(notice.getByRole('alert')).toHaveText('Chưa lưu được ván chơi. Em thử thoát lại để lưu nhé.');
  await expect(page).toHaveURL(/\/study\/games\/terrain-racing$/);
  await page.evaluate(() => { Storage.prototype.setItem = window.originalGameSetItem; });
  await notice.getByRole('button', { name: 'Trở về danh sách trò chơi', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/games$/);
  expect(await page.evaluate(() => Object.keys(localStorage).some(key => key.includes('continuation%3A')))).toBe(true);
});

test('an expired game stays inside its workspace and navigation remains usable', async ({ page, app, isMobile }, info) => {
  app.realStudent = true;
  await page.setViewportSize({ width: isMobile ? 900 : 1440, height: isMobile ? 500 : 900 });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled viewport'); }; });
  let granted = false;
  app.responses.set('POST /student/app-usage/game-heartbeat', ({ body, json }) => {
    const remaining = body.active && !granted ? 2500 : 0;
    if (body.active) granted = true;
    return json({ remainingMillis: remaining, leaseMillis: remaining, gameLimitReached: remaining === 0 });
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/terrain-racing`);
  const player = page.getByTestId('training-player-terrain-racing');
  await expect(player).toBeAttached();
  const mounted = await player.elementHandle();
  const notice = page.getByRole('region', { name: 'Thông báo trò chơi' });
  await expect(notice.getByRole('heading', { name: 'Đã hết giờ chơi hôm nay' })).toBeVisible();
  await expect(page).toHaveURL(/\/study\/games\/terrain-racing$/);
  expect(await mounted.evaluate(element => element.isConnected)).toBe(true);
  expect(await player.evaluate(element => !!element.closest('[inert]'))).toBe(true);
  const field = await page.getByTestId('game-playback-blocked').boundingBox();
  const panel = await notice.boundingBox();
  expect(Math.abs(panel.x - field.x)).toBeLessThan(2);
  expect(Math.abs(panel.width - field.width)).toBeLessThan(2);
  await page.keyboard.press('Tab');
  await expect(notice.getByRole('button', { name: 'Trở về danh sách trò chơi', exact: true })).toBeFocused();
  await info.attach('expired-game-with-navigation', { body: await page.screenshot(), contentType: 'image/png' });
  if (!isMobile) {
    const lessons = page.getByRole('link', { name: 'Bài học', exact: true });
    await expect(lessons).toBeVisible();
    await lessons.click();
  } else {
    await notice.getByRole('button', { name: 'Trở về danh sách trò chơi', exact: true }).click();
    await expect(page).toHaveURL(/\/study\/games$/);
    await page.goto(`${sites.portal.origin}/study/lessons`);
  }
  await expect(page).toHaveURL(/\/study\/lessons$/);
  await expect(notice).toHaveCount(0);
});

test('closing the saved-game dialog keeps its choices centered in the playing field', async ({ page, app, isMobile }, info) => {
  app.realStudent = true;
  await page.setViewportSize({ width: isMobile ? 900 : 1440, height: isMobile ? 500 : 900 });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled viewport'); }; });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/terrain-racing`);
  await expect(page.getByTestId('supercar-question')).toBeVisible({ timeout: 18000 });
  await page.getByRole('button', { name: 'Tạm dừng trò chơi', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu và thoát', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/games$/);
  await page.goto(`${sites.portal.origin}/study/games/terrain-racing`);
  const dialog = page.getByRole('alertdialog', { name: 'Em có ván chơi đang dở' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng thông báo', exact: true }).click();
  const notice = page.getByTestId('recovery-notice');
  await expect(notice.getByRole('button', { name: 'Chơi tiếp', exact: true })).toBeVisible();
  const frame = await page.getByTestId('training-player-terrain-racing').boundingBox();
  const card = await notice.boundingBox();
  expect(card.width).toBeLessThanOrEqual(501);
  expect(Math.abs(card.x + card.width / 2 - frame.x - frame.width / 2)).toBeLessThan(2);
  expect(Math.abs(card.y + card.height / 2 - frame.y - frame.height / 2)).toBeLessThan(2);
  await info.attach('saved-game-choice-centered', { body: await page.screenshot(), contentType: 'image/png' });
  await notice.getByRole('button', { name: 'Chơi tiếp', exact: true }).click();
  await expect(page.getByTestId('supercar-question')).toBeVisible({ timeout: 18000 });
});

test('a parent sets five minutes with PIN confirmation and the child sees the countdown', async ({ page, app, isMobile }, info) => {
  test.setTimeout(60000);
  app.realStudent = true;
  let gameMinutes = null;
  app.responses.set('GET /student/parent-control/status', ({ json }) => json({ pinConfigured: true, dailyLimitConfigured: false, dailyLimitReached: false, activityVerified: true }));
  app.responses.set('POST /student/parent-control/unlock', ({ body, json }) => body.pin === '123456' ? json({ dailyMinutes: null, gameMinutes }) : json({ error: { code: 'PARENT_PIN_INVALID' } }, 403));
  app.responses.set('PUT /student/parent-control/game-limit', ({ body, json }) => {
    expect(body).toEqual({ pin: '123456', minutes: 5 });
    gameMinutes = body.minutes;
    return json({ dailyMinutes: null, gameMinutes });
  });
  app.responses.set('GET /student/app-usage/week', ({ json }) => json({ today: '2026-12-11', totalMillis: 0, days: [{ date: '2026-12-11', elapsedMillis: 0, gameElapsedMillis: 0 }] }));
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled viewport'); }; });
  await login(page, 'STUDENT');
  await expect(page.getByRole('heading', { name: 'Tiện ích nhanh', exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/profile`);
  await page.getByRole('button', { name: 'Góc phụ huynh', exact: true }).click();
  await page.getByLabel('Mã PIN', { exact: true }).fill('123456');
  await expect(page).toHaveURL(`${sites.portal.origin}/study/parent-mode`);
  await page.getByRole('button', { name: 'Giới hạn', exact: true }).click();
  await page.getByRole('button', { name: 'Chơi trò chơi', exact: true }).click();
  await page.getByRole('button', { name: 'Giới hạn mỗi ngày', exact: true }).click();
  await page.getByLabel('Số phút chơi trò chơi mỗi ngày', { exact: true }).fill('5');
  await page.getByRole('button', { name: 'Xác nhận thay đổi', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Xác nhận bằng mã PIN', exact: true });
  await confirm.getByLabel('Mã PIN để lưu', { exact: true }).fill('123456');
  await confirm.getByRole('button', { name: 'Lưu giới hạn', exact: true }).click();
  await expect(page.getByText(/Đã lưu giới hạn trên tài khoản. Mức mới: 5 phút/)).toBeVisible();
  expect(gameMinutes).toBe(5);
  await page.getByRole('button', { name: 'Khóa Góc phụ huynh', exact: true }).click();
  await page.setViewportSize({ width: isMobile ? 900 : 1440, height: isMobile ? 500 : 900 });
  await page.route('**/api/v1/student/app-usage/game-heartbeat', route => route.fulfill({ json: { remainingMillis: gameMinutes * 60000, leaseMillis: 10000, gameLimitReached: false } }));
  await page.goto(`${sites.portal.origin}/study/games/terrain-racing`);
  await expect(page.getByTestId('supercar-question')).toBeVisible({ timeout: 18000 });
  await expect(page.getByTestId('game-time-remaining')).toHaveText(/Còn 0[45]:/);
  await info.attach('parent-five-minute-countdown', { body: await page.screenshot(), contentType: 'image/png' });
});

test('rotating the touch race to portrait keeps the same mounted game and usable exit controls', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'Touch orientation recovery.');
  test.setTimeout(60000);
  app.realStudent = true;
  await page.setViewportSize({ width: 900, height: 500 });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('Controlled viewport'); }; });
  await login(page, 'STUDENT');
  await expect(page.getByRole('heading', { name: 'Tiện ích nhanh', exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games/race-to-finish`);
  await page.getByTestId('start-race-button').click();
  await expect(page.getByTestId('roll-dice-button')).toBeEnabled({ timeout: 18000 });
  const mounted = await page.getByTestId('training-player-race-to-finish').elementHandle();
  await page.setViewportSize({ width: 390, height: 844 });
  const exit = page.getByRole('button', { name: 'Về danh sách trò chơi', exact: true });
  await expect(exit).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trò chơi đã tạm dừng', exact: true })).toHaveCount(0);
  expect(await mounted.evaluate(element => element.isConnected)).toBe(true);
  await page.setViewportSize({ width: 900, height: 500 });
  await expect(page.getByRole('heading', { name: 'Trò chơi đã tạm dừng', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục chơi', exact: true }).click();
  await expect(page.getByTestId('roll-dice-button')).toBeEnabled();
  expect(await mounted.evaluate(element => element.isConnected)).toBe(true);
});
