import { test, expect, sites, login } from '../browser/fixtures.mjs';

const lesson = {
  sessionId: 'lesson-problem-panel-fixture', revision: 0, topic: 'Phân số', goal: 'Đọc đúng đề',
  outline: ['Tìm số bút'], stepIndex: 0, completed: [], status: 'READY', feedback: '',
  hintLevel: 0, hintCount: 2, revealedHints: [],
  step: { kind: 'MATH', title: 'Tìm số bút', question: 'Có bao nhiêu cây bút?', explanation: 'Em đọc lại đề.',
    expression: '', choices: [], unit: 'bút', workExcerpt: '', answerFormat: 'INTEGER' },
};
const short = 'Nam có 3 cây bút.';
const few = 'Nam có 3 cây bút.\nLan có 5 cây bút.\nHai bạn có bao nhiêu cây bút?';
const long = Array.from({ length: 38 }, (_, i) => 'Dòng ' + (i + 1) + ' có 1/2 + 2/3 số bút.').join('\n') + '\nCâu cuối cần đọc.';
const panel = page => page.getByTestId('lesson-problem-reference');
const body = page => page.getByTestId('lesson-problem-content');
const handle = page => page.getByRole('separator', { name: 'Đổi chiều cao khung đề' });
const dock = page => page.getByTestId('lesson-fixed-tools');

async function setup(page, app) {
  app.realStudent = true;
  app.responses.set('POST /student/tutor/lesson', ({ json }) => json(lesson));
  app.responses.set('POST /student/tutor/lesson/resume', ({ json }) => json(lesson));
  app.responses.set('POST /student/quizzes/prepare', ({ json }) => json({ status: 'READY' }));
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  app.responses.set('POST /student/tutor/lesson/media/prepare', ({ json }) => json({ phase: 'ready' }));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
}

async function start(page) {
  await page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số' }).click();
  await page.getByRole('button', { name: 'Bắt đầu từng bước', exact: true }).click();
  await page.getByRole('button', { name: 'Bắt đầu giải', exact: true }).click();
  await expect(panel(page)).toBeVisible();
}

async function openText(page, problem) {
  await page.goto(sites.portal.origin + '/study/learning/math-guide?' + new URLSearchParams({ problemText: problem }));
  await start(page);
}

async function openPhoto(page, app, width, height, problem, browserName) {
  app.responses.set('POST /student/tutor/inspect', ({ json }) => json({ kind: 'PROBLEM', problemText: problem, lines: [], needsProblem: false }));
  await page.goto(sites.portal.origin + '/study/camera?mode=MATH_TUTOR');
  const source = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#fff6df';
    paint.fillRect(0, 0, width, height);
    const size = Math.max(14, Math.min(35, width / 25));
    paint.font = size + 'px sans-serif';
    paint.fillStyle = '#282039';
    for (let y = size + 8; y < height - 5; y += size * 2.2) paint.fillText('Tính 3 + 5 = ?', 10, y);
    return canvas.toDataURL('image/png').split(',')[1];
  }, { width, height });
  if (browserName === 'firefox') {
    // Playwright closes Firefox's intercepted native dialog before injecting the file.
    await page.evaluate(() => document.addEventListener('cancel', event => {
      if (event.target instanceof HTMLInputElement && event.target.type === 'file') event.stopImmediatePropagation();
    }, { capture: true, once: true }));
  }
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click();
  await (await chooser).setFiles({ name: 'phieu-toan.png', mimeType: 'image/png', buffer: Buffer.from(source, 'base64') });
  const privacy = page.getByRole('checkbox', { name: 'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh' });
  await expect(privacy).toBeVisible();
  await privacy.click();
  await page.getByRole('button', { name: 'Tiếp tục xem lại' }).click();
  await page.getByRole('button', { name: 'Xác nhận cắt ảnh' }).click();
  await start(page);
}

async function screenshot(page, info, name) {
  const path = info.outputPath(name + '.png');
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: 'image/png' });
}

async function geometry(page) {
  return body(page).evaluate(element => ({
    shown: element.clientHeight,
    natural: element.firstElementChild.offsetHeight,
    scroll: element.scrollHeight,
  }));
}

async function respectsDock(page, baseline) {
  await expect.poll(async () => {
    const [card, tools] = await Promise.all([panel(page).boundingBox(), dock(page).boundingBox()]);
    return card.y + card.height - tools.y;
  }).toBeLessThanOrEqual(-5);
  if (baseline !== undefined) expect((await dock(page).boundingBox()).y).toBeCloseTo(baseline, 0);
  await expect(dock(page)).toBeInViewport();
}

async function drag(page, distance, browserName, isMobile, cancel = false) {
  const box = await handle(page).boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const target = Math.round(Math.max(1, Math.min(page.viewportSize().height - 1, y + distance)));
  if (isMobile && browserName === 'chromium') {
    const client = await page.context().newCDPSession(page);
    try {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round((y + target) / 2) }] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: target }] });
      await client.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
    } finally { await client.detach(); }
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, target, { steps: 3 });
    await page.mouse.up();
  }
}

