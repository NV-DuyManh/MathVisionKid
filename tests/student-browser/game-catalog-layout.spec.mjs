import { test, expect, sites, login, makeStudentProfile } from '../browser/fixtures.mjs';

for (const width of [1280,1366,1440,1920,390]) test(`game catalog uses the available width at ${width}px`, async ({ page, app, isMobile }, info) => {
  test.skip(isMobile !== (width < 768), 'Use the corresponding desktop/touch input.');
  app.realStudent = true;
  await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(`${sites.portal.origin}/study/`);
  await page.goto(`${sites.portal.origin}/study/games`);
  const cards = page.locator('[data-testid^="training-card-"]');
  await expect(cards).toHaveCount(5);
  const featured = page.getByTestId('game-star-quest');
  const libraryHeading = page.getByRole('heading', { name: 'Chọn trò luyện toán', exact: true });
  const libraryCopy = page.getByText(/^Kết quả chơi thông thường lưu trên thiết bị\./);
  if (width >= 768) {
    const art = featured.locator('[data-featured-art]');
    const footer = featured.locator('[data-featured-footer]');
    await expect.poll(async () => {
      const image = await art.boundingBox(), caption = await footer.boundingBox();
      return !!image && !!caption && image.y + image.height <= caption.y + 1;
    }).toBe(true);
    expect(await footer.evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
    await expect(featured.getByText('Chơi ngay', { exact: true })).toBeVisible();
    await expect(libraryHeading).toBeVisible();
    await expect(libraryCopy).toBeVisible();
    const heading = await page.getByRole('heading', { name: 'Khu trò chơi toán học', exact: true }).boundingBox();
    const grid = page.locator('[data-student-game-grid]');
    const box = await page.locator('[data-student-game-library]').boundingBox();
    expect(Math.abs(box.x + box.width - heading.x - heading.width), 'The games must reach the same right edge as the page header').toBeLessThan(2);
    const layout = await grid.evaluate(element => {
      const style = getComputedStyle(element);
      return { width: element.clientWidth, gap: parseFloat(style.columnGap), columns: style.gridTemplateColumns.split(' ').length };
    });
    const expected = Math.max(1, Math.floor((layout.width + layout.gap) / (240 + layout.gap)));
    expect(layout.columns).toBe(expected);
    expect(expected).toBeGreaterThanOrEqual(2);
    const boxes = await cards.evaluateAll(elements => elements.map(element => ({ top: element.getBoundingClientRect().top })));
    expect(boxes.filter(rect => Math.abs(rect.top - boxes[0].top) < 2)).toHaveLength(Math.min(5,expected));
    await page.getByRole('button', { name: 'Phân số', exact: true }).click();
    await expect(cards).toHaveCount(2);
    await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
    await expect(cards).toHaveCount(5);
  } else {
    await expect(libraryHeading).toHaveCount(0);
    await expect(libraryCopy).toHaveCount(0);
    await expect(featured.getByText('Chơi ngay', { exact: true })).toHaveCount(0);
    await expect(featured.getByRole('heading', { name: 'Đường đua sao', exact: true })).toBeVisible();
    const heroCover = await featured.locator('img').boundingBox();
    const firstCover = await cards.first().locator('img').boundingBox();
    expect(Math.abs(heroCover.height - firstCover.height)).toBeLessThan(2);
    const first = await cards.nth(0).boundingBox(), second = await cards.nth(1).boundingBox();
    const hero = await featured.boundingBox();
    const heroGap = first.y - hero.y - hero.height;
    const cardGap = second.y - first.y - first.height;
    expect(cardGap).toBeGreaterThanOrEqual(8);
    expect(Math.abs(heroGap - cardGap)).toBeLessThan(2);
    expect(second.y).toBeGreaterThan(first.y);
    expect(Math.abs(first.x - second.x)).toBeLessThan(2);
    const leaderboard = await page.getByTestId('student-leaderboard').boundingBox();
    expect(leaderboard.y + leaderboard.height).toBeLessThanOrEqual(hero.y);
    await expect(page.getByRole('tab', { name: 'Trò chơi', exact: true })).toHaveAttribute('aria-selected', 'true');
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await cards.first().scrollIntoViewIfNeeded();
  await info.attach('catalog grid', { body: await page.screenshot({ path: info.outputPath('catalog.png') }), contentType: 'image/png' });
  if (isMobile) {
    await featured.getByRole('heading', { name: 'Đường đua sao', exact: true }).tap();
    await expect(page).toHaveURL(`${sites.portal.origin}/study/games/arithmetic-quest`);
    await expect(page.getByRole('button', { name: 'Bắt đầu đường đua', exact: true })).toBeVisible();
  }
});

test('games leaderboard retries, pages and finds the student using the existing private alias', async ({ page, app, isMobile }) => {
  app.realStudent = true;
  const pageSize = isMobile ? 3 : 5;
  app.studentProfile = makeStudentProfile({ leaderboardVisible: true, publicAlias: 'Hươu Sao', displayName: 'Tên riêng của em' });
  let failed = true;
  const rank = { name: 'Sắt III', masterStars: 0, progress: 1, goal: 3 };
  const entries = Array.from({ length: 12 }, (_, i) => ({ position: i + 1,
    alias: i === 11 ? app.studentProfile.publicAlias : `Bí danh ${i + 1}`, avatar: 'star', stars: i === 11 ? 0 : 20 - i, rank, self: i === 11 }));
  await page.route('**/api/v1/student/leaderboard*', route => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get('gameStarsOnly') !== 'true') return route.fallback();
    expect(query.get('allGrades')).toBe('true');
    expect(Number(query.get('pageSize'))).toBe(pageSize);
    if (failed) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
    const page = Number(query.get('page'));
    return route.fulfill({ json: { gradeLevel: null, ownPosition: 12, ownEntry: entries[11], page,
      totalPages: Math.ceil(entries.length / pageSize), entries: entries.slice((page - 1) * pageSize, page * pageSize) } });
  });
  await page.setViewportSize({ width: isMobile ? 390 : 1440, height: isMobile ? 844 : 900 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games`);
  const board = page.getByTestId('student-leaderboard');
  await expect(page.getByText('Phần thưởng đã nhận', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Lượt chơi gần đây', { exact: true })).toHaveCount(0);
  await expect(page.locator(isMobile ? '[data-student-game-mobile-ranking]' : '[data-student-game-aside]').getByTestId('student-leaderboard')).toHaveCount(1);
  await expect(board.getByText('Chưa mở được bảng xếp hạng', { exact: true })).toBeVisible();
  failed = false;
  await board.getByRole('button', { name: 'Tải lại bảng xếp hạng', exact: true }).click();
  await expect(board.getByTestId('leaderboard-entry')).toHaveCount(pageSize);
  await expect(board.getByRole('button', { name: 'Trang xếp hạng trước', exact: true })).toBeDisabled();
  await board.getByRole('button', { name: 'Trang xếp hạng sau', exact: true }).click();
  await expect(board.getByText(isMobile ? 'Trang 2/4' : 'Trang 2/3', { exact: true })).toBeVisible();
  await expect(board.getByTestId('leaderboard-own-entry').getByLabel('Vị trí 12', { exact: true })).toBeVisible();
  const ownEntry = board.getByTestId('leaderboard-own-entry');
  await expect(ownEntry.getByText('0 sao', { exact: true })).toBeVisible();
  await expect(board.getByTestId('leaderboard-entry').first().getByLabel(`Vị trí ${pageSize + 1}`, { exact: true })).toBeVisible();
  await board.getByRole('button', { name: 'Xem vị trí của em', exact: true }).click();
  await expect(board.getByText(isMobile ? 'Trang 4/4' : 'Trang 3/3', { exact: true })).toBeVisible();
  await expect(board.getByTestId('leaderboard-entry')).toHaveCount(isMobile ? 3 : 2);
  await expect(board.getByTestId('leaderboard-entry').last()).toContainText('Hươu Sao');
  await expect(board).not.toContainText(app.studentProfile.displayName);
  await expect(board.getByRole('button', { name: 'Trang xếp hạng sau', exact: true })).toBeDisabled();
  await board.getByRole('button', { name: 'Trang xếp hạng trước', exact: true }).click();
  await expect(board.getByText(isMobile ? 'Trang 3/4' : 'Trang 2/3', { exact: true })).toBeVisible();
  await expect(board.getByTestId('leaderboard-entry')).toHaveCount(pageSize);
  await expect(board.getByTestId('leaderboard-entry').last().getByLabel(isMobile ? 'Vị trí 9' : 'Vị trí 10', { exact: true })).toBeVisible();
  const list = page.getByTestId('game-leaderboard-rows');
  await list.focus();
  expect(await list.evaluate(element => element.scrollHeight <= element.clientHeight + 1), 'Rank rows must fit without scrolling').toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('games leaderboard reaches every page and jumps to the student', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'Desktop leaderboard pagination.');
  app.realStudent = true;
  app.studentProfile = makeStudentProfile({ leaderboardVisible: true, publicAlias: 'Hươu Sao' });
  const rank = { name: 'Sắt III', masterStars: 0, progress: 1, goal: 3 };
  const entries = Array.from({ length: 22 }, (_, i) => ({ position: i + 1,
    alias: i === 16 ? 'Hươu Sao' : `Bí danh ${i + 1}`, avatar: 'star', stars: 30 - i, rank, self: i === 16 }));
  await page.route('**/api/v1/student/leaderboard*', route => {
    const page = Number(new URL(route.request().url()).searchParams.get('page'));
    return route.fulfill({ json: { gradeLevel: null, ownPosition: 17, ownEntry: entries[16], page, totalPages: 5, entries: entries.slice((page - 1) * 5, page * 5) } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games`);
  const board = page.getByTestId('student-leaderboard');
  const rows = board.getByTestId('leaderboard-entry');
  await expect(rows).toHaveCount(5);
  await expect(rows.getByText('Em', { exact: true })).toHaveCount(0);
  const pinned = board.getByTestId('leaderboard-own-entry');
  await expect(pinned.getByLabel('Vị trí 17', { exact: true })).toBeVisible();
  const firstBackground = await rows.first().evaluate(row => getComputedStyle(row).backgroundColor);
  await board.getByRole('button', { name: 'Xem vị trí của em', exact: true }).click();
  await expect(board.getByText('Trang 4/5', { exact: true })).toBeVisible();
  await expect(board.getByTestId('leaderboard-entry')).toHaveCount(5);
  const self = rows.nth(1);
  await expect(self).toContainText('Hươu Sao');
  await expect(pinned.getByText('Em', { exact: true })).toBeVisible();
  await expect(rows.getByText('Em', { exact: true })).toHaveCount(0);
  expect(await pinned.evaluate(row => getComputedStyle(row).backgroundColor)).not.toBe(firstBackground);
  await board.getByRole('button', { name: 'Trang xếp hạng trước', exact: true }).click();
  await expect(board.getByTestId('leaderboard-entry').first().getByLabel('Vị trí 11', { exact: true })).toBeVisible();
  for (const [number, position, count] of [[4,16,5], [5,21,2]]) {
    await board.getByRole('button', { name: 'Trang xếp hạng sau', exact: true }).click();
    await expect(board.getByText(`Trang ${number}/5`, { exact: true })).toBeVisible();
    await expect(board.getByTestId('leaderboard-entry')).toHaveCount(count);
    await expect(board.getByTestId('leaderboard-entry').first().getByLabel(`Vị trí ${position}`, { exact: true })).toBeVisible();
  }
  await expect(board.getByRole('button', { name: 'Trang xếp hạng sau', exact: true })).toBeDisabled();
});

test('desktop catalog restores its columns after a compact resize and keeps the leaderboard beside the banner', async ({ page, context, app, isMobile }, info) => {
  test.skip(isMobile, 'Desktop resize regression.');
  app.realStudent = true;
  await context.addInitScript(() => {
    const studentId = '550e8400-e29b-41d4-a716-446655440000';
    for (const gameId of ['race-to-finish', 'terrain-racing', 'energy-defense', 'planet-rescue', 'block-island']) {
      localStorage.setItem(`@mathvisionkid:training:v1:${studentId}:${gameId}:host-results`, JSON.stringify({
        schemaVersion: 1, events: [], results: [{ schemaVersion: 1, studentId, gameId,
          sessionId: `catalog-${gameId}`, eventId: `catalog-${gameId}:result:v1`,
          status: 'abandoned', score: 1234567, syncStatus: 'local-only', skillsPracticed: [] }],
      }));
    }
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/games`);
  const overview = page.locator('[data-student-game-overview]');
  const featured = page.getByTestId('game-star-quest');
  const aside = page.locator('[data-student-game-aside]');
  const libraryHeading = page.getByRole('heading', { name: 'Chọn trò luyện toán', exact: true });
  await expect(page.getByTestId('student-leaderboard')).toBeVisible();
  const assertColumns = async () => {
    await expect(overview).toBeVisible();
    await expect.poll(async () => {
      const hero = await featured.boundingBox(), side = await aside.boundingBox();
      return Boolean(hero && side && side.x >= hero.x + hero.width && Math.abs(side.y - hero.y) < 2 && Math.abs(side.height - hero.height) < 2);
    }).toBe(true);
  };
  await assertColumns();
  await info.attach('Expanded menu', { body: await page.screenshot(), contentType: 'image/png' });
  await page.setViewportSize({ width: 600, height: 850 });
  await expect(page.getByRole('heading', { name: 'Khu trò chơi', exact: true })).toBeVisible();
  await expect(libraryHeading).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(libraryHeading).toBeVisible();
  await assertColumns();
  await page.getByRole('button', { name: 'Thu gọn menu', exact: true }).click();
  await assertColumns();
  await info.attach('Collapsed menu', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Mở rộng menu', exact: true }).click();
  await assertColumns();
  await expect(page.getByTestId('game-recent-list')).toHaveCount(0);
  await expect(page.getByText('Phần thưởng đã nhận', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('mobile bottom navigation fits five destinations and opens Games from the current tab', async ({ page, app, isMobile }, info) => {
  test.skip(!isMobile, 'Mobile web navigation.');
  app.realStudent = true;
  await page.setViewportSize({ width: 320, height: 700 });
  await login(page, 'STUDENT');
  const bar = page.getByRole('tablist');
  const labels = ['Trang chủ', 'Bài học', 'Trò chơi', 'Thành tích', 'Của em'];
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(bar.getByRole('tab')).toHaveCount(5);
    for (const label of labels) {
      const item = bar.getByRole('tab', { name: label, exact: true });
      await expect(item.getByText(label, { exact: true })).toBeVisible();
      const box = await item.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await item.getByText(label, { exact: true }).evaluate(node => node.scrollWidth - node.clientWidth))
        .toBeLessThanOrEqual(1);
    }
    await page.screenshot({ path: info.outputPath(`student-mobile-bottom-navigation-${width}.png`) });
  }
  await expect(page.getByTestId('student-leaderboard')).toHaveCount(0);
  await bar.getByRole('tab', { name: 'Bài học', exact: true }).tap();
  await expect(page).toHaveURL(/\/study\/lessons$/);
  await bar.getByRole('tab', { name: 'Bài học', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(bar.getByRole('tab', { name: 'Trò chơi', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/study\/games\?from=student-tabs$/);
  await expect(page.getByRole('heading', { name: 'Khu trò chơi', exact: true })).toBeVisible();
  const board = page.getByTestId('student-leaderboard');
  await expect(board.getByText('Sao trò chơi', { exact: true })).toBeVisible();
  await expect(board.getByRole('button', { name: /^(Toàn trường|Khối)/ })).toHaveCount(0);
  await expect(bar.getByRole('tab')).toHaveCount(5);
  await expect(bar.getByRole('tab', { name: 'Trò chơi', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Quay lại', exact: true }).tap();
  await expect(page).toHaveURL(/\/study\/lessons$/);
  await bar.getByRole('tab', { name: 'Trò chơi', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Khu trò chơi', exact: true })).toBeVisible();
  await bar.getByRole('tab', { name: 'Thành tích', exact: true }).tap();
  await expect(page).toHaveURL(/\/study\/achievements$/);
  await expect(bar.getByRole('tab', { name: 'Thành tích', exact: true })).toHaveAttribute('aria-selected', 'true');
  await bar.getByRole('tab', { name: 'Trò chơi', exact: true }).tap();
  // The Games screen mounts its own bar. Wait for it before tapping Home.
  await expect(page).toHaveURL(/\/study\/games\?from=student-tabs$/);
  await expect(bar.getByRole('tab', { name: 'Trò chơi', exact: true })).toHaveAttribute('aria-selected', 'true');
  await bar.getByRole('tab', { name: 'Trang chủ', exact: true }).tap();
  await expect(page).toHaveURL(/\/study\/$/);
  await expect(bar.getByRole('tab', { name: 'Trang chủ', exact: true })).toHaveAttribute('aria-selected', 'true');
  const homePage = page.getByTestId('student-page-scroll').filter({ has: page.getByTestId('home-hero') });
  await expect(homePage.getByTestId('student-leaderboard')).toHaveCount(0);
});

test('returning to a mobile navigation destination opens it at the top', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'Mobile web navigation.');
  app.realStudent = true;
  await page.setViewportSize({ width: 390, height: 700 });
  await login(page, 'STUDENT');
  const activePage = page.locator('[data-testid="student-page-scroll"]:not([inert] *):not([aria-hidden="true"] *)')
    .filter({ visible: true });
  const destination = name => page.getByRole('tab', { name, exact: true });
  const scrollTop = () => activePage.evaluate(element => element.scrollTop);
  const open = async name => {
    await destination(name).tap();
    await expect(destination(name)).toHaveAttribute('aria-selected', 'true');
    await expect(activePage).toHaveCount(1);
  };
  const scrollDown = async () => {
    await activePage.evaluate(element => { element.scrollTop = 400; });
    await expect.poll(scrollTop).toBeGreaterThan(100);
  };

  await expect(page.getByTestId('home-hero')).toBeVisible();
  await scrollDown();
  await open('Trò chơi');
  await scrollDown();
  await open('Trang chủ');
  await expect.poll(scrollTop).toBe(0);
  await open('Trò chơi');
  await expect.poll(scrollTop).toBe(0);
  await page.getByRole('button', { name: 'Quay lại', exact: true }).tap();
  await expect(destination('Trang chủ')).toHaveAttribute('aria-selected', 'true');

  for (const name of ['Bài học', 'Thành tích', 'Của em']) {
    await open(name);
    await scrollDown();
    await open('Trang chủ');
    await open(name);
    await expect.poll(scrollTop).toBe(0);
  }
});
