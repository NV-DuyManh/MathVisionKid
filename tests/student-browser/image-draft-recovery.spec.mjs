import { test, expect, sites, login } from '../browser/fixtures.mjs';

async function picture(page, name = 'synthetic.png', mimeType = 'image/png', width = 800, height = 600) {
  const base64 = await page.evaluate(({ mimeType, width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
    context.fillStyle = '#f00'; context.fillRect(width * 0.1, height * 0.1, width * 0.25, height * 0.2);
    context.fillStyle = '#00f'; context.fillRect(width * 0.625, height * 0.6, width * 0.225, height * 0.25);
    return canvas.toDataURL(mimeType).split(',')[1];
  }, { mimeType, width, height });
  return { name, mimeType, buffer: Buffer.from(base64, 'base64') };
}

async function openPrivacy(page, file, mode = 'ARITHMETIC') {
  if (mode) await page.goto(`${sites.portal.origin}/study/camera?mode=${mode}`);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true }).click();
  await (await chooser).setFiles(file || await picture(page));
  const photo = page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư');
  await expect(photo).toBeVisible();
  return photo;
}
async function openCrop(page, { masks = true, file, mode = 'ARITHMETIC' } = {}) {
  const photo = await openPrivacy(page, file, mode);
  if (masks) {
    for (const [x, y, right, bottom] of [[0.08, 0.08, 0.4, 0.35], [0.6, 0.55, 0.9, 0.9]]) {
      const box = await photo.boundingBox();
      await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * right, box.y + box.height * bottom, { steps: 4 });
      await page.mouse.up();
    }
  }
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' }).click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Ảnh bài tập đang căn chỉnh', exact: true })).toBeVisible();
}

async function maskedPixels(page) {
  return page.getByLabel('Ảnh bài tập đang căn chỉnh').evaluate(async element => {
    const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    return [[0.2, 0.2], [0.75, 0.7]].map(([x, y]) => [...ctx.getImageData(x * canvas.width, y * canvas.height, 1, 1).data].slice(0, 3));
  });
}

test('F5 restores the approved photo and both baked privacy masks', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await openCrop(page);
  expect((await maskedPixels(page)).flat().every(channel => channel < 24)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('before-refresh.png') });
  await page.reload();
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  expect((await maskedPixels(page)).flat().every(channel => channel < 24)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('after-refresh.png') });
  expect(app.requests.filter(request => request.method === 'POST' && request.path !== '/student/app-usage/heartbeat')
    .map(request => request.path)).toEqual(['/auth/login']);
});

test('browser Back from crop keeps private areas covered before and after refresh', async ({ page }) => {
  await start(page);
  await openCrop(page);
  const approved = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  const angle = page.getByRole('slider', { name: 'Góc căn thẳng ảnh', exact: true });
  await angle.press('ArrowRight');
  await expect(angle).toHaveValue('0.1');

  await page.goBack();
  await expect(page).toHaveURL(/\/study\/privacy/);
  expect(await imageHash(page, 'Ảnh gốc để kiểm tra thông tin riêng tư')).toBe(approved);
  await page.reload();
  await expect(page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư')).toBeVisible();
  expect(await imageHash(page, 'Ảnh gốc để kiểm tra thông tin riêng tư')).toBe(approved);
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' }).click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại', exact: true }).click();
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  expect(await imageHash(page, 'Ảnh bài tập đang căn chỉnh')).toBe(approved);
  await expect(angle).toHaveValue('0.1');
});

test('returning to privacy can cover one more area without uncovering previous masks', async ({ page }) => {
  await start(page);
  await openCrop(page);
  const approved = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  await page.goBack();
  const photo = page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư');
  const consent = page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' });
  await expect(consent).toBeEnabled();
  const box = await photo.boundingBox();
  await page.mouse.move(box.x + box.width * 0.43, box.y + box.height * 0.36);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.57, box.y + box.height * 0.55, { steps: 4 });
  await page.mouse.up();
  await consent.click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại', exact: true }).click();
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  const updated = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  expect(updated).not.toBe(approved);
  await page.reload();
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  expect(await imageHash(page, 'Ảnh bài tập đang căn chỉnh')).toBe(updated);
  expect((await maskedPixels(page)).flat().every(channel => channel < 24)).toBe(true);
});

