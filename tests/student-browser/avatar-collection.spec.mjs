import { randomUUID } from 'node:crypto';
import { test, expect, sites, login } from '../browser/fixtures.mjs';

const avatars = [
  ['star', 'Pháp sư nhí'], ['planet', 'Phi hành gia'], ['leaf', 'Tiên rừng'],
  ['rocket', 'Nhà phát minh'], ['moon', 'Thỏ pháp sư'], ['sun', 'Sư tử học giả'],
  ['robot', 'Robot toán học'], ['owl', 'Cú thông thái'], ['cat', 'Mèo thám hiểm'],
  ['rabbit', 'Thỏ học sinh'], ['fox', 'Cáo khám phá'], ['penguin', 'Cánh cụt mê sách'],
];
const accountUrl = `${sites.portal.origin}/study/account`;
const pickerName = 'Chọn avatar mặc định';
const personalPhoto = 'https://lh3.googleusercontent.com/a/synthetic-avatar-collection';
const photoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="16" fill="blue"/></svg>';
const assetSelector = id => `img[src*="avatar-${id}."]`;
const profileWrites = app => app.requests.filter(({ method, path }) => method === 'PUT' && path === '/student/profile');

async function openAccount(page, app, profile = {}) {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await expect.poll(() => app.studentProfile).toBeDefined();
  Object.assign(app.studentProfile, profile);
  await page.goto(accountUrl);
  await expect(page.getByTestId('account-profile-editor')).toBeVisible();
}

