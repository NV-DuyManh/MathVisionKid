import { randomUUID } from 'node:crypto';
import { test, expect, sites, login } from '../browser/fixtures.mjs';

test.use({ timezoneId: 'UTC' });

for (const width of [360, 390, 430, 768, 1024, 1280, 1440]) {
  test(`leaderboard and privacy controls at ${width}px`, async ({ page, app }, testInfo) => {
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
      expect(new URL(route.request().url()).searchParams.get('allGrades')).toBe('true');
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
    if (width >= 768) {
      await expect(page.getByText('Tất cả khối', { exact: true })).toBeVisible();
      await expect(page.getByText('Mèo Mun', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Xem bảng xếp hạng', exact: true }).click();
    } else {
      await page.goto(`${sites.portal.origin}/study/achievements`);
    }
    await expect(page.getByRole('heading', { name: 'Bảng xếp hạng', exact: true })).toBeVisible();
    await expect(page.getByText('Tất cả khối · Theo tổng số sao', { exact: true })).toBeVisible();
    if (width < 768) await expect(page.getByRole('heading', { name: 'Em đang dùng bí danh', exact: true })).toBeVisible();
    await expect(page.getByTestId('leaderboard-entry')).toContainText(['Mèo Mun', 'Sóc Nâu', 'Hươu Sao']);
    await expect(page.getByTestId('leaderboard-entry').last()).not.toContainText(profile.displayName);
    await expect(page.getByTestId('achievement-rank-card')).not.toContainText(profile.displayName);
    await expect(page.getByText('03:00 · 25/11/2026', { exact: true })).toBeVisible();
    await expect(page.getByTestId('leaderboard-pagination')).toHaveCount(0);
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
    alias: index === 11 ? profile.displayName : `Bí danh ${index + 1}`, avatar: 'star', stars: 20 - index, rank, self: index === 11 }));
  let gradeLevel = 4;
  await page.route('**/api/v1/student/profile', route => route.fulfill({ json: profile }));
  await page.route('**/api/v1/student/leaderboard*', route => {
    const page = Number(new URL(route.request().url()).searchParams.get('page'));
    return route.fulfill({ json: { gradeLevel, ownPosition: 12, page, totalPages: 2, entries: entries.slice((page - 1) * 10, page * 10) } });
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
  await expect(rows).toHaveCount(10);
  await expect(pagination.getByText('Trang 1/2')).toBeVisible();
  await expect(previous).toBeDisabled();
  await page.getByRole('button', { name: 'Xem vị trí của em', exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Bí danh 11');
  await expect(rows.last()).toContainText('Hươu Sao');
  await expect(rows.last()).not.toContainText(profile.displayName);
  await expect(pagination.getByText('Trang 2/2')).toBeVisible();
  await expect(next).toBeDisabled();
  await rows.last().scrollIntoViewIfNeeded();
  await testInfo.attach('leaderboard-private-self-page-two', { body: await page.screenshot(), contentType: 'image/png' });
  await previous.click();
  await expect(rows).toHaveCount(10);
  await expect(rows.first()).toContainText('Bí danh 1');
  await next.click();
  await expect(rows).toHaveCount(2);
});