test('An empty crop opens a real image picker instead of navigating back', async ({ page, app }) => {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/crop`);
  const recovery = page.getByRole('alertdialog', { name: 'Chưa mở được ảnh để cắt' });
  await expect(recovery).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await recovery.getByRole('button', { name: 'Chọn lại ảnh', exact: true }).click();
  await (await chooser).setFiles(await picture(page));
  await expect(page).toHaveURL(/\/study\/privacy/);
  await expect(page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư')).toBeVisible();
});

test.beforeEach(async ({ app }) => { app.realStudent = true; });

async function start(page) {
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
}
async function edges(page) {
  return Promise.all(['trái', 'phải', 'trên', 'dưới'].map(async edge => {
    const box = await page.getByLabel(`Kéo cạnh ${edge}`, { exact: true }).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }));
}

async function shrinkLeftEdge(page) {
  const button = page.getByRole('button', { name: 'Thu hẹp từ cạnh trái', exact: true });
  if (await button.isVisible()) await button.click();
  else await page.getByLabel('Kéo cạnh trái', { exact: true }).press('ArrowRight');
}
async function imageHash(page, label) {
  return page.getByLabel(label).evaluate(async element => {
    const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
    const data = await (await fetch(image.src)).arrayBuffer();
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))).join(',');
  });
}
async function storage(page, operation = 'read') {
  return page.evaluate(operation => new Promise((resolve, reject) => {
    const open = indexedDB.open('mathvision-private-photo-v1', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction(['drafts', 'images'], operation === 'read' ? 'readonly' : 'readwrite');
      const request = tx.objectStore('drafts').getAll();
      let rows, pictures;
      request.onsuccess = () => {
        rows = request.result;
        for (const row of rows) {
          if (operation === 'expire') tx.objectStore('drafts').put({ ...row, expiresAt: Date.now() - 1000 }, row.scope);
          if (operation === 'corrupt') tx.objectStore('images').put({ privacy: new Blob(['broken'], { type: 'image/jpeg' }) }, row.scope);
        }
      };
      const blobs = tx.objectStore('images').getAll(); blobs.onsuccess = () => { pictures = blobs.result; };
      tx.oncomplete = () => { db.close(); resolve({ rows, imageCount: pictures.length,
        hasOnlyApprovedImages: pictures.every(image => image.privacy?.bytes instanceof ArrayBuffer && !image.original &&
          (!image.cropped || image.cropped.bytes instanceof ArrayBuffer)) }); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), operation);
}

test('Crop edges, quarter turn and fine angle survive an immediate real reload', async ({ page }, testInfo) => {
  await start(page); await openCrop(page);
  const photo = page.getByLabel('Ảnh bài tập đang căn chỉnh');
  const expectedRegion = testInfo.project.name === 'desktop' ? [.05, .95, .05, .83] : [0, 1, 0, 1];
  const selectionError = async (region) => {
    const image = await photo.boundingBox();
    const [left, right, top, bottom] = await edges(page);
    return Math.max(Math.abs(left.x - image.x - image.width * region[0]),
      Math.abs(right.x - image.x - image.width * region[1]),
      Math.abs(top.y - image.y - image.height * region[2]),
      Math.abs(bottom.y - image.y - image.height * region[3]));
  };
  await expect.poll(() => selectionError(expectedRegion)).toBeLessThan(3);
  await page.getByRole('button', { name: 'Dùng toàn ảnh', exact: true }).click();
  await expect.poll(() => selectionError([0, 1, 0, 1])).toBeLessThan(3);
  await page.getByRole('button', { name: 'Đặt lại ảnh và khung cắt', exact: true }).click();
  await expect.poll(() => selectionError(expectedRegion)).toBeLessThan(3);
  await page.getByLabel('Kéo cạnh trái', { exact: true }).scrollIntoViewIfNeeded();
  const [left] = await edges(page);
  await page.mouse.move(left.x, left.y);
  await page.mouse.down();
  await page.mouse.move(left.x + 18, left.y, { steps: 5 });
  await page.mouse.up();
  // Compare the selection in the original view, not its auto-refitted projection.
  await page.getByRole('button', { name: 'Thu nhỏ, giữ vùng cắt', exact: true }).click();
  await expect.poll(async () => (await edges(page))[0].x - left.x).toBeGreaterThan(12);
  await page.getByRole('button', { name: 'Xoay ảnh 90 độ', exact: true }).click();
  const angle = page.getByRole('slider', { name: 'Góc căn thẳng ảnh', exact: true });
  await angle.focus(); await angle.press('ArrowRight');
  await expect(angle).toHaveValue('0.1');
  const before = await edges(page);
  const transform = await page.getByLabel('Ảnh bài tập đang căn chỉnh').evaluate(image => getComputedStyle(image).transform);
  await page.reload();
  await expect(angle).toHaveValue('0.1');
  await expect.poll(() => page.getByLabel('Ảnh bài tập đang căn chỉnh').evaluate(image => getComputedStyle(image).transform)).toBe(transform);
  await expect.poll(async () => (await edges(page)).every((point, i) => Math.abs(point.x - before[i].x) < 3 && Math.abs(point.y - before[i].y) < 3)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('crop-angle-restored.png') });
});

test('Preview reload preserves the cropped bytes and a second reload keeps baked masks', async ({ page }) => {
  await start(page); await openCrop(page);
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  const hash = await imageHash(page, 'Ảnh bài toán em đã chọn');
  await page.reload();
  await expect(page.getByLabel('Ảnh bài toán em đã chọn')).toBeVisible();
  expect(await imageHash(page, 'Ảnh bài toán em đã chọn')).toBe(hash);
  await page.getByRole('button', { name: 'Chỉnh lại vùng bài toán', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/crop(?:\?|$)/);
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  expect((await maskedPixels(page)).flat().every(channel => channel < 24)).toBe(true);
});

test('rotating in preview preserves the new orientation when reopening the crop', async ({ page }, testInfo) => {
  await start(page);
  await openCrop(page);
  await page.getByLabel('Kéo cạnh trái', { exact: true }).press('ArrowRight');
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  const preview = page.getByLabel('Ảnh bài toán em đã chọn');
  await expect(preview).toBeVisible();
  const original = await imageHash(page, 'Ảnh bài toán em đã chọn');
  const rotate = page.getByRole('button', { name: 'Xoay ảnh 90 độ', exact: true });
  await rotate.click();
  await expect.poll(() => imageHash(page, 'Ảnh bài toán em đã chọn')).not.toBe(original);
  await page.getByRole('button', { name: 'Chỉnh lại vùng bài toán', exact: true }).click();
  const crop = page.getByLabel('Ảnh bài tập đang căn chỉnh').filter({ visible: true });
  await expect(crop).toBeVisible();
  const transform = () => crop.evaluate(image => getComputedStyle(image).transform);
  await expect.poll(transform).toBe('matrix(0, 1, -1, 0, 0, 0)');
  await page.reload();
  await expect(crop).toBeVisible();
  await expect.poll(transform).toBe('matrix(0, 1, -1, 0, 0, 0)');
  const [{ meta: { cropEdit: { selection } } }] = (await storage(page)).rows;
  const desktop = testInfo.project.name === "desktop";
  expect(selection.y).toBeCloseTo(desktop ? 0.07 : 0.02);
  expect(selection.h).toBeCloseTo(desktop ? 0.88 : 0.98);
});

test('The unapproved original is stored only as a short-lived privacy draft', async ({ page, app }) => {
  await start(page); await openPrivacy(page);
  const pending = await storage(page);
  expect(pending.imageCount).toBe(1);
  expect(pending.hasOnlyApprovedImages).toBe(false);
  const [record] = pending.rows;
  expect(record.step).toBe('privacy');
  expect(record.expiresAt - record.createdAt).toBe(30000);
  await page.reload();
  await expect(page.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư')).toBeVisible();
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  // The fixture checks that usage heartbeats contain only connection state.
  expect(app.requests.filter(request => request.method === 'POST' && request.path !== '/student/app-usage/heartbeat')
    .map(request => request.path)).toEqual(['/auth/login']);
});

test('Only approved image bytes and URI-free metadata are stored', async ({ page }) => {
  await start(page); await openCrop(page);
  const stored = await storage(page);
  expect(stored.imageCount).toBe(1); expect(stored.hasOnlyApprovedImages).toBe(true);
  expect(JSON.stringify(stored.rows)).not.toMatch(/blob:|data:image|originalImageUri|rawUri/);
  const pixel = await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('mathvision-private-photo-v1');
    open.onsuccess = () => {
      const db = open.result, request = db.transaction('images').objectStore('images').getAll();
      request.onsuccess = async () => {
        const { bytes, type } = request.result[0].privacy;
        const uri = URL.createObjectURL(new Blob([bytes], { type }));
        try {
          const photo = new Image(); photo.src = uri; await photo.decode();
          const canvas = document.createElement('canvas'); canvas.width = photo.width; canvas.height = photo.height;
          const ctx = canvas.getContext('2d'); ctx.drawImage(photo, 0, 0);
          resolve([...ctx.getImageData(photo.width * 0.2, photo.height * 0.2, 1, 1).data].slice(0, 3));
        } catch (error) { reject(error); } finally { URL.revokeObjectURL(uri); db.close(); }
      };
    };
  }));
  expect(pixel.every(channel => channel < 24)).toBe(true);
});

test('a browser that cannot store photo blobs restores the approved photo from bytes', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (data, key) {
      if (this.name === 'images' && Object.values(data).some(value => value instanceof Blob)) {
        throw new DOMException('Blob storage unavailable', 'UnknownError');
      }
      return put.call(this, data, key);
    };
  });
  await start(page);
  await openCrop(page);
  const label = 'Ảnh bài tập đang căn chỉnh';
  const approved = await imageHash(page, label);
  expect((await storage(page)).imageCount).toBe(1);
  await page.reload();
  await expect(page.getByLabel(label)).toBeVisible();
  expect(await imageHash(page, label)).toBe(approved);
  expect((await maskedPixels(page)).flat().every(channel => channel < 24)).toBe(true);
});

for (const [operation, message] of [['expire', 'Ảnh đã hết thời gian lưu tạm. Em chọn lại ảnh để tiếp tục nhé.'],
  ['corrupt', 'Ảnh lưu tạm không còn mở được. Em chọn lại ảnh nhé.']]) {
  test(`${operation} draft has a working recovery path and is cleaned up`, async ({ page }) => {
    await start(page); await openCrop(page);
    await storage(page, operation); await page.reload();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    expect((await storage(page)).imageCount).toBe(0);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Chọn lại ảnh', exact: true }).click();
    await (await chooser).setFiles(await picture(page));
    await expect(page).toHaveURL(/\/study\/privacy/);
  });
}

test('Cancel and reselecting the same file preserve the old draft until a new source is decoded', async ({ page }) => {
  await start(page); await openCrop(page);
  const hash = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  await expect(page.getByRole('button', { name: 'Chọn ảnh khác', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/privacy/);
  const preview = 'Ảnh gốc để kiểm tra thông tin riêng tư';
  expect(await imageHash(page, preview)).toBe(hash);
  await expect(page.getByRole('button', { name: 'Chọn ảnh khác', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Chụp lại ảnh khác', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tiếp tục xem lại', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/camera/);
  const pick = page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true });
  const oldDraft = await storage(page);
  const chooser = page.waitForEvent('filechooser');
  await pick.click();
  await (await chooser).element().dispatchEvent('cancel');
  await expect(pick).toBeEnabled();
  expect(await storage(page)).toEqual(oldDraft);
  const next = page.waitForEvent('filechooser');
  await pick.click();
  await (await next).setFiles(await picture(page));
  await expect(page).toHaveURL(/\/study\/privacy/);
  await expect.poll(async () => (await storage(page)).rows[0]?.step).toBe('privacy');
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  const pending = await storage(page);
  expect(pending.imageCount).toBe(1);
  expect(pending.rows[0].step).toBe('privacy');
  expect(pending.hasOnlyApprovedImages).toBe(false);
});

test('A reopened tab restores the approved photo when the browser restores the same verified session', async ({ page, context }) => {
  await start(page); await openCrop(page);
  const session = await page.evaluate(() => Object.entries(sessionStorage));
  const hash = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  await page.close();
  const reopened = await context.newPage();
  // Reopening a closed tab restores sessionStorage in browsers. Restore that
  // synthetic auth snapshot; /me is still verified on the new document.
  await reopened.addInitScript(entries => { for (const [key, value] of entries) sessionStorage.setItem(key, value); }, session);
  await reopened.goto(`${sites.portal.origin}/study/crop`);
  await expect(reopened.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  expect(await imageHash(reopened, 'Ảnh bài tập đang căn chỉnh')).toBe(hash);
  await reopened.close();
});

test('Back in a reopened preview returns to the crop for the restored photo', async ({ page, context }) => {
  await start(page);
  await openCrop(page);
  const approved = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await expect(page.getByLabel('Ảnh bài toán em đã chọn')).toBeVisible();
  const session = await page.evaluate(() => Object.entries(sessionStorage));
  await page.close();

  const reopened = await context.newPage();
  await reopened.addInitScript(entries => { for (const [key, value] of entries) sessionStorage.setItem(key, value); }, session);
  await reopened.goto(`${sites.portal.origin}/study/preview`);
  await expect(reopened.getByLabel('Ảnh bài toán em đã chọn')).toBeVisible();
  await reopened.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(reopened).toHaveURL(/\/study\/crop(?:\?|$)/);
  expect(await imageHash(reopened, 'Ảnh bài tập đang căn chỉnh')).toBe(approved);
  await reopened.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(reopened).toHaveURL(/\/study\/privacy(?:\?|$)/);
  expect(await imageHash(reopened, 'Ảnh gốc để kiểm tra thông tin riêng tư')).toBe(approved);
  await reopened.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(reopened).toHaveURL(/\/study\/camera\?mode=ARITHMETIC/);
  const chooser = reopened.waitForEvent('filechooser');
  await reopened.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true }).click();
  await (await chooser).setFiles(await picture(reopened, 'replacement.png', 'image/png', 480, 360));
  const replacement = reopened.getByLabel('Ảnh gốc để kiểm tra thông tin riêng tư');
  await expect(replacement).toBeVisible();
  expect(await imageHash(reopened, 'Ảnh gốc để kiểm tra thông tin riêng tư')).not.toBe(approved);
  const consent = reopened.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' });
  await expect(consent).not.toBeChecked();
  await consent.click();
  await reopened.getByRole('button', { name: 'Tiếp tục xem lại', exact: true }).click();
  await reopened.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await expect(reopened.getByLabel('Ảnh bài toán em đã chọn')).toBeVisible();
});

test('An EXIF-oriented JPEG is normalized and retains its orientation after F5', async ({ page }) => {
  await start(page);
  const file = await picture(page, 'portrait-exif.jpeg', 'image/jpeg', 600, 800);
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
  file.buffer = Buffer.concat([file.buffer.subarray(0, 2), exif, file.buffer.subarray(2)]);
  await openCrop(page, { file, masks: false });
  const size = () => page.getByLabel('Ảnh bài tập đang căn chỉnh').evaluate(element => {
    const image = element instanceof HTMLImageElement ? element : element.querySelector('img');
    return [image.naturalWidth, image.naturalHeight];
  });
  await expect.poll(size).toEqual([800, 600]);
  await page.reload(); await expect.poll(size).toEqual([800, 600]);
});

test('Rapid repeated picks open one chooser and a failed decode leaves the approved draft intact', async ({ page }) => {
  await start(page); await openCrop(page);
  const hash = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/privacy/);
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/camera/);
  let count = 0; page.on('filechooser', () => count++);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true }).dblclick();
  await (await chooser).setFiles({ name: 'broken.heic', mimeType: 'image/heic', buffer: Buffer.from('not a photo') });
  await expect(page.getByRole('alertdialog', { name: 'Chưa mở được ảnh đã chọn' })).toBeVisible();
  expect(count).toBe(1);
  await page.goto(`${sites.portal.origin}/study/crop`);
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  expect(await imageHash(page, 'Ảnh bài tập đang căn chỉnh')).toBe(hash);
});

test('Editing changes metadata without rewriting photo blobs', async ({ page }) => {
  await page.addInitScript(() => {
    window.photoBlobWrites = 0;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) { if (this.name === 'images') window.photoBlobWrites++; return put.apply(this, args); };
  });
  await start(page); await openCrop(page);
  const before = await page.evaluate(() => window.photoBlobWrites);
  const edge = page.getByLabel('Kéo cạnh trái', { exact: true });
  for (let i = 0; i < 5; i++) await edge.press('ArrowRight');
  expect(await page.evaluate(() => window.photoBlobWrites)).toBe(before);
});

test('A stale edit journal from another image revision cannot rotate the restored image', async ({ page }) => {
  await start(page); await openCrop(page);
  const angle = page.getByRole('slider', { name: 'Góc căn thẳng ảnh', exact: true });
  await angle.focus(); await angle.press('ArrowRight');
  // Preserve the committed edit before replacing its synchronous reload journal.
  await expect.poll(async () => (await storage(page)).rows[0]?.meta.cropEdit?.fine).toBe(0.1);
  await page.evaluate(() => {
    const key = 'mathvision-photo-edit-v1', edit = JSON.parse(localStorage.getItem(key));
    edit.imageRevision = 'another-image'; edit.cropEdit.fine = 37;
    localStorage.setItem(key, JSON.stringify(edit));
  });
  await page.reload(); await expect(angle).toHaveValue('0.1');
});

test('Delayed auth hydration never shows a premature missing-photo state', async ({ page }) => {
  await start(page); await openCrop(page);
  const gate = Promise.withResolvers();
  await page.route('**/api/v1/me', async route => { await gate.promise; await route.fallback(); });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const loading = page.getByRole('status').filter({ hasText: 'Đang mở trang…' });
  const animation = () => loading.locator('[aria-hidden="true"]').evaluate(track => getComputedStyle(track, '::before').animationName);
  try {
    await expect(loading).toBeVisible();
    await expect(loading).toHaveCSS('opacity', '1');
    await expect.poll(animation).toBe('student-auth-progress');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(animation).toBe('none');
    await expect(page.getByText('Chưa mở được ảnh bài tập', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Đang xác minh tài khoản|Đang khôi phục ảnh/)).toHaveCount(0);
  } finally {
    gate.resolve();
  }
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
  await expect(loading).toHaveCount(0);
});

test('A different verified account cannot restore the previous pupil photo', async ({ page }) => {
  await start(page); await openCrop(page);
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    userId: '550e8400-e29b-41d4-a716-446655440001', role: 'STUDENT', active: true, displayName: 'Bạn khác', gradeLevel: 5,
  } }));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Chọn lại ảnh', exact: true })).toBeVisible();
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toHaveCount(0);
});

test('Logout removes image data and revisiting crop cannot display it', async ({ page }) => {
  await start(page); await openCrop(page);
  await page.goto(`${sites.portal.origin}/study/account`);
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/`);
  await expect.poll(async () => (await storage(page)).imageCount).toBe(0);
  await page.goto(`${sites.portal.origin}/study/crop`);
  await expect(page).toHaveURL(`${sites.portal.origin}/login`);
  await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toHaveCount(0);
});

