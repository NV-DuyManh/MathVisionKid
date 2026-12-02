import { test, expect, login } from './fixtures.mjs';

const populated = {
  totalStudents: 1200, activeStudents: 1080, disabledStudents: 120,
  totalTeachers: 300, activeTeachers: 240, disabledTeachers: 60,
  totalClasses: 40,
};

const empty = {
  totalStudents: 0, activeStudents: 0, disabledStudents: 0,
  totalTeachers: 0, activeTeachers: 0, disabledTeachers: 0,
  totalClasses: 0,
};

test('admin dashboard shows the API account totals and both status segments on desktop and mobile', async ({ page, app }, testInfo) => {
  app.responses.set('GET /admin/dashboard', ({ json }) => json(populated));
  await login(page, 'ADMIN');

  const composition = page.getByRole('region', { name: 'Cơ cấu tài khoản' });
  const legend = composition.getByRole('list', { name: 'Số tài khoản theo vai trò' });
  await expect(composition.getByText('1.500', { exact: true })).toBeVisible();
  await expect(legend.getByRole('listitem').filter({ hasText: 'Học sinh' })).toHaveText(/Học sinh\s*1\.200\s*80%/);
  await expect(legend.getByRole('listitem').filter({ hasText: 'Giáo viên' })).toHaveText(/Giáo viên\s*300\s*20%/);
  const ring = composition.locator('.account-donut');
  await expect(ring).toHaveAttribute('aria-hidden', 'true');
  await expect(ring).toHaveCSS('background-image', /conic-gradient\(.+80%/);
  const donutBounds = await ring.boundingBox();
  expect(donutBounds.width).toBeGreaterThan(100);
  expect(donutBounds.height).toBeCloseTo(donutBounds.width, 0);

  const status = page.getByRole('region', { name: 'Trạng thái tài khoản' });
  const students = status.getByRole('listitem').filter({ hasText: 'Học sinh' });
  const teachers = status.getByRole('listitem').filter({ hasText: 'Giáo viên' });
  await expect(students.getByText('90% được bật', { exact: true })).toBeVisible();
  await expect(students.getByText('1.080 được bật', { exact: true })).toBeVisible();
  await expect(students.getByText('120 đã khóa', { exact: true })).toBeVisible();
  await expect(teachers.getByText('80% được bật', { exact: true })).toBeVisible();
  await expect(teachers.getByText('240 được bật', { exact: true })).toBeVisible();
  await expect(teachers.getByText('60 đã khóa', { exact: true })).toBeVisible();
  const bar = students.locator('.account-status-bar');
  const barWidth = (await bar.boundingBox()).width;
  expect((await bar.locator('.account-status-bar-active').boundingBox()).width / barWidth).toBeCloseTo(0.9, 2);
  expect((await bar.locator('.account-status-bar-locked').boundingBox()).width / barWidth).toBeCloseTo(0.1, 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await expect(page.getByRole('link', { name: /Lớp học.*40.*Xem chi tiết/ })).toHaveAttribute('href', '/classes');
  await expect(page.getByRole('link', { name: /Tài khoản bị khóa.*180.*Xem chi tiết/ })).toHaveAttribute('href', '/users?active=false');
  await expect(page.getByRole('link', { name: 'Toàn bộ nhật ký' })).toHaveAttribute('href', '/audit');

  const screenshot = testInfo.outputPath('admin-account-charts.png');
  await composition.locator('..').screenshot({ path: screenshot, animations: 'disabled' });
  await testInfo.attach('Admin account charts (synthetic data)', { path: screenshot, contentType: 'image/png' });

  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await expect(legend.getByText('1.200', { exact: true })).toBeVisible();
    await expect(teachers.getByText('60 đã khóa', { exact: true })).toBeVisible();
  }
});

test('admin dashboard keeps zero totals distinct from missing data and renders one-role and fully locked distributions', async ({ page, app }) => {
  let counts = empty;
  app.responses.set('GET /admin/dashboard', ({ json }) => json(counts));
  await login(page, 'ADMIN');
  const composition = page.getByRole('region', { name: 'Cơ cấu tài khoản' });
  const legend = composition.getByRole('list', { name: 'Số tài khoản theo vai trò' });
  const status = page.getByRole('region', { name: 'Trạng thái tài khoản' });
  await expect(composition.getByText('0', { exact: true })).toHaveCount(3);
  await expect(composition.getByText(/%/)).toHaveCount(0);
  await expect(status.getByText('Chưa có tài khoản.', { exact: true })).toHaveCount(2);
  await expect(status.getByText(/%/)).toHaveCount(0);

  counts = { ...empty, totalTeachers: 8, disabledTeachers: 8 };
  await page.getByRole('button', { name: 'Làm mới dữ liệu' }).click();
  await expect(legend.getByRole('listitem').filter({ hasText: 'Giáo viên' })).toHaveText(/Giáo viên\s*8\s*100%/);
  await expect(legend.getByRole('listitem').filter({ hasText: 'Học sinh' })).toHaveText(/Học sinh\s*0\s*0%/);
  await expect(status.getByText('Chưa có tài khoản.', { exact: true })).toHaveCount(1);
  await expect(status.getByText('0% được bật', { exact: true })).toBeVisible();
  await expect(status.getByText('0 được bật', { exact: true })).toBeVisible();
  await expect(status.getByText('8 đã khóa', { exact: true })).toBeVisible();
});

test('admin dashboard recovers from pending, failed and inconsistent counts without inventing data', async ({ page, app }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let counts = null;
  app.responses.set('GET /admin/dashboard', async ({ json, reject }) => {
    await gate;
    return counts ? json(counts) : reject(503);
  });
  const composition = page.getByRole('region', { name: 'Cơ cấu tài khoản' });
  const status = page.getByRole('region', { name: 'Trạng thái tài khoản' });
  const refresh = page.getByRole('button', { name: 'Làm mới dữ liệu' });
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true });
  try {
    await login(page, 'ADMIN');
    await expect(composition.locator('..')).toHaveAttribute('aria-busy', 'true');
    await expect(refresh).toBeDisabled();
    await expect(composition.getByRole('list')).toHaveCount(0);
    release();
    await expect(page.getByRole('alert')).toContainText('Máy chủ đang gặp sự cố');
    await expect(composition.getByText('Chưa có số liệu cơ cấu tài khoản.')).toBeVisible();
    await expect(status.getByText('Chưa có số liệu trạng thái tài khoản.')).toBeVisible();

    counts = { ...populated, totalStudents: null, disabledStudents: -1, disabledTeachers: 15 };
    await retry.click();
    await expect(status.getByText('Số liệu trạng thái chưa nhất quán.')).toHaveCount(2);
    await expect(composition.getByRole('list')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Tài khoản bị khóa.*—.*Xem chi tiết/ })).toBeVisible();

    counts = { ...populated, activeStudents: 1201, disabledStudents: -1 };
    await refresh.click();
    await expect(composition.getByText('1.500', { exact: true })).toBeVisible();
    await expect(status.getByText('Số liệu trạng thái chưa nhất quán.')).toHaveCount(1);
    await expect(status.getByText('80% được bật', { exact: true })).toBeVisible();

    counts = populated;
    await refresh.click();
    await expect(status.getByText('90% được bật', { exact: true })).toBeVisible();

    counts = null;
    await refresh.click();
    await expect(page.getByText('Đang hiển thị số liệu từ lần tải thành công gần nhất.')).toBeVisible();
    await expect(composition.getByText('1.500', { exact: true })).toBeVisible();
    counts = empty;
    await retry.click();
    await expect(composition.getByText('0', { exact: true })).toHaveCount(3);
    await expect(page.getByText('Đang hiển thị số liệu từ lần tải thành công gần nhất.')).toHaveCount(0);
  } finally {
    release();
  }
});
