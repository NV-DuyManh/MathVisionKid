import { randomUUID } from 'node:crypto';
import { test, expect, sites, login, makeStudentProfile } from '../browser/fixtures.mjs';

test.use({ timezoneId: 'UTC' });

for (const width of [360, 390, 430, 768, 1024, 1280, 1440]) {
  test(`leaderboard and privacy controls at ${width}px`, async ({ page, app, isMobile }, testInfo) => {
    const showNewBoard = !isMobile && width >= 768;
    app.realStudent = true;
    const rank = { name: 'Sắt III', masterStars: 0, progress: 1, goal: 3 };
    let profile = {
      displayName: 'Tên riêng của em', gradeLevel: 5, joinedAt: null, classrooms: [], avatar: 'star',
      leaderboardVisible: true, leaderboardNameHidden: true, leaderboardPhotoVisible: false,
      publicAlias: 'Hươu Sao', selectedTitle: null, privacyRevision: randomUUID(),
      stars: 1, rank, highestRank: rank.name, position: 1,
      stats: { lessons: 1, quizzes: 0, games: 0, days: 1, week: 1, month: 1, today: 1, streak: 1 },
      titles: [
        { id: 'first', name: 'Tân Binh Tri Thức', rarity: 'Phổ biến', description: 'Hoàn thành bài học đầu tiên', unlocked: true, progress: 1, goal: 1 },
        { id: 'quiz', name: 'Trúc Cơ', rarity: 'Hiếm', description: 'Giải đúng 5 Quiz', unlocked: false, progress: 2, goal: 5 },
      ],
      history: [{ source: 'LESSON', completedAt: '2026-11-24T20:00:00Z', stars: 1 }],
    };
    await page.route('**/api/v1/student/profile', async route => {
      if (route.request().method() === 'PUT') profile = { ...profile, ...route.request().postDataJSON() };
      await route.fulfill({ json: profile });
    });
    await page.route('**/api/v1/student/leaderboard*', route => {
      const params = new URL(route.request().url()).searchParams;
      expect(params.get('allGrades')).toBe('true');
      expect(params.get('pageSize')).toBe(showNewBoard ? '5' : '3');
      const leaders = [
        { position: 1, alias: 'Mèo Mun', avatar: 'moon', stars: 12, rank: { ...rank, name: 'Bạc III' }, self: false },
        { position: 2, alias: 'Sóc Nâu', avatar: 'leaf', stars: 8, rank: { ...rank, name: 'Đồng I' }, self: false },
      ];
      if (profile.leaderboardVisible) leaders.push({ position: 3, alias: profile.publicAlias, avatar: 'star', stars: 1, rank, self: true });
      return route.fulfill({ json: { gradeLevel: null, ownPosition: profile.leaderboardVisible ? 3 : null, entries: leaders } });
    });
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    const homeRows = page.getByTestId('home-leaderboard-entry');
    if (showNewBoard) await expect(homeRows).toContainText(['Mèo Mun', 'Sóc Nâu', 'Hươu Sao']);
    else await expect(page.getByTestId('student-leaderboard')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xem bảng xếp hạng', exact: true })).toHaveCount(0);
    await page.goto(`${sites.portal.origin}/study/achievements`);
    await expect(page.getByRole('heading', { name: 'Bảng xếp hạng', exact: true })).toBeVisible();
    const boardScope = page.getByRole('button', { name: 'Toàn trường', exact: true });
    await expect(boardScope).toBeVisible();
    await expect(page.getByText('Bài đã hoàn thành', { exact: true })).toBeVisible();
    await expect(page.getByText('Quiz giải đúng', { exact: true })).toBeVisible();
    await expect(page.getByText('Lượt chơi đạt yêu cầu', { exact: true })).toBeVisible();
    if (width < 768) await expect(page.getByRole('heading', { name: 'Em đang dùng bí danh', exact: true })).toBeVisible();
    await expect(page.getByTestId('leaderboard-entry')).toContainText(['Mèo Mun', 'Sóc Nâu', 'Hươu Sao']);
    await expect(page.getByTestId('leaderboard-entry').last()).not.toContainText(profile.displayName);
    await expect(page.getByTestId('achievement-rank-card')).not.toContainText(profile.displayName);
    await expect(page.getByText('03:00 · 25/11/2026', { exact: true })).toBeVisible();
    const pagination = page.getByTestId('leaderboard-pagination');
    await expect(pagination.getByText('Trang 1/1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await testInfo.attach(`achievements-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
    if (width < 768) {
      await page.getByRole('button', { name: 'Đổi quyền riêng tư', exact: true }).click();
    } else {
      await expect(page.getByRole('button', { name: 'Đổi quyền riêng tư', exact: true })).toHaveCount(0);
      await page.getByRole('link', { name: 'Mở trang Của em', exact: true }).click();
      await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ', exact: true }).click();
      await expect(page).toHaveURL(/\/study\/account$/);
    }
    await page.getByRole('switch', { name: 'Tham gia bảng xếp hạng', exact: true }).click();
    await expect(page.getByText('Em đang ẩn khỏi bảng xếp hạng. Thành tích vẫn được lưu trong tài khoản của em.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await expect(page.getByText('Đã lưu hồ sơ của em.', { exact: true })).toBeVisible();
    await page.goto(`${sites.portal.origin}/study/achievements`);
    if (width < 768) await expect(page.getByRole('heading', { name: 'Em đang ẩn khỏi bảng xếp hạng', exact: true })).toBeVisible();
    await expect(page.getByText('Em chưa tham gia bảng xếp hạng', { exact: true })).toBeVisible();
    // Expo retains the previous, aria-hidden stack screen after opening a fresh tab route.
    await expect(page.getByTestId('leaderboard-entry').filter({ visible: true })).toHaveCount(2);
    await expect(page.getByTestId('leaderboard-entry').getByText('Hươu Sao', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test('retries ranking and locates the student', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  const rank = { name: 'Sắt III', masterStars: 0, progress: 1, goal: 3 };
  const profile = {
    displayName: 'Tên riêng của em', gradeLevel: 5, joinedAt: null, classrooms: [], avatar: 'star',
    leaderboardVisible: true, leaderboardNameHidden: true, leaderboardPhotoVisible: false,
    publicAlias: 'Hươu Sao', selectedTitle: null, privacyRevision: randomUUID(),
    stars: 1, rank, highestRank: rank.name, position: 12,
    stats: { lessons: 1, quizzes: 0, games: 0, days: 1, week: 1, month: 1, today: 1, streak: 1 }, titles: [], history: [],
  };
  const entries = Array.from({ length: 12 }, (_, index) => ({ position: index + 1,
    alias: index === 11 ? profile.publicAlias : `Bí danh ${index + 1}`, avatar: 'star', stars: 20 - index, rank, self: index === 11 }));
  let gradeLevel = 4;
  await page.route('**/api/v1/student/profile', route => route.fulfill({ json: profile }));
  await page.route('**/api/v1/student/leaderboard*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('pageSize')).toBe('3');
    const page = Number(params.get('page'));
    return route.fulfill({ json: { gradeLevel, ownPosition: 12, ownEntry: entries[11], page, totalPages: 4,
      entries: entries.slice((page - 1) * 3, page * 3) } });
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/achievements`);
  await expect(page.getByText('Chưa mở được bảng xếp hạng', { exact: true })).toBeVisible();
  await expect(page.getByTestId('leaderboard-entry')).toHaveCount(0);
  gradeLevel = null;
  await page.getByRole('button', { name: 'Tải lại bảng xếp hạng', exact: true }).click();
  const rows = page.getByTestId('leaderboard-entry');
  const pagination = page.getByTestId('leaderboard-pagination');
  const previous = pagination.getByRole('button', { name: 'Trang xếp hạng trước' });
  const next = pagination.getByRole('button', { name: 'Trang xếp hạng sau' });
  await expect(rows).toHaveCount(3);
  await expect(pagination.getByText('Trang 1/4')).toBeVisible();
  await expect(previous).toBeDisabled();
  await page.getByRole('button', { name: 'Xem vị trí của em', exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Bí danh 10');
  await expect(rows.last()).toContainText('Hươu Sao');
  await expect(rows.last()).not.toContainText(profile.displayName);
  await expect(pagination.getByText('Trang 4/4')).toBeVisible();
  await expect(next).toBeDisabled();
  await rows.last().scrollIntoViewIfNeeded();
  await testInfo.attach('leaderboard-private-self-last-page', { body: await page.screenshot(), contentType: 'image/png' });
  await previous.click();
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Bí danh 7');
  await next.click();
  await expect(rows.last()).toContainText('Hươu Sao');
});

test('the three web leaderboards share school and grade scopes and keep five-row pagination in place', async ({ page, app, isMobile }, info) => {
  test.skip(isMobile, 'The shared leaderboard layout is for laptop browsers.');
  app.realStudent = true;
  app.studentProfile = makeStudentProfile({ leaderboardVisible: true, gradeLevel: 5, publicAlias: 'Bạn 1' });
  const { rank } = app.studentProfile;
  await page.route('**/api/v1/student/rank-milestones', route => route.fulfill({
    json: [{ name: rank.name, stars: 0, top: null, scheme: rank.scheme ?? 1 }],
  }));
  const all = Array.from({ length: 12 }, (_, index) => ({
    position: index + 1, alias: `Bạn ${index + 1}`, avatar: 'star', stars: 15 - index, rank, self: index === 0,
  }));
  const pending = Promise.withResolvers();
  let pageTwoRequests = 0;
  await page.route('**/api/v1/student/leaderboard*', async route => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('pageSize')).toBe('5');
    expect(query.has('classroom')).toBe(false);
    const pageNumber = Number(query.get('page'));
    if (!query.has('allGrades')) {
      return route.fulfill({ json: { gradeLevel: 5, page: 1, totalPages: 1, entries: [
        { ...all[0], alias: 'Bạn khối năm', self: false },
        { ...all[1], alias: 'Bạn chưa có sao', stars: 0 },
      ] } });
    }
    expect(query.get('allGrades')).toBe('true');
    if (pageNumber === 2) {
      pageTwoRequests += 1;
      await pending.promise;
    }
    return route.fulfill({ json: { gradeLevel: null, page: pageNumber, totalPages: 3, ownPosition: 1, ownEntry: all[0],
      entries: all.slice((pageNumber - 1) * 5, pageNumber * 5) } });
  });

  await page.setViewportSize({ width: 1366, height: 768 });
  await login(page, 'STUDENT');
  const board = page.getByTestId('student-leaderboard');
  const homeRows = board.getByTestId('home-leaderboard-entry');
  await expect(homeRows).toHaveCount(5);
  const pinned = board.getByTestId('leaderboard-own-entry');
  await expect(pinned.getByLabel('Vị trí 1')).toBeVisible();
  await expect(homeRows.getByText('Em', { exact: true })).toHaveCount(0);
  const next = board.getByRole('button', { name: 'Trang xếp hạng sau' });
  await next.scrollIntoViewIfNeeded();
  const initial = await board.boundingBox();
  try {
    await next.evaluate(button => { button.click(); button.click(); });
    await expect(next).toBeDisabled();
    await expect(homeRows.first()).toContainText('Bạn 1');
    expect(await board.boundingBox()).toEqual(initial);
  } finally {
    pending.resolve();
  }
  await expect(board.getByText('Trang 2/3')).toBeVisible();
  await expect(homeRows.first()).toContainText('Bạn 6');
  await expect(pinned.getByLabel('Vị trí 1')).toBeVisible();
  await expect(pinned.getByText('Em', { exact: true })).toBeVisible();
  expect(pageTwoRequests).toBe(1);
  expect(await board.boundingBox()).toEqual(initial);
  await expect(page).toHaveURL(`${sites.portal.origin}/study/`);

  for (const path of ['', 'achievements', 'games']) {
    if (path) await page.goto(`${sites.portal.origin}/study/${path}`);
    await board.getByRole('button', { name: 'Khối 5', exact: true }).click();
    await expect(board.getByText('Bạn khối năm')).toBeVisible();
    await expect(board.getByText('Bạn chưa có sao')).toBeVisible();
    const help = board.getByRole('button', { name: 'Xem các bậc xếp hạng', exact: true });
    if (!path) {
      await expect(help).toHaveCount(0);
    } else {
      await help.hover();
      await expect(help).toHaveCSS('background-color', 'rgba(40, 16, 90, 0.333)');
      await expect(help.locator('> *').first()).toHaveCSS('color', 'rgb(255, 255, 255)');
      await help.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Các bậc xếp hạng' })).toBeVisible();
      await page.getByRole('button', { name: 'Đóng Các bậc xếp hạng' }).click();
    }
    await expect(pinned).toHaveCount(0);
    expect((await board.getByRole('list', { name: 'Danh sách bảng xếp hạng' }).boundingBox()).height).toBeLessThan(100);
    await info.attach(`leaderboard-${path || 'home'}`, { body: await board.screenshot(), contentType: 'image/png' });
    await board.getByRole('button', { name: 'Toàn trường', exact: true }).click();
    await expect(board.getByText('Trang 1/3')).toBeVisible();
    await expect(pinned.getByText('Bạn 1', { exact: true })).toBeVisible();
  }
});

test('saving visible name and photo refreshes the all-grades board on return', async ({ page, app, isMobile }) => {
  app.realStudent = true;
  const avatar = 'https://lh3.googleusercontent.com/a/synthetic-leaderboard-avatar';
  app.studentProfile = makeStudentProfile({ displayName: 'Tên em đã chọn', avatarPhoto: avatar,
    leaderboardVisible: true, leaderboardShareAllGrades: false });
  await page.route(avatar, route => route.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#8264c7"/></svg>' }));
  await page.route('**/api/v1/student/leaderboard*', route => {
    expect(new URL(route.request().url()).searchParams.get('includeSharedIdentity')).toBe('true');
    const profile = app.studentProfile;
    const shared = profile.leaderboardShareAllGrades;
    const entry = { position: 1, alias: shared && !profile.leaderboardNameHidden ? profile.displayName : profile.publicAlias,
      avatar: profile.avatar, avatarPhoto: shared && profile.leaderboardPhotoVisible ? avatar : undefined,
      stars: 1, rank: profile.rank, self: true };
    return route.fulfill({ json: { gradeLevel: null, page: 1, totalPages: 1,
      ownPosition: profile.leaderboardVisible ? 1 : null, entries: profile.leaderboardVisible ? [entry] : [] } });
  });
  await login(page, 'STUDENT');
  if (isMobile) {
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Thành tích', exact: true }).click();
  }
  const home = page.getByTestId(isMobile ? 'leaderboard-entry' : 'home-leaderboard-entry');
  await expect(home).toContainText(app.studentProfile.publicAlias);
  await expect(home.locator(`img[src="${avatar}"]`)).toHaveCount(0);
  await page.goto(`${sites.portal.origin}/study/account`);
  const showName = page.getByRole('switch', { name: 'Hiện tên trên bảng xếp hạng', exact: true });
  const showPhoto = page.getByRole('switch', { name: 'Hiện ảnh hồ sơ trên bảng xếp hạng', exact: true });
  const participate = page.getByRole('switch', { name: 'Tham gia bảng xếp hạng', exact: true });
  const save = page.getByRole('button', { name: 'Lưu thay đổi', exact: true });
  await showName.click();
  await showPhoto.click();
  await expect(showName).toBeChecked();
  await expect(showPhoto).toBeChecked();
  await save.click();
  await expect(page.getByText('Đã lưu hồ sơ của em.')).toBeVisible();
  expect(app.studentProfile.leaderboardShareAllGrades).toBe(true);
  await page.goBack();
  await expect(home).toContainText(app.studentProfile.displayName);
  await expect(home.locator(`img[src="${avatar}"]`)).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/account`);
  await participate.click();
  for (const toggle of [participate, showName, showPhoto]) await expect(toggle).not.toBeChecked();
  await save.click();
  await expect(page.getByText('Đã lưu hồ sơ của em.')).toBeVisible();
  expect(app.studentProfile).toMatchObject({ leaderboardVisible: false, leaderboardNameHidden: true,
    leaderboardPhotoVisible: false, leaderboardShareAllGrades: false });
  await page.goBack();
  await expect(page.getByText('Em chưa tham gia bảng xếp hạng')).toBeVisible();
  await expect(home).toHaveCount(0);
});