test('Unavailable IndexedDB leaves a usable picker and an honest persistence warning', async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('Storage blocked', 'SecurityError'); }; });
  await start(page); await openCrop(page, { masks: false });
  await expect(page.getByText('Chưa lưu được ảnh trên thiết bị. Em vẫn có thể làm tiếp; tải lại trang có thể làm mất ảnh.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Chọn lại ảnh', exact: true })).toBeVisible();
  await expect(page.getByText('Đang mở trang…', { exact: true })).toHaveCount(0);
});

for (const [name, type, width, height] of [['photo.jpg', 'image/jpeg', 800, 600], ['photo.jpeg', 'image/jpeg', 600, 800],
  ['photo.webp', 'image/webp', 800, 600], ['large.png', 'image/png', 4000, 3000]]) {
  test(`${name} survives crop reload without losing its approved image`, async ({ page }) => {
    await start(page);
    await openCrop(page, { file: await picture(page, name, type, width, height), masks: false });
    const hash = await imageHash(page, 'Ảnh bài tập đang căn chỉnh');
    await page.reload(); await expect(page.getByLabel('Ảnh bài tập đang căn chỉnh')).toBeVisible();
    expect(await imageHash(page, 'Ảnh bài tập đang căn chỉnh')).toBe(hash);
  });
}