async function openPicker(page) {
  await page.getByRole('button', { name: pickerName, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: pickerName, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function expectBundledAvatar(container, id) {
  const image = container.locator(assetSelector(id));
  await expect(image).toHaveCount(1);
  await expect.poll(() => image.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
  return image;
}

test('all twelve avatar assets load from the Student export across narrow and wide layouts', async ({ page, app, isMobile }, info) => {
  const evidenceWidth = isMobile ? 390 : 1440;
  await page.setViewportSize({ width: evidenceWidth, height: 900 });
  const imageFailures = [];
  const assetBytes = new Map();
  page.on('response', response => {
    if (response.request().resourceType() === 'image' && response.status() >= 400) imageFailures.push(response.url());
    if (/\/avatar-\w+[.]/.test(response.url()) && response.ok()) {
      assetBytes.set(response.url(), Number(response.headers()['content-length']));
    }
  });
  page.on('requestfailed', request => {
    if (request.url().includes('/avatar-') && request.failure()?.errorText !== 'net::ERR_ABORTED') imageFailures.push(request.url());
  });
  await openAccount(page, app, { displayName: 'Minh Anh', avatar: 'not-in-catalog' });
  const editor = page.getByTestId('account-profile-editor');
  await expectBundledAvatar(editor, 'star');

  const dialog = await openPicker(page);
  const assetUrls = [];
  for (const [id, label] of avatars) {
    const choice = dialog.getByRole('button', { name: label, exact: true });
    const image = await expectBundledAvatar(choice, id);
    const dimensions = await image.evaluate(el => {
      const canvas = document.createElement('canvas');
      canvas.width = el.naturalWidth;
      canvas.height = el.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(el, 0, 0);
      return { size: [canvas.width, canvas.height], cornerAlpha: context.getImageData(0, 0, 1, 1).data[3] };
    });
    expect([256, 384, 512]).toContain(dimensions.size[0]);
    expect(dimensions.size[1]).toBe(dimensions.size[0]);
    expect(dimensions.cornerAlpha).toBe(0);
    const url = new URL(await image.getAttribute('src'), page.url());
    expect(url.origin).toBe(sites.portal.origin);
    expect(url.pathname).toMatch(/^\/study\/.+\.(?:png|webp)$/);
    assetUrls.push(url.href);
  }
  expect(new Set(assetUrls).size).toBe(12);
  const totalBytes = assetUrls.map(url => assetBytes.get(url)).reduce((total, bytes) => total + bytes, 0);
  expect(totalBytes).toBeGreaterThan(0);
  expect(totalBytes).toBeLessThan(1_500_000);
  const assetButtons = dialog.getByRole('button').filter({ has: page.locator('img[src*="avatar-"]') });
  await expect(assetButtons).toHaveCount(12);
  const columns = isMobile ? 3 : 6;
  expect(await assetButtons.evaluateAll(tiles => {
    const rows = new Map();
    for (const tile of tiles) {
      const top = tile.getBoundingClientRect().top;
      rows.set(top, (rows.get(top) ?? 0) + 1);
    }
    return [...rows.values()];
  })).toEqual(Array(12 / columns).fill(columns));
  expect(imageFailures).toEqual([]);
  for (const [, label] of avatars) {
    await expect(dialog.getByRole('button', { name: label, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath(`pr203-avatar-picker-${info.project.name}.jpg`), quality: 90,
    animations: 'disabled', scale: 'css' });

  const widths = isMobile ? [320, 360, 390, 480] : [767, 768, 1024, 1440, 720];
  for (const width of widths) {
    // 720×450 is the effective CSS viewport at 200% zoom on 1440×900.
    await page.setViewportSize({ width, height: width === 720 ? 450 : 900 });
    const cancel = dialog.getByRole('button', { name: 'Hủy', exact: true });
    await cancel.scrollIntoViewIfNeeded();
    await expect(cancel).toBeInViewport();
    expect(await dialog.evaluate(el => {
      return [...el.querySelectorAll('button, [role="button"]')].every(button => {
        const { left, right } = button.getBoundingClientRect();
        return left >= 0 && right <= innerWidth + 1;
      });
    }), `Picker controls fit at ${width}px`).toBe(true);
  }
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  expect(profileWrites(app)).toHaveLength(0);

  // A legacy profile without the source fields still supports changing the default ID.
  const legacyPicker = await openPicker(page);
  await legacyPicker.getByRole('button', { name: 'Mèo thám hiểm', exact: true }).click();
  await legacyPicker.getByRole('button', { name: 'Lưu avatar', exact: true }).click();
  await expect(legacyPicker).toHaveCount(0);
  await expectBundledAvatar(editor, 'cat');
  expect(profileWrites(app).map(request => request.body)).toEqual([{ avatar: 'cat' }]);
});

test('keyboard selection and cancel preserve focus without writing a draft', async ({ page, app }) => {
  await openAccount(page, app, { useDefaultAvatar: false });
  const trigger = page.getByRole('button', { name: pickerName, exact: true });
  await trigger.focus();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog', { name: pickerName, exact: true });
  await expect(dialog).toBeVisible();
  const activeInDialog = () => dialog.evaluate(el => el.contains(document.activeElement));
  await expect.poll(activeInDialog).toBe(true);
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let count = 0; count < 14; count++) {
      await page.keyboard.press(key);
      expect(await activeInDialog()).toBe(true);
    }
  }
  const rabbit = dialog.getByRole('button', { name: 'Thỏ học sinh', exact: true });
  await rabbit.focus();
  await page.keyboard.press('Space');
  await expect(rabbit).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(profileWrites(app)).toHaveLength(0);
});

for (const batch of [avatars.slice(1, 6), [...avatars.slice(6), avatars[0]]]) {
  test(`saves each avatar in the collection from ${batch[0][0]} through ${batch.at(-1)[0]}`, async ({ page, app }) => {
    await openAccount(page, app, { useDefaultAvatar: false, avatar: 'sun' });
    const editor = page.getByTestId('account-profile-editor');
    const revision = app.studentProfile.privacyRevision;
    for (const [id, label] of batch) {
      const picker = await openPicker(page);
      await picker.getByRole('button', { name: label, exact: true }).click();
      await picker.getByRole('button', { name: 'Lưu avatar', exact: true }).click();
      await expect(picker).toHaveCount(0);
      await expectBundledAvatar(editor, id);
    }
    const pinnedRevision = app.studentProfile.privacyRevision;
    expect(profileWrites(app).map(request => request.body)).toEqual(batch.map(([avatar], index) => index === 0
      ? { avatar, useDefaultAvatar: true, privacyRevision: revision } : { avatar, privacyRevision: pinnedRevision }));
    expect(app.studentProfile.useDefaultAvatar).toBe(true);
    expect(pinnedRevision).not.toBe(revision);
  });
}

test('a saved avatar persists through reload and sign-in', async ({ page, app }) => {
  await openAccount(page, app, { useDefaultAvatar: false });
  const picker = await openPicker(page);
  await picker.getByRole('button', { name: 'Thỏ học sinh', exact: true }).click();
  await picker.getByRole('button', { name: 'Lưu avatar', exact: true }).click();
  await expect(picker).toHaveCount(0);
  const editor = page.getByTestId('account-profile-editor');
  await page.reload();
  await expectBundledAvatar(editor, 'rabbit');
  await page.goto(`${sites.portal.origin}/study/profile`);
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/`);
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  const desktop = page.viewportSize().width >= 768;
  const homeAvatar = desktop ? page.getByRole('link', { name: 'Mở trang Của em', exact: true })
    : page.getByRole('button', { name: 'Trang cá nhân của em', exact: true });
  await expectBundledAvatar(homeAvatar, 'rabbit');
  await page.goto(accountUrl);
  await expectBundledAvatar(editor, 'rabbit');
});

test('switching from a Google photo is confirmed, revokes sharing, and can restore the private photo', async ({ page, app, isMobile }, info) => {
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
  await page.route(personalPhoto, route => route.fulfill({ contentType: 'image/svg+xml', body: photoSvg }));
  await page.route('**/api/v1/student/leaderboard*', route => {
    const profile = app.studentProfile;
    if (!profile?.leaderboardVisible) return route.fulfill({ json: { gradeLevel: null, ownPosition: null, entries: [] } });
    const peer = { position: 1, alias: 'Sóc Nâu', avatar: 'cat', stars: 12, rank: profile.rank, self: false };
    const self = { position: 2, alias: profile.publicAlias, avatar: profile.avatar, stars: 1, rank: profile.rank, self: true,
      avatarPhoto: profile.leaderboardPhotoVisible && !profile.useDefaultAvatar ? profile.avatarPhoto : null };
    const allGrades = new URL(route.request().url()).searchParams.get('allGrades') === 'true';
    return route.fulfill({ json: { gradeLevel: allGrades ? null : profile.gradeLevel, ownPosition: 2, entries: [peer, self] } });
  });
  await openAccount(page, app, { displayName: 'Bạn chăm học', avatarPhoto: personalPhoto,
    googleLinked: true, useDefaultAvatar: false, leaderboardVisible: true, leaderboardPhotoVisible: true });
  const editor = page.getByTestId('account-profile-editor');
  const photo = editor.locator(`img[src="${personalPhoto}"]`);
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute('referrerpolicy', 'no-referrer');
  const revision = app.studentProfile.privacyRevision;
  let dialog = await openPicker(page);
  await expect(dialog.getByText('Avatar sẽ thay ảnh đang hiển thị. Ảnh cũ vẫn được lưu riêng và sẽ ngừng chia sẻ trên bảng xếp hạng.',
    { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cú thông thái', exact: true }).click();
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  expect(profileWrites(app)).toHaveLength(0);
  await expect(photo).toBeVisible();
  expect(app.studentProfile.leaderboardPhotoVisible).toBe(true);

  dialog = await openPicker(page);
  await dialog.getByRole('button', { name: 'Cú thông thái', exact: true }).click();
  const save = dialog.getByRole('button', { name: 'Lưu avatar', exact: true });
  const concurrentRevision = randomUUID();
  Object.assign(app.studentProfile, { displayName: 'Minh Anh', privacyRevision: concurrentRevision });
  await save.click();
  await expect(dialog.getByRole('alert')).toHaveText('Ảnh hoặc quyền riêng tư vừa thay đổi. Em kiểm tra rồi xác nhận lại nhé.');
  expect(profileWrites(app).map(request => request.body)).toEqual([
    { avatar: 'owl', useDefaultAvatar: true, privacyRevision: revision },
  ]);
  expect(app.studentProfile).toMatchObject({ avatar: 'star', avatarPhoto: personalPhoto, leaderboardPhotoVisible: true });
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(profileWrites(app).map(request => request.body)).toEqual([
    { avatar: 'owl', useDefaultAvatar: true, privacyRevision: revision },
    { avatar: 'owl', useDefaultAvatar: true, privacyRevision: concurrentRevision },
  ]);
  expect(app.studentProfile).toMatchObject({ displayName: 'Minh Anh', avatarPhoto: personalPhoto, useDefaultAvatar: true,
    leaderboardVisible: true, leaderboardNameHidden: true, leaderboardPhotoVisible: false });
  expect(app.studentProfile.privacyRevision).not.toBe(concurrentRevision);
  await expect(photo).toHaveCount(0);
  await expectBundledAvatar(editor, 'owl');
  await page.reload();
  await expectBundledAvatar(editor, 'owl');
  const photoSharing = page.getByRole('switch', { name: 'Hiện ảnh hồ sơ trên bảng xếp hạng', exact: true });
  await expect(photoSharing).not.toBeChecked();
  if (!isMobile) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath('pr203-avatar-saved-profile.jpg'), quality: 90,
      animations: 'disabled', scale: 'css' });
    await page.goto(`${sites.portal.origin}/study/`);
    const leaders = page.getByTestId('home-leaderboard-entry');
    await expectBundledAvatar(leaders.filter({ hasText: 'Sóc Nâu' }), 'cat');
    await expectBundledAvatar(leaders.filter({ hasText: 'Hươu Sao' }), 'owl');
    await expect(leaders.locator(`img[src="${personalPhoto}"]`)).toHaveCount(0);
    await expectBundledAvatar(page.getByRole('link', { name: 'Mở trang Của em', exact: true }), 'owl');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath('pr203-avatar-home-leaderboard.jpg'), quality: 90,
      animations: 'disabled', scale: 'css' });
  }

  await page.goto(`${sites.portal.origin}/study/achievements`);
  const leaders = page.getByTestId('leaderboard-entry');
  await expectBundledAvatar(leaders.filter({ hasText: 'Sóc Nâu' }), 'cat');
  await expectBundledAvatar(leaders.filter({ hasText: 'Hươu Sao' }), 'owl');
  await expect(leaders.locator(`img[src="${personalPhoto}"]`)).toHaveCount(0);

  await page.goto(accountUrl);
  const restoreRevision = app.studentProfile.privacyRevision;
  await page.getByRole('button', { name: 'Dùng lại ảnh hồ sơ', exact: true }).click();
  await expect(photo).toBeVisible();
  expect(profileWrites(app).at(-1)?.body).toEqual({ useDefaultAvatar: false, privacyRevision: restoreRevision });
  await expect(photoSharing).not.toBeChecked();
  await page.reload();
  await expect(photo).toBeVisible();
  await expect(photoSharing).not.toBeChecked();
});

test('pending avatar saves reject duplicate submissions and stale responses leave the selection available', async ({ page, app }) => {
  await openAccount(page, app, { useDefaultAvatar: true });
  const editor = page.getByTestId('account-profile-editor');
  const dialog = await openPicker(page);
  const choice = dialog.getByRole('button', { name: 'Robot toán học', exact: true });
  const submit = dialog.getByRole('button', { name: 'Lưu avatar', exact: true });
  const firstWrite = Promise.withResolvers();
  const releaseFirstWrite = Promise.withResolvers();
  const attemptedWrites = [];
  const patch = { avatar: 'robot', privacyRevision: app.studentProfile.privacyRevision };
  const profileReads = () => app.requests.filter(request => request.method === 'GET' && request.path === '/student/profile').length;
  const readsBeforeSave = profileReads();
  await page.route('**/api/v1/student/profile', async route => {
    if (route.request().method() !== 'PUT') return route.fallback();
    attemptedWrites.push(route.request().postDataJSON());
    if (attemptedWrites.length === 1) {
      firstWrite.resolve();
      await releaseFirstWrite.promise;
      return route.fulfill({ json: { ...app.studentProfile, hasSavedAvatarPhoto: false } });
    }
    if (attemptedWrites.length === 2) return route.fulfill({ status: 503, json: {} });
    return route.fallback();
  });

  await choice.click();
  try {
    await submit.click();
    await firstWrite.promise;
    await expect(submit).toBeDisabled();
    await page.keyboard.press('Enter');
    expect(attemptedWrites).toEqual([patch]);
    await expectBundledAvatar(editor, 'star');
  } finally {
    releaseFirstWrite.resolve();
  }
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expectBundledAvatar(editor, 'star');
  expect(profileReads()).toBeGreaterThan(readsBeforeSave);

  await submit.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expectBundledAvatar(editor, 'star');
  expect(attemptedWrites).toHaveLength(2);

  await submit.click();
  await expect(dialog).toHaveCount(0);
  await expectBundledAvatar(editor, 'robot');
  expect(attemptedWrites).toEqual([patch, patch, patch]);
});

test('a stale pinned-avatar edit does not override another session restoring the photo', async ({ page, app }) => {
  await page.route(personalPhoto, route => route.fulfill({ contentType: 'image/svg+xml', body: photoSvg }));
  await openAccount(page, app, { avatarPhoto: personalPhoto, googleLinked: true, useDefaultAvatar: true });
  const editor = page.getByTestId('account-profile-editor');
  await expectBundledAvatar(editor, 'star');
  const picker = await openPicker(page);
  await picker.getByRole('button', { name: 'Robot toán học', exact: true }).click();
  const previousRevision = app.studentProfile.privacyRevision;
  const restoredRevision = randomUUID();
  Object.assign(app.studentProfile, { useDefaultAvatar: false, privacyRevision: restoredRevision });
  await picker.getByRole('button', { name: 'Lưu avatar', exact: true }).click();
  await expect(picker.getByRole('alert')).toHaveText('Ảnh hoặc quyền riêng tư vừa thay đổi. Em kiểm tra rồi xác nhận lại nhé.');
  expect(profileWrites(app).map(request => request.body)).toEqual([{ avatar: 'robot', privacyRevision: previousRevision }]);
  expect(app.studentProfile).toMatchObject({ avatar: 'star', avatarPhoto: personalPhoto, useDefaultAvatar: false,
    privacyRevision: restoredRevision, leaderboardPhotoVisible: false });
  await picker.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(editor.locator(`img[src="${personalPhoto}"]`)).toBeVisible();
  expect(profileWrites(app)).toHaveLength(1);
});