test('problem panel fits short text and bounds long text above the mobile dock', async ({ page, app, isMobile, browserName }, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, app);
  for (const [index, text] of [short, few].entries()) {
    await openText(page, text);
    await expect(handle(page)).toBeVisible();
    await drag(page, 900, browserName, isMobile);
    await expect.poll(async () => {
      const box = await geometry(page);
      return Math.max(Math.abs(box.shown - box.natural), box.scroll - box.shown);
    }).toBeLessThanOrEqual(1);
    await respectsDock(page);
    if (index === 0) await screenshot(page, info, 'mobile-short-maximum');
  }
  await openText(page, long);
  await expect(panel(page).getByText(/Kéo đổi chiều cao|Cuộn để đọc hết/)).toHaveCount(0);
  const dockY = (await dock(page).boundingBox()).y;
  await drag(page, 900, browserName, isMobile);
  await expectsMaximum(page);
  await respectsDock(page, dockY);
  await screenshot(page, info, 'mobile-long-maximum');
  await body(page).evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect.poll(() => body(page).evaluate(element => element.scrollHeight - element.clientHeight - element.scrollTop)).toBeLessThanOrEqual(1);
  await drag(page, -900, browserName, isMobile, true);
  await handle(page).press('Home');
  await expect(handle(page)).toHaveAttribute('aria-valuenow', '64');
  await screenshot(page, info, 'mobile-shrunk');
  await handle(page).press('ArrowDown');
  await expect(handle(page)).toHaveAttribute('aria-valuenow', '88');
  await page.getByRole('button', { name: 'Thu gọn đề bài' }).click();
  await expect(handle(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mở đề bài' }).click();
  await expect(handle(page)).toHaveAttribute('aria-valuenow', '88');

  for (const width of [320, 360, 375, 390, 414, 430, 768, 1024]) {
    await page.setViewportSize({ width, height: width < 768 ? 710 : 800 });
    if (width < 768) {
      await handle(page).press('End');
      await respectsDock(page);
    } else {
      await expect(handle(page)).toHaveCount(0);
      await expect(body(page)).toHaveCSS('overflow-y', 'visible');
    }
  }
  await page.setViewportSize({ width: 667, height: 375 });
  // These tests can set viewport width independently of pointer capabilities.
  await handle(page).press('End');
  await respectsDock(page);
});

async function expectsMaximum(page) {
  await expect.poll(async () => {
    const [now, max] = await Promise.all([handle(page).getAttribute('aria-valuenow'), handle(page).getAttribute('aria-valuemax')]);
    return now !== null && max !== null && now === max && Number(max) > 64;
  }).toBe(true);
}

test('problem panel desktop shares one scrollbar for both columns and fits natural text', async ({ page, app, isMobile }, info) => {
  test.skip(isMobile, 'Desktop columns use a fine pointer.');
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await setup(page, app);
  for (const text of [short, few, long.split('\n').slice(0, 10).join('\n'), long]) {
    await openText(page, text);
    await expect(handle(page)).toHaveCount(0);
    await expect(body(page)).toHaveCSS('overflow-y', 'visible');
    const sizing = await geometry(page);
    expect(sizing.shown).toBeGreaterThanOrEqual(sizing.scroll - 1);
    expect(sizing.shown).toBeCloseTo(sizing.natural, 0);
  }
  await expect(body(page).getByTestId('stacked-fraction').first()).toBeVisible();
  const [left, right] = await Promise.all([panel(page).boundingBox(), page.getByTestId('lesson-working-area').boundingBox()]);
  expect(left.x + left.width).toBeLessThan(right.x);
  await screenshot(page, info, 'desktop-text');
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(handle(page)).toHaveCount(0);
  }
  const shared = page.getByTestId('lesson-workspace-scroll');
  await shared.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(body(page).getByText('Câu cuối cần đọc.', { exact: false }).last()).toBeVisible();
  await expect.poll(() => shared.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await page.evaluate(() => { document.documentElement.style.zoom = '1.2'; });
  await expect(body(page)).toHaveCSS('overflow-y', 'visible');
  await expect(handle(page)).toHaveCount(0);
});

test('problem panel photo uses intrinsic size for wide, square, and tall images', async ({ page, app, isMobile, browserName }, info) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 850 });
  await setup(page, app);
  for (const [label, width, height] of [['wide', 960, 128], ['square', 420, 420], ['tall', 480, 1460]]) {
    await openPhoto(page, app, width, height, long, browserName);
    const photoTab = page.getByRole('radio', { name: 'Xem ảnh đề bài' });
    const textTab = page.getByRole('radio', { name: 'Xem đề bài bằng chữ' });
    if (isMobile) {
      await handle(page).press('End');
      await expectsMaximum(page);
    }
    await photoTab.click();
    const photo = body(page).getByRole('img', { name: 'Ảnh đề bài đã che thông tin' });
    await expect.poll(() => photo.evaluate(element => element.naturalHeight)).toBeGreaterThan(0);
    const ratioError = await photo.evaluate(element => {
      const box = element.getBoundingClientRect();
      return Math.abs(box.width / box.height - element.naturalWidth / element.naturalHeight);
    });
    expect(ratioError).toBeLessThan(.1);
    if (!isMobile || label === 'wide') {
      await expect.poll(async () => {
        const sizing = await geometry(page);
        return Math.max(sizing.scroll - sizing.shown, Math.abs(sizing.shown - sizing.natural));
      }).toBeLessThanOrEqual(1);
    }
    if (isMobile) {
      await respectsDock(page);
      if (label === 'wide') await screenshot(page, info, 'mobile-image');
      if (label === 'tall') {
        await drag(page, 900, browserName, isMobile);
        await expectsMaximum(page);
        await respectsDock(page);
        await expect.poll(async () => (await geometry(page)).scroll - (await geometry(page)).shown).toBeGreaterThan(50);
      }
    } else {
      await expect(handle(page)).toHaveCount(0);
      if (label !== 'square') await screenshot(page, info, 'desktop-image-' + label);
    }
    await textTab.click();
    await expect(body(page)).toContainText('Câu cuối cần đọc.');
    await photoTab.click();
    await expect(photo).toBeVisible();
    if (label === 'wide') {
      await photo.evaluate(element => { element.src = 'data:image/png;base64,invalid'; });
      await expect(body(page).getByRole('alert')).toHaveText('Chưa mở được ảnh đề bài.');
    }
  }
});
