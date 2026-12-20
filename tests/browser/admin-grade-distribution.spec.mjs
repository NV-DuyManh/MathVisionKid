import { test, expect, login } from './fixtures.mjs';

test('admin grade distribution shows grade counts and handles refresh and request failure', async ({ page, app }) => {
  const empty = Array.from({ length: 5 }, (_, index) => ({ grade: index + 1, students: 0, classes: 0 }));
  let grades = empty.map((row) => row.grade === 2 ? { ...row, students: 17, classes: 3 } : row);
  let failed = true;
  app.responses.set('GET /admin/dashboard/grades', ({ json }) =>
    failed ? json({ message: 'Unavailable' }, 503) : json({ grades }));

  await login(page, 'ADMIN');

  const region = page.getByRole('region', { name: 'Phân bố theo khối' });
  await expect(region.getByText('Không tải được số liệu theo khối.')).toBeVisible();
  await expect(region.getByRole('table')).toHaveCount(0);

  failed = false;
  await region.getByRole('button', { name: 'Thử lại' }).click();
  const table = region.getByRole('table');
  await expect(table.getByRole('rowheader')).toHaveText(['Khối 1', 'Khối 2', 'Khối 3', 'Khối 4', 'Khối 5']);
  await expect(table.getByRole('row', { name: 'Khối 2 17 3' }).getByRole('cell')).toHaveText(['', '17', '3']);
  await expect(table.getByRole('row', { name: 'Khối 1 0 0' }).getByRole('cell')).toHaveText(['', '0', '0']);

  grades = empty;
  await page.getByRole('button', { name: 'Làm mới dữ liệu' }).click();
  await expect(region.getByText('Chưa có học sinh hoặc lớp học thuộc khối 1 đến khối 5.')).toBeVisible();
  await expect(table).toHaveCount(0);
});