test('After reload the upload uses baked masked pixels and terminal completion deletes the draft', async ({ page, app }) => {
  let received;
  const response = { submissionId: 'recovered-photo', status: 'FEEDBACK_READY', validation: { diagnosisState: 'VALID', isValid: true },
    studentFeedback: { title: 'Bài làm đúng', hint: 'Em đã tính đúng.' } };
  app.responses.set('POST /student/submissions', ({ route, json }) => { received = route.request().postDataBuffer(); return json(response, 201); });
  app.responses.set('GET /student/submissions/recovered-photo', ({ json }) => json(response));
  await start(page); await openCrop(page);
  await page.reload();
  await page.getByRole('button', { name: 'Dùng toàn ảnh', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await page.getByRole('button', { name: 'KIỂM TRA BÀI TOÁN', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bài làm đúng', level: 2, exact: true })).toBeVisible();
  const jpegStart = received.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  const jpegEnd = received.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2;
  expect(jpegStart).toBeGreaterThan(0); expect(jpegEnd).toBeGreaterThan(jpegStart);
  const pixels = await page.evaluate(async bytes => {
    const uri = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }));
    try {
      const image = new Image(); image.src = uri; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
      return [[0.2, 0.2], [0.75, 0.7]].flatMap(([x, y]) => [...ctx.getImageData(x * canvas.width, y * canvas.height, 1, 1).data].slice(0, 3));
    } finally { URL.revokeObjectURL(uri); }
  }, [...received.subarray(jpegStart, jpegEnd)]);
  expect(pixels.every(channel => channel < 24)).toBe(true);
  await expect.poll(async () => (await storage(page)).imageCount).toBe(0);
  expect(app.requests.filter(request => request.method === 'POST' && request.path === '/student/submissions')).toHaveLength(1);
});

test('Reload after a lost upload response never automatically submits the same photo again', async ({ page, app }) => {
  app.responses.set('POST /student/submissions', ({ route }) => route.abort('failed'));
  await start(page); await openCrop(page, { masks: false });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await page.getByRole('button', { name: 'KIỂM TRA BÀI TOÁN', exact: true }).click();
  await expect(page.getByRole('alertdialog', { name: 'Chưa gửi được ảnh bài làm' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Xem lại ảnh', exact: true })).toBeVisible();
  expect(app.requests.filter(request => request.method === 'POST' && request.path === '/student/submissions')).toHaveLength(1);
  await page.getByRole('button', { name: 'Xem lại ảnh', exact: true }).click();
  await expect(page.getByLabel('Ảnh bài toán em đã chọn')).toBeVisible();
});

test('reload keeps the same approved photo and OCR cooldown', async ({ page, app }) => {
  const problemText = 'Một giỏ có 30 kg táo, đã bán 15 kg. Hỏi còn lại bao nhiêu kg táo?';
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  let reads = 0;
  app.responses.set('POST /student/tutor/inspect', ({ route, json }) => {
    if (++reads === 1) return route.fulfill({
      status: 503,
      headers: { 'retry-after': '90' },
      json: { error: { code: 'TUTOR_RATE_LIMITED' } },
    });
    return json({ kind: 'PROBLEM', problemText, needsProblem: false, lines: [] });
  });
  await start(page);
  await openCrop(page, { mode: 'MATH_TUTOR', masks: false });
  const pausedAt = Date.now();
  await page.clock.install({ time: pausedAt - 5_000 });
  await page.clock.pauseAt(pausedAt);
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Chưa đọc được ảnh đề' });
  const retry = dialog.getByRole('button', { name: 'Đọc lại ảnh', exact: true });
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem('mathvision.math-guide.active.v1') ?? 'null');
    return saved?.checkpoint.photoRetryAt;
  })).toBe(pausedAt + 90_000);
  await page.clock.fastForward(59_999);
  await expect(dialog).toHaveCount(0);
  await page.clock.fastForward(1);
  await expect(retry).toBeDisabled();

  await page.clock.resume();
  await page.reload();
  await expect(retry).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Nhập đề bằng chữ' })).toBeEnabled();
  expect(reads).toBe(1);
  await page.clock.fastForward(31_000);
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page.getByText(problemText, { exact: true }).first()).toBeVisible();
  expect(reads).toBe(2);
});

