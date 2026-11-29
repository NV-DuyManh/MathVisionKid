import { test, expect, sites, login } from '../browser/fixtures.mjs';

const home = `${sites.portal.origin}/study/`;
const screens = [
  ['', 'Tiện ích nhanh'],
  ['lessons', 'Toán lớp 5'],
  ['achievements', 'Bảng xếp hạng'],
  ['profile', 'Kết quả theo hoạt động'],
  ['saved', 'Những bài học của em'],
  ['quiz', 'Chưa có câu đố mới'],
  ['games', /^Khu trò chơi(?: toán học)?$/],
  ['account', 'Quyền riêng tư'],
];

function verticalScrollbar(heading) {
  return heading.evaluate(element => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') return style.scrollbarWidth;
    }
    return null;
  });
}

for (const [path, name] of screens) {
  test(`student scrollbar follows the device and viewport at /study/${path}`, async ({ page, app, isMobile }) => {
    app.realStudent = true;
    await page.setViewportSize(isMobile ? { width: 390, height: 620 } : { width: 1366, height: 620 });
    await login(page, 'STUDENT');
    await expect(page.getByRole('heading', { name: 'Tiện ích nhanh', exact: true })).toBeVisible();
    if (path) await page.goto(home + path);

    const heading = page.getByRole('heading', { name, exact: true });
    await expect(heading).toBeVisible();
    await expect.poll(() => verticalScrollbar(heading)).toBe(isMobile ? 'none' : 'auto');

    if (path === 'lessons') {
      await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 520, height: 650 });
      await expect.poll(() => verticalScrollbar(heading)).toBe('none');
      if (!isMobile) {
        await page.setViewportSize({ width: 768, height: 650 });
        await expect.poll(() => verticalScrollbar(heading)).toBe('auto');
      }
    }
  });
}
