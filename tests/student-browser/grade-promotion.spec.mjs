import { randomUUID } from 'node:crypto';
import { test, expect, sites, login, makeStudentProfile, profile } from '../browser/fixtures.mjs';

test('parent confirms the next grade with PIN and a completed old-grade exercise remains available for review', async ({ page, app }, testInfo) => {
  // Exercises a saved answer, two PIN attempts, promotion and review across full page navigations.
  test.setTimeout(90000);
  app.realStudent = true;
  app.studentProfile = makeStudentProfile({ gradeLevel: 2 });
  let status = { gradeLevel: 2, revision: randomUUID(), academicYear: '2026-2027', nextGrade: 3,
    canPromote: true, blockedReason: null, nextEligibleAt: null, history: [] };
  app.responses.set('GET /student/grade', ({ json }) => json(status));
  app.responses.set('GET /student/parent-control/status', ({ json }) => json({ pinConfigured: true, dailyLimitReached: false, activityVerified: true }));
  app.responses.set('POST /student/parent-control/unlock', ({ json }) => json({ dailyMinutes: null }));
  app.responses.set('GET /student/app-usage/week', ({ json }) => json({ today: '2026-12-14', totalMillis: 0,
    days: [{ date: '2026-12-14', elapsedMillis: 0 }] }));
  app.responses.set('POST /student/parent-control/grade-promotion', ({ body, json }) => {
    if (body.pin !== '123456') return json({ error: { code: 'PARENT_PIN_INVALID' } }, 403);
    expect(body.fromGrade).toBe(2);
    expect(body.revision).toBe(status.revision);
    expect(body.operationId).toMatch(/^[\da-f-]{36}$/);
    app.studentProfile.gradeLevel = 3;
    status = { ...status, gradeLevel: 3, nextGrade: 4, revision: randomUUID(), canPromote: false,
      blockedReason: 'GRADE_SCHOOL_YEAR_LIMIT', nextEligibleAt: '2027-08-31T17:00:00Z' };
    return json(status);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/lessons?lesson=grade-2-number-1000-place`);
  await expect(page.getByRole('button', { name: 'Học lớp 2 hiện tại' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^1\.2 Luyện tập/ }).click();
  await page.getByRole('button', { name: 'Bài 1', exact: true }).click();
  await page.getByRole('textbox', { name: 'Đáp án: Bài 1', exact: true }).fill('604');
  await page.getByRole('button', { name: 'Kiểm tra đáp án: Bài 1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bài 1, đã làm đúng', exact: true })).toBeVisible();

  await page.goto(`${sites.portal.origin}/study/profile`);
  await page.getByRole('button', { name: 'Góc phụ huynh', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Mã PIN', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Xác nhận lên lớp 3', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Xác nhận lên lớp', exact: true });
  await expect(confirmation.getByRole('heading', { name: 'Nhập mã PIN', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xác nhận lên lớp 3', exact: true })).toBeFocused();
  expect(app.requests.filter(request => request.path.endsWith('/grade-promotion'))).toHaveLength(0);
  await page.getByRole('button', { name: 'Xác nhận lên lớp 3', exact: true }).click();
  await expect(confirmation).toBeVisible();
  await expect(page.getByTestId('pin-cell')).toHaveCount(6);
  const pin = page.getByLabel('Mã PIN để lên lớp', { exact: true });
  await expect(pin).toBeFocused();
  await expect(pin).toHaveAttribute('type', 'password');
  await expect(pin).toHaveAttribute('inputmode', 'numeric');
  await page.getByLabel('Mã PIN để lên lớp', { exact: true }).fill('000000');
  await page.getByRole('button', { name: 'Xác nhận lên lớp bằng PIN', exact: true }).click();
  await expect(page.getByText('Mã PIN chưa đúng. Vui lòng thử lại.', { exact: true })).toBeVisible();
  await page.getByLabel('Mã PIN để lên lớp', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Xác nhận lên lớp bằng PIN', exact: true }).click();
  await expect(page.getByText('Đã lưu lớp 3. Tiến độ, bài làm và sao được giữ nguyên.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xác nhận lên lớp 4', exact: true })).toHaveCount(0);
  const writes = app.requests.filter(request => request.path.endsWith('/grade-promotion'));
  expect(writes).toHaveLength(2);
  expect(writes[0].body.operationId).toBe(writes[1].body.operationId);

  await page.goto(`${sites.portal.origin}/study/lessons`);
  await expect(page.getByRole('button', { name: 'Học lớp 3 hiện tại' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Ôn lớp 4', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ôn lớp 2', exact: true }).click();
  await expect(page.getByText('Ôn tập không thay đổi lớp trong hồ sơ của em.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Chương 3: Các số đến 1.000$/ }).click();
  await page.getByRole('button', { name: 'Mở bài: Trăm, chục và đơn vị', exact: true }).click();
  await page.getByRole('button', { name: /^1\.2 Luyện tập/ }).click();
  await expect(page.getByRole('button', { name: 'Bài 1, đã làm đúng', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Học lớp 3 hiện tại' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Học lớp 3 hiện tại' }).click();
  await expect(page.getByRole('button', { name: 'Học lớp 3 hiện tại' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await page.screenshot({ path: testInfo.outputPath('grade-three-with-review-fixture.png'), fullPage: true });
});

test('an exempt parent can confirm successive grades and stops at grade five', async ({ page, app }) => {
  app.realStudent = true;
  app.studentProfile = makeStudentProfile({ gradeLevel: 3 });
  let status = { gradeLevel: 3, revision: randomUUID(), academicYear: '2026-2027', nextGrade: 4,
    canPromote: true, blockedReason: null, nextEligibleAt: null, cooldownDays: 0, schoolYearLimitExempt: true };
  app.responses.set('GET /student/app-usage/week', ({ json }) => json({ today: '2026-12-14', totalMillis: 0,
    days: [{ date: '2026-12-14', elapsedMillis: 0 }] }));
  app.responses.set('GET /student/grade', ({ json }) => json(status));
  app.responses.set('GET /student/parent-control/status', ({ json }) => json({ pinConfigured: true, dailyLimitReached: false, activityVerified: true }));
  app.responses.set('POST /student/parent-control/unlock', ({ json }) => json({ dailyMinutes: null }));
  app.responses.set('POST /student/parent-control/grade-promotion', ({ body, json }) => {
    expect(body.pin).toBe('123456');
    expect(body.fromGrade).toBe(status.gradeLevel);
    expect(body.revision).toBe(status.revision);
    const grade = status.gradeLevel + 1;
    app.studentProfile.gradeLevel = grade;
    status = { ...status, gradeLevel: grade, revision: randomUUID(), nextGrade: grade < 5 ? grade + 1 : null,
      canPromote: grade < 5, blockedReason: grade === 5 ? 'GRADE_MAXIMUM' : null };
    return json(status);
  });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/profile`);
  await page.getByRole('button', { name: 'Góc phụ huynh', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Mã PIN', { exact: true }).fill('123456');
  await expect(page.getByText('Mỗi lần tăng một lớp, tối đa đến lớp 5. Tài khoản này được miễn giới hạn một lần mỗi năm học và thời gian chờ 90 ngày.', { exact: true })).toBeVisible();
  for (const target of [4, 5]) {
    await page.getByRole('button', { name: `Xác nhận lên lớp ${target}`, exact: true }).click();
    await expect(page.getByTestId('pin-cell')).toHaveCount(6);
    await page.getByLabel('Mã PIN để lên lớp', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Xác nhận lên lớp bằng PIN', exact: true }).click();
    await expect(page.getByText(`Đã lưu lớp ${target}. Tiến độ, bài làm và sao được giữ nguyên.`, { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Con đang ở lớp 5, là lớp cao nhất của chương trình. Con vẫn có thể học và ôn tập.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Xác nhận lên lớp/ })).toHaveCount(0);
  const writes = app.requests.filter(request => request.path.endsWith('/grade-promotion'));
  expect(writes).toHaveLength(2);
  expect(writes[0].body.operationId).not.toBe(writes[1].body.operationId);
});

test('admin corrects a mistaken grade with a reason and can inspect its history', async ({ page, app }) => {
  const userId = 'grade-pupil';
  const user = { ...profile('STUDENT'), userId, gradeLevel: 4, classes: [] };
  const promotedId = randomUUID();
  let status = { gradeLevel: 4, revision: promotedId, academicYear: '2026-2027', canPromote: false,
    nextEligibleAt: '2027-08-31T17:00:00Z', history: [{ id: promotedId, fromGrade: 3, toGrade: 4,
      kind: 'PARENT_PROMOTION', reason: null, changedAt: '2026-12-14T03:00:00Z', reversedBy: null }] };
  app.responses.set(`GET /admin/users/${userId}`, ({ json }) => json(user));
  app.responses.set(`GET /admin/users/${userId}/grade`, ({ json }) => json(status));
  app.responses.set(`PATCH /admin/users/${userId}`, ({ body, json }) => {
    expect(body.gradeRevision).toBe(promotedId);
    expect(body.gradeCorrectionReason).toBe('Phụ huynh xác nhận nhầm lớp');
    expect(body.gradeLevel).toBe(3);
    user.gradeLevel = 3;
    const correctionId = randomUUID();
    status = { ...status, gradeLevel: 3, revision: correctionId, canPromote: true, nextEligibleAt: null,
      history: [{ id: correctionId, fromGrade: 4, toGrade: 3, kind: 'ADMIN_CORRECTION', reason: body.gradeCorrectionReason,
        changedAt: '2026-12-14T04:00:00Z', reversedBy: null }, { ...status.history[0], reversedBy: correctionId }] };
    return json(user);
  });
  await login(page, 'ADMIN');
  await page.goto(`${sites.admin.origin}/users/${userId}`);
  await page.getByRole('button', { name: 'Sửa lớp khai báo nhầm', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Sửa lớp khai báo nhầm' });
  await dialog.getByRole('combobox', { name: 'Lớp đúng' }).click();
  await page.getByRole('option', { name: 'Lớp 3', exact: true }).click();
  await dialog.getByLabel('Lý do sửa lớp', { exact: false }).fill('Phụ huynh xác nhận nhầm lớp');
  await expect(dialog.getByText(/Hệ thống trả lại lượt nâng lớp/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Xác nhận sửa lớp', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Lớp hiện tại: 3 · Năm học 2026-2027')).toBeVisible();
  await expect(page.getByText('Lý do: Phụ huynh xác nhận nhầm lớp')).toBeVisible();
  await expect(page.getByText('Đã hoàn tác; lần nâng lớp này không còn tính vào giới hạn.')).toBeVisible();
});