for (const needsCorrection of [false, true]) test(`Reloaded crop continues to a ${needsCorrection ? 'correctable' : 'correct'} Work Review result`, async ({ page, app, browserName, isMobile }, info) => {
  test.setTimeout(90000);
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 660 });
  const problemText = 'Một giỏ có 30 kg táo, đã bán 15 kg. Hỏi còn lại bao nhiêu kg táo?';
  const correctedWork = '30 - 15 = 15 (kg)';
  const work = needsCorrection ? '30 - 15 = 20 (kg)' : correctedWork;
  const inspect = Promise.withResolvers();
  if (needsCorrection) inspect.resolve();
  app.responses.set('POST /student/tutor/inspect', async ({ json }) => {
    await inspect.promise;
    return json({ kind: 'MIXED', problemText, needsProblem: false, problemNeedsReview: needsCorrection,
      lines: [{ text: work, uncertain: false, box: null }] });
  });
  const review = Promise.withResolvers();
  app.responses.set('POST /student/tutor/work-review', async ({ body, json }) => {
    await review.promise;
    expect([work, correctedWork]).toContain(body.workText);
    const correct = body.workText === correctedWork;
    return json({ sourceId: body.sourceId,
      status: correct ? 'CORRECT' : 'NEEDS_REVISION', summary: 'Em đã trả lời câu hỏi.',
      praise: correct ? 'Em đã tính đúng và ghi đúng đơn vị.' : '',
      nextAction: correct ? 'Em giữ cách làm này nhé.' : 'Em sửa phép trừ nhé.', alternative: '',
      complete: true, completionVersion: 2, missingParts: [], arithmeticVerified: correct,
      rows: [{ lineIndex: 0, sourceText: body.workText, status: correct ? 'OK' : 'FIX',
        errorKind: correct ? 'NONE' : 'CALCULATION', rowKind: 'CALCULATION', arithmeticCorrect: correct,
        feedback: 'Kiểm tra lại phép tính.', hints: [] }] });
  });
  async function expectNoQuiz() {
    const result = page.getByTestId('student-work-review');
    await expect(result.getByText(/Đang chuẩn bị Quiz/)).toHaveCount(0);
    await expect(result.getByRole('button', { name: /Ôn lại bài vừa học|Thử sức với Quiz/ })).toHaveCount(0);
    await expect(result.getByRole('button', { name: 'Hoàn tất nhận xét', exact: true })).toBeEnabled();
    expect(app.requests.filter(({ path }) => path === '/student/quizzes/prepare' || path === '/student/quizzes/from-learning')).toEqual([]);
  }
  await start(page); await openCrop(page, { mode: 'MATH_TUTOR', masks: false, file: await picture(page, 'portrait.png', 'image/png', 500, 1400) });
  const controls = page.getByRole('combobox', { name: 'Cạnh cần chỉnh', exact: true });
  await expect(controls).toHaveCount(0);
  if (!isMobile) {
    const rotate = await page.getByRole('button', { name: 'Xoay ảnh 90 độ', exact: true }).boundingBox();
    const ruler = await page.getByRole('slider', { name: 'Góc căn thẳng ảnh', exact: true }).boundingBox();
    expect(ruler.x).toBeGreaterThanOrEqual(rotate.x + rotate.width);
    expect(ruler.y).toBeLessThan(rotate.y + rotate.height);
    const before = await edges(page);
    await shrinkLeftEdge(page);
    await expect.poll(async () => (await edges(page))[0].x).toBeGreaterThan(before[0].x + 1);
  }
  await page.reload();
  if (!isMobile && !needsCorrection) await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  if (!needsCorrection) {
    try {
      const progress = page.getByRole('progressbar', { name: 'Tiến độ chuẩn bị' });
      const sakugaBar = progress.locator('sakuga-progress').locator('[part="bar"]');
      await expect(sakugaBar).toBeVisible();
      await sakugaBar.scrollIntoViewIfNeeded();
      await expect(progress.locator('sakuga-progress').locator('[part="label"]')).toHaveText(/^\d{1,2}%$/);
      // The fixed overlay and its draw coordinates must share the viewport's scale.
      await expect.poll(() => page.locator('canvas.sakuga-fx').evaluate(canvas => {
        const bounds = canvas.getBoundingClientRect();
        return Math.max(Math.abs(bounds.width - innerWidth), Math.abs(bounds.height - innerHeight));
      })).toBeLessThan(1);
      await expect.poll(() => progress.locator('sakuga-progress').evaluate(element => {
        const canvas = document.querySelector('canvas.sakuga-fx');
        const bar = element.shadowRoot?.querySelector('[part="bar"]');
        const fill = bar?.querySelector('i');
        if (!canvas || !bar || !fill) return false;
        const r = bar.getBoundingClientRect(), scale = canvas.width / innerWidth;
        const edge = fill.getBoundingClientRect().right;
        const pixels = canvas.getContext('2d').getImageData((edge - 12) * scale, Math.max(0, r.top - 36) * scale,
          24 * scale, 34 * scale).data;
        return pixels.some((value, index) => index % 4 === 3 && value > 200);
      })).toBe(true);
      await expect(page.locator('[data-sakuga-fallback-percent]')).toBeHidden();
      await page.screenshot({ path: info.outputPath('sakuga-recognition.png') });
      if (!isMobile) {
        const [screen, imagePanel, progressPanel] = await Promise.all([
          page.getByTestId('lesson-reading-screen').boundingBox(), page.getByTestId('recognition-progress-preview').boundingBox(),
          page.getByTestId('recognition-progress-details').boundingBox(),
        ]);
        expect(imagePanel.y).toBeCloseTo(progressPanel.y, 0);
        const previousTopGap = (screen.height - progressPanel.height - 44) / 2;
        expect(progressPanel.y - screen.y).toBeCloseTo(previousTopGap / 2, -1);
      }
    } finally {
      inspect.resolve();
    }
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 660 });
  }
  const preparation = page.getByTestId('work-review-preparation');
  await expect(preparation).toBeVisible();
  await expect(page.getByText('Cùng nhìn lại bài em làm', { exact: true })).toHaveCount(0);
  const caption = preparation.getByText(/^Bấm tiếp nghĩa là/);
  await expect(caption).toHaveCount(isMobile ? 1 : 0);
  if (needsCorrection) {
    await expect(preparation.getByText(/^Em kiểm tra lại đề với ảnh/)).toHaveCSS('font-style', isMobile ? 'normal' : 'italic');
  }
  if (!isMobile) {
    const leftPhoto = page.getByTestId('guide-source-panel').getByRole('img');
    await expect(leftPhoto).toHaveCount(1);
    await expect(leftPhoto).toBeInViewport({ ratio: 1 });
    const [photoBounds, preparationBounds] = await Promise.all([leftPhoto.boundingBox(), preparation.boundingBox()]);
    expect(photoBounds.height).toBeGreaterThanOrEqual(300);
    expect(photoBounds.x + photoBounds.width).toBeLessThan(preparationBounds.x);
    for (const tab of ['Đối chiếu đề bài', 'Đối chiếu bài làm']) {
      await preparation.getByRole('button', { name: tab }).click();
      await expect(preparation.getByRole('img')).toHaveCount(0);
      await expect(leftPhoto).toBeVisible();
    }
  } else {
    await expect(page.getByTestId('guide-source-photos')).toHaveCount(0);
    for (const [tab, label] of [['Đối chiếu đề bài', 'Ảnh đề bài'], ['Đối chiếu bài làm', 'Ảnh bài em đã làm']]) {
      await preparation.getByRole('button', { name: tab }).click();
      await expect(preparation.getByRole('img', { name: label, exact: true })).toBeVisible();
      await expect(preparation.getByRole('img')).toHaveCount(1);
    }
  }
  const headerBack = page.getByRole('button', { name: 'Quay lại', exact: true });
  const backStyle = button => button.evaluate(element => {
    const { width, height, borderRadius, backgroundColor } = getComputedStyle(element);
    return { width, height, borderRadius, backgroundColor };
  });
  const expectedBackStyle = await backStyle(headerBack);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  const reviewBack = page.getByRole('button', { name: 'Xem lại đề và bài làm', exact: true });
  try {
    const pendingReview = page.getByTestId('student-work-review');
    await expect(pendingReview.getByText('Kiểm tra phép tính', { exact: true }).first()).toBeVisible();
    await expect(pendingReview.getByRole('button', { name: 'Dừng chờ, giữ bài làm' })).toBeVisible();
    await expect(reviewBack).toBeVisible();
    await expect(reviewBack).not.toContainText('Xem lại đề và bài làm');
    expect(await backStyle(reviewBack)).toEqual(expectedBackStyle);
    await expect(headerBack).toHaveCount(0);
    if (!isMobile) {
      const scene = pendingReview.getByTestId('recognition-progress-preview');
      const panel = pendingReview.getByTestId('recognition-progress-details');
      await expect(scene.getByRole('img', { name: 'Ảnh bài em đã làm' })).toBeVisible();
      await expect(panel.locator('sakuga-progress')).toBeVisible();
      const [left, right] = await Promise.all([scene.boundingBox(), panel.boundingBox()]);
      expect(right.x).toBeGreaterThan(left.x + left.width);
      expect(left.y).toBeCloseTo(right.y, 0);
      await page.screenshot({ path: info.outputPath('work-review-progress.png') });
    } else {
      await expect(pendingReview.getByTestId('work-review-photo-frame')).toBeVisible();
    }
  } finally {
    review.resolve();
  }
  const result = page.getByText(needsCorrection ? 'Kiểm tra lại phép tính.' : 'Em làm đúng rồi!', { exact: true });
  await expect(result).toBeVisible();
  if (!needsCorrection) await expectNoQuiz();
  await expect(page.getByText('Các phép tính em cần sửa', { exact: true })).toHaveCount(0);
  const photo = page.getByTestId(needsCorrection ? 'work-evidence-photo-frame' : 'work-review-photo-frame');
  await expect(photo).toBeVisible();
  const reference = page.getByTestId('work-review-reference');
  const photoBody = reference.getByTestId('work-review-reference-content');
  const resize = reference.getByRole('separator', { name: 'Đổi chiều cao khung ảnh' });
  const problemTab = reference.getByRole('button', { name: 'Đề bài', exact: true });
  const workTab = reference.getByRole('button', { name: 'Ảnh đề và bài làm', exact: true });
  await expect(workTab).toHaveAttribute('aria-pressed', 'true');
  await problemTab.click();
  await expect(photoBody.getByText(problemText, { exact: true })).toBeVisible();
  await expect(photo).toHaveCount(0);
  await workTab.press('Enter');
  await expect(workTab).toHaveAttribute('aria-pressed', 'true');
  await expect(photo).toBeVisible();
  const save = page.getByRole('button', { name: 'Lưu bài để học tiếp', exact: true });
  await expect(save).toHaveCount(isMobile ? 1 : 0);
  if (!isMobile) {
    await expect(result).toBeInViewport({ ratio: 1 });
    const left = page.getByTestId('work-review-photo-column');
    const right = page.getByTestId('work-review-result-column');
    await expect(right.getByText(await result.textContent(), { exact: true })).toBeVisible();
    await expect(left.getByTestId('work-review-reference')).toBeVisible();
    await expect(resize).toHaveCount(0);
    await expect.poll(() => photoBody.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
    if (!needsCorrection) {
      await expect(right.getByRole('button', { name: 'Xem nhận xét chi tiết', exact: true })).toBeInViewport();
      const completion = right.getByRole('button', { name: 'Hoàn tất nhận xét', exact: true });
      await expect(completion).toBeInViewport();
      const [resultColumn, completionBox] = await Promise.all([right.boundingBox(), completion.boundingBox()]);
      for (const title of ['Xem nhận xét chi tiết', 'Hoàn tất nhận xét']) {
        const action = right.getByRole('button', { name: title, exact: true });
        const button = await action.boundingBox();
        expect(button.x).toBeCloseTo(resultColumn.x, 0);
        expect(button.width).toBeCloseTo(resultColumn.width, 0);
        expect(button.height).toBeCloseTo(completionBox.height, 0);
      }
      await right.getByRole('button', { name: 'Xem nhận xét chi tiết', exact: true }).click();
      await expect(right.getByText('Em đã trả lời câu hỏi.', { exact: true })).toBeVisible();
      await right.getByRole('button', { name: 'Thu gọn nhận xét', exact: true }).click();
    }
    const [a, b] = await Promise.all([left.boundingBox(), right.boundingBox()]);
    expect(a.x + a.width).toBeLessThanOrEqual(b.x);
    expect(b.x + b.width).toBeLessThanOrEqual(1281);
    expect(Math.abs(a.y - b.y)).toBeLessThan(4);
    expect((await photo.boundingBox()).height).toBeGreaterThan(320);
    const checkReviewGutters = async () => {
      const [main, card, search] = await Promise.all([
        page.getByRole('main').boundingBox(),
        page.getByTestId('student-work-review').boundingBox(),
        page.locator('.student-workspace-search').boundingBox(),
      ]);
      expect(Math.abs(card.x - search.x)).toBeLessThan(3);
      expect(Math.abs(main.x + main.width - card.x - card.width - (search.x - main.x))).toBeLessThan(3);
    };
    await checkReviewGutters();
    await page.getByRole('button', { name: 'Thu gọn menu' }).click();
    await expect(page.getByRole('button', { name: 'Mở rộng menu' })).toBeVisible();
    const sidebar = page.locator('.student-workspace-sidebar');
    await expect.poll(() => sidebar.evaluate(element => element.offsetWidth)).toBe(80);
    await checkReviewGutters();
    await expect(photo).toBeInViewport();
    await page.screenshot({ path: info.outputPath('review-result.png') });
    if (!needsCorrection) {
      expect(a.width).toBeGreaterThan(b.width);
      expect((await photo.boundingBox()).height).toBeGreaterThan(210);
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect.poll(async () => (await photo.boundingBox()).height).toBeGreaterThan(330);
      await expect(photo).toBeInViewport();
      await expect(right.getByRole('button', { name: 'Hoàn tất nhận xét', exact: true })).toBeInViewport();
    }
  } else {
    expect((await photo.boundingBox()).y).toBeLessThan((await result.boundingBox()).y);
    await expect(page.getByTestId('work-review-photo-column')).toHaveCount(0);
    expect((await save.boundingBox()).height).toBeGreaterThanOrEqual(52);
    await expect(resize).toBeVisible();
    const currentHeight = async () => Number(await resize.getAttribute('aria-valuenow'));
    const initial = await currentHeight();
    await expect.poll(() => photoBody.evaluate(node => node.scrollHeight - node.clientHeight)).toBeGreaterThan(0);
    await resize.press('ArrowDown');
    await expect.poll(currentHeight).toBeGreaterThan(initial);
    await resize.press('ArrowUp');
    await expect.poll(currentHeight).toBe(initial);
    if (browserName === 'chromium') {
      await resize.scrollIntoViewIfNeeded();
      const { x, y, width, height } = await resize.boundingBox();
      const start = { x: x + width / 2, y: y + height / 2 };
      const client = await page.context().newCDPSession(page);
      const drag = async (from, dy) => {
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...from, y: from.y + dy / 2 }] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...from, y: from.y + dy }] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      try {
        await drag(start, 58);
        await expect.poll(currentHeight).toBeGreaterThan(initial);
        const bodyBox = await photoBody.boundingBox();
        await drag({ x: bodyBox.x + bodyBox.width / 2, y: bodyBox.y + bodyBox.height - 12 }, -86);
        await expect.poll(() => photoBody.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
        const updated = await resize.boundingBox();
        await drag({ x: updated.x + updated.width / 2, y: updated.y + updated.height / 2 }, -58);
        await expect.poll(currentHeight).toBeLessThan(initial + 25);
      } finally {
        await client.detach();
      }
    }
  }
  await page.reload();
  await expect(result).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/inspect')).toHaveLength(1);
  expect(app.requests.filter(request => request.path === '/student/tutor/work-review')).toHaveLength(1);
  if (isMobile && !needsCorrection) {
    await save.click();
    await expect(page.getByRole('button', { name: 'Đã lưu bài của em', exact: true })).toBeDisabled();
  }
  await expect(headerBack).toHaveCount(0);
  await reviewBack.press('Enter');
  await expect(preparation).toBeVisible();
  await expect(headerBack).toBeVisible();

  if (needsCorrection) {
    await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
    await page.getByRole('button', { name: 'Em nhập dòng vừa sửa', exact: true }).click();
    await page.getByRole('textbox', { name: 'Dòng em vừa sửa', exact: true }).fill(correctedWork);
    await page.getByRole('button', { name: 'Nhận xét lại bài', exact: true }).click();
    const success = page.getByText('Em làm đúng rồi!', { exact: true });
    await expect(success).toBeVisible();
    await expectNoQuiz();
    await expect(reference.getByRole('button', { name: 'Bài làm', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(photoBody.getByText(correctedWork, { exact: true })).toBeVisible();
    await expect(photoBody.getByText(work, { exact: true })).toHaveCount(0);
    await expect(photoBody.getByRole('img')).toHaveCount(0);
    await problemTab.press('Enter');
    await expect(photoBody.getByText(problemText, { exact: true })).toBeVisible();
    if (!isMobile) {
      const [left, right] = await Promise.all([reference.boundingBox(), page.getByTestId('work-review-result-column').boundingBox()]);
      expect(left.x + left.width).toBeLessThanOrEqual(right.x);
    }
    await reference.getByRole('button', { name: 'Bài làm', exact: true }).click();
    await page.screenshot({ path: info.outputPath('corrected-work-result.png') });
    await page.getByRole('button', { name: 'Hoàn tất nhận xét', exact: true }).click();
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  }
});

test('Work Review locates only the source-bound correction and keeps both cards keyboard operable', async ({ page, app }) => {
  const problemText = 'Một giỏ có 30 kg táo, đã bán 15 kg. Hỏi còn lại bao nhiêu kg táo?';
  const work = ['30 - 15 = 20 (kg)', 'Đáp số: 20 kg.'];
  const hints = ['Em tính lại phép trừ 30 − 15.', 'Em đối chiếu đáp số với phép trừ vừa sửa.'];
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/tutor/inspect', ({ json }) => json({ kind: 'MIXED', problemText,
    needsProblem: false, problemNeedsReview: false,
    lines: work.map((text, index) => ({ text, uncertain: index === 1, box: index === 0 ? [100, 200, 800, 290] : null })) }));
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => json({ sourceId: body.sourceId,
    status: 'NEEDS_REVISION', summary: 'Em kiểm tra lại bài.', praise: '', nextAction: 'Em sửa cùng lúc nhé.', alternative: '',
    complete: true, completionVersion: 2, missingParts: [], arithmeticVerified: false,
    rows: work.map((sourceText, lineIndex) => ({ lineIndex, sourceText, status: 'FIX',
      errorKind: lineIndex === 0 ? 'CALCULATION' : 'DEPENDENT', rowKind: lineIndex === 0 ? 'CALCULATION' : 'ANSWER',
      arithmeticCorrect: lineIndex === 0 ? false : null, feedback: 'Em đối chiếu dòng này.', hints: [hints[lineIndex]] })) }));
  await start(page);
  await openCrop(page, { masks: false, mode: 'MATH_TUTOR' });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await expect(page.getByText('Em đối chiếu với ảnh các dòng cần xác nhận: 2.', { exact: true })).toBeVisible();
  const requests = () => app.requests.filter(request => request.path === '/student/tutor/work-review');
  expect(requests()).toHaveLength(0);
  await page.getByRole('button', { name: 'Em đã đối chiếu · Xem nhận xét', exact: true }).click();
  const located = page.getByTestId('work-evidence-line-0');
  const unlocated = page.getByTestId('work-evidence-line-1');
  const region = page.getByTestId('work-evidence-region-0');
  const borderWidth = () => region.evaluate(element => parseFloat(getComputedStyle(element).borderTopWidth));
  await expect(region).toBeVisible();
  expect(requests()).toHaveLength(1);
  expect(requests()[0].body.workText).toBe(work.join('\n'));
  await expect(page.getByTestId('work-evidence-region-1')).toHaveCount(0);
  await expect(unlocated).toContainText('Đáp số: 20 kg.');
  await expect(unlocated).not.toContainText('Chưa xác định được vị trí dòng này trên ảnh.');
  await expect(page.getByText(/^Chưa xác định được vị trí một số dòng cần sửa trên ảnh\./)).toHaveCount(0);
  await expect(page.getByText('Chọn dòng cần xem lại để mở gợi ý.', { exact: true })).toHaveCount(0);
  await page.getByTestId('work-review-reference').getByRole('button', { name: 'Đề bài', exact: true }).click();
  await expect(region).toHaveCount(0);
  await located.click();
  await expect(located).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(borderWidth).toBeGreaterThan(3);
  const firstCard = page.getByTestId('work-evidence-card-0');
  const secondCard = page.getByTestId('work-evidence-card-1');
  const firstHint = firstCard.getByRole('button', { name: 'Gợi ý sửa dòng này', exact: true });
  await page.keyboard.press('Tab');
  await expect(firstHint).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(firstCard.getByText(hints[0], { exact: true })).toBeVisible();
  await expect(secondCard.getByText(hints[0], { exact: true })).toHaveCount(0);
  await located.focus();
  await page.keyboard.press('Tab');
  await expect(unlocated).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(unlocated).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(hints[0], { exact: true })).toHaveCount(0);
  const secondHint = secondCard.getByRole('button', { name: 'Gợi ý sửa dòng này', exact: true });
  await expect(firstCard.getByRole('button', { name: 'Gợi ý sửa dòng này', exact: true })).toHaveCount(0);
  await secondHint.click();
  await expect(secondCard.getByText(hints[1], { exact: true })).toBeVisible();
  await expect.poll(borderWidth).toBeLessThan(3);
  await expect(page.getByTestId('work-evidence-region-1')).toHaveCount(0);
});

test('Work Review keeps separately captured problem and work photos in their own tabs', async ({ page, app }, info) => {
  const problemText = 'Một giỏ có 30 kg táo, đã bán 15 kg. Hỏi còn lại bao nhiêu kg táo?';
  const work = '30 - 15 = 15 (kg)';
  let reads = 0;
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/quizzes/from-learning', ({ json }) => json({ offered: false, quiz: null }));
  app.responses.set('POST /student/tutor/inspect', ({ json }) => json(++reads === 1
    ? { kind: 'WORK', problemText: '', needsProblem: true, lines: [{ text: work, uncertain: false, box: null }] }
    : { kind: 'PROBLEM', problemText, needsProblem: false, lines: [] }));
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => json({ sourceId: body.sourceId,
    status: 'CORRECT', complete: true, completionVersion: 2, summary: 'Em đã trả lời đầy đủ.', praise: 'Em đã tính đúng.',
    nextAction: 'Em giữ cách làm này nhé.', alternative: '', rows: [{ lineIndex: 0, sourceText: work, status: 'OK',
      rowKind: 'CALCULATION', errorKind: 'NONE', arithmeticCorrect: true, feedback: 'Phép trừ đúng.', hints: [] }] }));
  await start(page);
  for (const [mode, name, width, height] of [['MATH_TUTOR', 'work.png', 500, 1200], [null, 'problem.png', 900, 500]]) {
    await openCrop(page, { masks: false, mode, file: await picture(page, name, 'image/png', width, height) });
    await page.getByRole('button', { name: 'Dùng toàn ảnh', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
    if (mode) await page.getByRole('button', { name: 'Chụp thêm đề bài' }).click();
  }
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  const reference = page.getByTestId('work-review-reference');
  const workPhoto = reference.getByRole('img', { name: 'Ảnh bài em đã làm', exact: true });
  const problemPhoto = reference.getByRole('img', { name: 'Ảnh đề bài đã che thông tin', exact: true });
  const ratio = image => image.evaluate(async node => { await node.decode(); return node.naturalWidth / node.naturalHeight; });
  await expect(workPhoto).toBeVisible();
  expect(await ratio(workPhoto)).toBeCloseTo(500 / 1200, 1);
  await page.screenshot({ path: info.outputPath('separate-work-photo.png') });
  await reference.getByRole('button', { name: 'Ảnh đề bài', exact: true }).click();
  await expect(workPhoto).toHaveCount(0);
  expect(await ratio(problemPhoto)).toBeCloseTo(900 / 500, 1);
  await page.screenshot({ path: info.outputPath('separate-problem-photo.png') });
  await reference.getByRole('button', { name: 'Ảnh bài làm', exact: true }).click();
  await expect(problemPhoto).toHaveCount(0);
  await expect(workPhoto).toBeVisible();
  await page.reload();
  await expect(reference.getByRole('button', { name: 'Bài làm', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(reference.getByText(work, { exact: true })).toBeVisible();
  await expect(workPhoto).toHaveCount(0);
  await reference.getByRole('button', { name: 'Ảnh đề bài', exact: true }).click();
  expect(await ratio(problemPhoto)).toBeCloseTo(900 / 500, 1);
  expect(reads).toBe(2);
  expect(app.requests.filter(request => request.path === '/student/tutor/work-review')).toHaveLength(1);
});

test('Home and Lessons discard older OCR and keep the selected photo through a double review click', async ({ page, app }) => {
  test.setTimeout(90000);
  const delayed = Promise.withResolvers();
  const completed = Promise.withResolvers();
  const oldWork = 'Đáp số: 999 kg.';
  const currentWork = '2,8 + 1,2 = 4';
  let reads = 0;
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/tutor/inspect', async ({ json }) => {
    const first = ++reads === 1;
    if (first) await delayed.promise;
    try {
      return await json({ kind: 'MIXED', problemText: 'Tính tổng các số đã cho.', needsProblem: false,
        lines: [{ text: first ? oldWork : currentWork, uncertain: false, box: null }] });
    } finally { if (first) completed.resolve(); }
  });
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => {
    expect(body.workText).toBe(currentWork);
    return json({ sourceId: body.sourceId, status: 'NEEDS_REVIEW', complete: null, completionVersion: 2,
      arithmeticVerified: true, summary: 'Chưa đối chiếu toàn bài.', praise: '', nextAction: 'Em giữ bài để thử lại nhé.', alternative: '',
      rows: [{ sourceText: currentWork, lineIndex: 0, status: 'OK', rowKind: 'CALCULATION',
        arithmeticCorrect: true, errorKind: 'NONE', feedback: 'Dòng đã kiểm tra.', hints: [] }] });
  });
  await start(page);
  try {
    await page.getByRole('button', { name: 'Chụp bài toán', exact: true }).click();
    await openCrop(page, { mode: null, masks: false, file: await picture(page, 'a.png') });
    await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
    await expect.poll(() => reads).toBe(1);
    await page.goto(`${sites.portal.origin}/study/lessons`);
    await page.getByRole('button', { name: 'Chương 2: Số thập phân', exact: true }).click();
    await page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true }).click();
    await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).click();
    await page.getByRole('button', { name: 'Bài 1 · Cộng số thập phân', exact: true }).click();
    await page.getByRole('button', { name: 'Chụp bài làm: Cộng số thập phân', exact: true }).click();
    await openCrop(page, { mode: null, masks: false, file: await picture(page, 'b.png', 'image/png', 992, 540) });
    await page.getByRole('button', { name: 'Dùng toàn ảnh', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
    await expect(page.getByText(currentWork, { exact: true })).toBeVisible();
    delayed.resolve();
    await completed.promise;
    await expect(page.getByText(oldWork, { exact: true })).toHaveCount(0);
    const review = page.getByRole('button', { name: 'Bài đã làm', exact: true });
    await review.evaluate(button => { button.click(); button.click(); });
    await expect(page.getByText('Chưa đối chiếu toàn bài.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Chưa đối chiếu toàn bài.', { exact: true })).toBeVisible();
    expect(app.requests.filter(request => request.path === '/student/tutor/work-review')).toHaveLength(1);
    expect(reads).toBe(2);
  } finally { delayed.resolve(); }
});

test('A known submission resumes by GET after reload without uploading again', async ({ page, app }) => {
  let completed = false;
  const pending = { submissionId: 'resume-photo', status: 'PROCESSING' };
  app.responses.set('POST /student/submissions', ({ json }) => json(pending, 201));
  app.responses.set('GET /student/submissions/resume-photo', ({ json }) => json(completed ? { ...pending, status: 'FEEDBACK_READY',
    validation: { diagnosisState: 'VALID', isValid: true }, studentFeedback: { title: 'Bài làm đúng', hint: 'Em tính đúng.' } } : pending));
  await start(page); await openCrop(page, { masks: false });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await page.getByRole('button', { name: 'KIỂM TRA BÀI TOÁN', exact: true }).click();
  await expect.poll(async () => (await storage(page)).rows[0]?.meta.arithmeticSubmissionId).toBe('resume-photo');
  completed = true; await page.reload();
  await expect(page.getByRole('heading', { name: 'Bài làm đúng', level: 2, exact: true })).toBeVisible();
  expect(app.requests.filter(request => request.method === 'POST' && request.path === '/student/submissions')).toHaveLength(1);
  expect(app.requests.some(request => request.method === 'GET' && request.path === '/student/submissions/resume-photo')).toBe(true);
});

test('Math Guide keeps the recognized problem and masked preview after F5', async ({ page, app }) => {
  const problemText = 'Lan có 12 viên bi, Minh cho Lan thêm 3 viên. Hỏi Lan có bao nhiêu viên bi?';
  app.responses.set('POST /student/tutor/inspect', ({ json }) =>
    json({ kind: 'PROBLEM', problemText, lines: [], needsProblem: false }));
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  await start(page);
  await openCrop(page, { masks: false, mode: 'MATH_TUTOR' });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  const confirmation = page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' });
  await expect(confirmation).toBeVisible();
  await expect(page.getByLabel('Ảnh đề bài đã che thông tin')).toBeVisible();
  await page.reload();
  await expect(confirmation).toBeVisible();
  await expect(page.getByLabel('Ảnh đề bài đã che thông tin')).toBeVisible();
  await expect(page.getByText(/Lan có 12 viên bi/).first()).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/inspect')).toHaveLength(1);
});

test('Interrupted tutor photo reading requires explicit continuation after F5', async ({ page, app }) => {
  app.responses.set('POST /student/tutor/inspect', ({ route }) => route.abort('failed'));
  await start(page); await openCrop(page, { masks: false, mode: 'MATH_TUTOR' });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  await expect.poll(() => app.requests.filter(request => request.path === '/student/tutor/inspect').length).toBe(1);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Tiếp tục đọc ảnh', exact: true })).toBeVisible();
  expect(app.requests.filter(request => request.path === '/student/tutor/inspect')).toHaveLength(1);
  await page.getByRole('button', { name: 'Tiếp tục đọc ảnh', exact: true }).click();
  await expect.poll(() => app.requests.filter(request => request.path === '/student/tutor/inspect').length).toBe(2);
});

test('A quota failure is reported without claiming the photo was saved', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'images') throw new DOMException('Storage full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  // Navigating to camera would reset the injected fault, so install it for each new document too.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'images') throw new DOMException('Storage full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await openCrop(page, { masks: false });
  await expect(page.getByText('Chưa lưu được ảnh trên thiết bị. Em vẫn có thể làm tiếp; tải lại trang có thể làm mất ảnh.', { exact: true })).toBeVisible();
  expect((await storage(page)).imageCount).toBe(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Chọn lại ảnh', exact: true })).toBeVisible();
});

test('Interrupted tutor photo recovery can switch to typed input without sending the image again', async ({ page, app }) => {
  app.responses.set('POST /student/tutor/inspect', ({ route }) => route.abort('failed'));
  await start(page);
  await openCrop(page, { masks: false, mode: 'MATH_TUTOR' });
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh', exact: true }).click();
  const inspectRequests = () => app.requests.filter(request => request.path === '/student/tutor/inspect').length;
  await expect.poll(inspectRequests).toBe(1);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Tiếp tục đọc ảnh', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nhập đề bằng chữ', exact: true }).click();
  await expect(page.getByPlaceholder('Nhập nội dung ở đây nhé…', { exact: true })).toBeVisible();
  expect(inspectRequests()).toBe(1);
});

test('F5 before privacy confirmation recovers the image and mask until the 30 second deadline', async ({ page }) => {
  await start(page);
  const photo = await openPrivacy(page, undefined, 'MATH_TUTOR');
  const box = await photo.boundingBox();
  await page.mouse.move(box.x + box.width * .15, box.y + box.height * .15);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .45, box.y + box.height * .38, { steps: 5 });
  await page.mouse.up();
  const undo = page.getByRole('button', { name: 'Hoàn tác vùng che vừa vẽ' });
  await expect(undo).toBeVisible();
  const temporary = (await storage(page)).rows[0];
  expect(temporary?.step).toBe('privacy');
  expect(temporary.expiresAt - temporary.createdAt).toBe(30000);

  await page.reload();
  await expect(photo).toBeVisible();
  await expect(undo).toBeVisible();
  await expect(page.getByRole('checkbox')).not.toBeChecked();

  await storage(page, 'expire');
  await page.reload();
  await expect(page).toHaveURL(/\/study\/camera\?mode=MATH_TUTOR/);
  await expect(page.getByRole('button', { name: 'Chọn ảnh từ thư viện' })).toBeVisible();
  expect((await storage(page)).imageCount).toBe(0);
});
