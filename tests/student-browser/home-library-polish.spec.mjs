import { readFileSync } from 'node:fs';
import { test, expect, sites, login } from '../browser/fixtures.mjs';

const curriculum = JSON.parse(readFileSync(new URL('../../apps/student-mobile/src/data/primaryMathCurriculumData.json', import.meta.url), 'utf8'));
const gradeFive = curriculum.filter(problem => problem.grade === 5);
const widths = [360, 390, 430, 768, 1024, 1280, 1440];
const home = `${sites.portal.origin}/study/`;

async function noPageOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
}

test('the Home mascot floats repeatedly and rests when motion is reduced or the banner is offscreen', async ({ page, app }) => {
  app.realStudent = true;
  const { width } = page.viewportSize();
  await page.setViewportSize({ width, height: 640 });
  await login(page, 'STUDENT');
  const mascot = page.locator('[data-home-mascot]');
  await expect(mascot).toHaveAttribute('data-home-mascot', 'moving');
  await expect(mascot).toHaveCSS('animation-iteration-count', 'infinite');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(mascot).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const homeHero = page.getByTestId('home-hero');
  await page.getByRole('heading', { name: 'Bài học gợi ý cho em' }).evaluate(heading =>
    heading.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect(homeHero).not.toBeInViewport();
  await expect(mascot).toHaveAttribute('data-home-mascot', 'still');
  await expect(mascot).toHaveCSS('animation-name', 'none');
  await homeHero.scrollIntoViewIfNeeded();
  await expect(mascot).toHaveCSS('animation-iteration-count', 'infinite');
});

test('learning journey separates review, practice, camera and quizzes', async ({ page, app, isMobile }, testInfo) => {
  app.realStudent = true;
  await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 900 });
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(home);

  const journey = page.getByTestId('learning-journey');
  const labels = [
    'Khám phá. Chụp đề, học từng bước.',
    'Ôn tập. Xem lại kiến thức và ví dụ.',
    'Luyện tập. Làm thêm bài cùng dạng.',
    'Kiểm tra. Tự làm câu đố.',
  ];
  const stage = label => journey.getByRole('button', { name: label, exact: true });
  const [explore, review, practice, check] = labels.map(stage);
  const stages = journey.getByRole('button');
  await journey.scrollIntoViewIfNeeded();
  await expect(stages).toHaveCount(labels.length);
  for (const [index, label] of labels.entries()) {
    await expect(stages.nth(index)).toHaveAccessibleName(label);
    await expect(stages.nth(index).getByText(String(index + 1), { exact: true })).toBeVisible();
  }
  await noPageOverflow(page);
  await journey.screenshot({ path: testInfo.outputPath(`hanh-trinh-${testInfo.project.name}.png`) });
  if (isMobile) await review.click();
  else await review.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Ôn tập Toán lớp 5', exact: true });
  await expect(sheet.getByRole('heading', { name: 'Ôn phép tính với số tự nhiên', exact: true })).toBeVisible();
  await expect(sheet.getByRole('heading', { name: 'Ví dụ mẫu', exact: true })).toBeVisible();
  await expect(sheet.getByText(/960/)).toBeVisible();
  await expect(page).toHaveURL(home);
  await sheet.getByRole('button', { name: 'Chủ đề sau', exact: true }).click();
  await expect(sheet.getByRole('heading', { name: 'Đọc, viết và so sánh số thập phân', exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Chủ đề trước', exact: true }).click();
  await expect(sheet.getByRole('heading', { name: 'Ôn phép tính với số tự nhiên', exact: true })).toBeVisible();
  await noPageOverflow(page);
  await sheet.screenshot({ path: testInfo.outputPath(`pr203-journey-review-${testInfo.project.name}.jpg`), type: 'jpeg', quality: 90 });

  await sheet.getByRole('button', { name: 'Sang luyện tập', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/lessons\/?$/);
  await expect(sheet).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(home);
  await practice.click();
  await expect(page.getByRole('heading', { name: 'Toán lớp 5', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(home);
  await explore.click();
  await expect(page).toHaveURL(/\/study\/camera\?mode=MATH_TUTOR/);
  await expect(page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(home);
  await check.click();
  await expect(page).toHaveURL(/\/study\/quiz\/?$/);
  await expect(page.getByRole('heading', { name: 'Câu đố của em', exact: true })).toBeVisible();
});

test('compact lessons hide the scrollbar and still scroll to the last chapter', async ({ page, app }) => {
  app.realStudent = true;
  await page.setViewportSize({ width: 520, height: 650 });
  await login(page, 'STUDENT');
  await page.getByTestId('learning-journey').getByRole('button', { name: 'Luyện tập. Làm thêm bài cùng dạng.', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/lessons/);

  const title = page.getByRole('heading', { name: 'Toán lớp 5', exact: true });
  const lastChapter = page.getByRole('button', { name: /^Chương 8:/ });
  await expect(title).toBeVisible();
  await expect(lastChapter).not.toBeInViewport();
  const scrollbarWidth = await title.evaluate(element => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.overflowY === 'auto' && parent.scrollHeight > parent.clientHeight) return style.scrollbarWidth;
    }
    return null;
  });
  expect(scrollbarWidth).toBe('none');

  await title.hover();
  await page.mouse.wheel(0, 1500);
  await expect(lastChapter).toBeInViewport();
  await lastChapter.click();
  await expect(lastChapter).toHaveAttribute('aria-expanded', 'true');
});

test('library quick start follows the filter and disappears when no exercises match', async ({ page, app }) => {
  app.realStudent = true;
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'STUDENT');
  await expect(page).toHaveURL(home);
  await page.goto(home + 'lessons');
  const search = page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true });
  const quickStart = page.getByRole('button', { name: 'Bắt đầu học ngay' });
  await search.fill('zzzzzzzz');
  await expect(page.getByText(/Chưa tìm thấy bài phù hợp/)).toBeVisible();
  await expect(quickStart).toHaveCount(0);
  const selected = gradeFive[1];
  await search.fill(selected.title);
  await quickStart.click();
  await expect(page.locator('#confirmed-problem-body')).toHaveText(selected.problemText);
});

test('learning streak shows gold star and sparkles only on completed days', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await page.setViewportSize({ width: 360, height: 640 });
  await page.clock.setFixedTime(new Date('2026-11-13T12:00:00Z'));
  await login(page, 'STUDENT');

  const streak = page.getByTestId('learning-streak');
  await streak.scrollIntoViewIfNeeded();
  const completedToday = streak.getByLabel('T6: đã học, hôm nay', { exact: true });
  const star = completedToday.locator('img');
  await expect.poll(() => star.evaluateAll(images => images.length === 1 && images[0].complete && images[0].naturalWidth > 0)).toBe(true);
  await expect(completedToday.getByTestId('completed-day-sparkles')).toBeVisible();
  await expect(streak.getByTestId('completed-day-sparkles')).toHaveCount(1);
  await expect(streak.getByLabel('T7: chưa có hoạt động hoàn thành', { exact: true }).locator('img')).toHaveCount(0);
  await expect(streak.getByLabel('T5: chưa có hoạt động hoàn thành', { exact: true }).locator('img')).toHaveCount(0);
  await noPageOverflow(page);
  await streak.screenshot({ path: testInfo.outputPath('learning-streak.png') });
});

for (const width of widths) {
  test(`home and grade-five library retain current styling and usable controls at ${width}px`, async ({ page, app, isMobile }, testInfo) => {
    // This sweep includes navigation, saved work, search, practice and camera.
    // Keep the per-control expectations unchanged across touch and pointer runs.
    test.setTimeout(90000);
    app.realStudent = true;
    app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
    await page.addInitScript(problemText => {
      const owner = '550e8400-e29b-41d4-a716-446655440000';
      const key = `mathvision_lessons_${Array.from(owner).map(character => character.codePointAt(0).toString(16)).join('_')}`;
      localStorage.setItem(key, JSON.stringify([{ id: 'saved-curriculum-browser', timestamp: Date.now() - 1000,
        problemText, workText: 'Bài làm đã lưu', reflection: '', reviewedSteps: 1 }]));
    }, gradeFive[0].problemText);
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'STUDENT');
    await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
    const homeRobot = page.locator('img[src*="robot-mascot"]');
    await expect.poll(() => homeRobot.evaluateAll(images => images.length > 0 && images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    await expect(page.locator('img[src*="mathvision-star"], img[src*="mathvision-icon-v2"]')).toHaveCount(0);
    await noPageOverflow(page);
    const quickCards = page.getByTestId('quick-actions-grid').getByRole('button');
    await expect(quickCards).toHaveCount(4);
    await expect(quickCards.nth(1)).toHaveAccessibleName('Câu đố');
    await expect(quickCards.nth(2)).toHaveAccessibleName('Trò chơi');
    await expect(quickCards.nth(3)).toHaveAccessibleName('Mở máy tính bỏ túi');
    if (width === 390 || width === 1440) {
      const artwork = page.getByTestId('quick-actions-grid').locator('img');
      await expect(artwork).toHaveCount(4);
      await expect.poll(() => artwork.evaluateAll(images => images.map(image =>
        image.complete && image.naturalWidth > 0 ? image.src.match(/quick-(saved|quiz|games|calculator)/)?.[1] : null
      ))).toEqual(['saved', 'quiz', 'games', 'calculator']);
    }
    const bounds = await quickCards.evaluateAll(cards => cards.map(card => {
      const rect = card.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width };
    }));
    expect(Math.max(...bounds.map(card => card.y)) - Math.min(...bounds.map(card => card.y))).toBeLessThanOrEqual(1);
    expect(Math.max(...bounds.map(card => card.width)) - Math.min(...bounds.map(card => card.width))).toBeLessThanOrEqual(1);
    await expect(page.getByRole('button', { name: 'Tiện ích tiếp theo', exact: true })).toHaveCount(0);
    if (width < 768) {
      await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Thông báo học tập', exact: true })).toBeVisible();
    } else {
      await expect(page.getByTestId('home-hero').getByRole('heading')).toContainText('khám phá Toán học nhé!');
      await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Hành trình học tập', exact: true })).toBeVisible();
    await expect(page.getByTestId('learning-journey').getByRole('button')).toHaveCount(4);
    await expect(page.getByRole('heading', { name: 'Bài học gợi ý cho em', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Luyện tập lớp \d$/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Chụp bài toán', exact: true }).scrollIntoViewIfNeeded();
    await testInfo.attach(`home-top-${width}`, { body: await page.screenshot({ path: testInfo.outputPath('home-recovered.png') }), contentType: 'image/png' });
    await page.getByText('Chuỗi học tập', { exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByText('Chuỗi học tập', { exact: true })).toBeVisible();
    for (const day of ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']) await expect(page.getByLabel(new RegExp(`^${day}:`))).toBeVisible();
    await testInfo.attach(`home-streak-${width}`, { body: await page.screenshot(), contentType: 'image/png' });

    await page.getByRole('button', { name: 'Mở máy tính bỏ túi', exact: true }).click();
    const expression = page.getByRole('textbox', { name: 'Phép tính', exact: true });
    await expect(expression).toHaveValue('');
    await page.getByRole('button', { name: 'Nhập 2', exact: true }).click();
    await page.getByRole('button', { name: 'Cộng', exact: true }).click();
    await page.getByRole('button', { name: 'Nhập 3', exact: true }).click();
    await expect(expression).toHaveValue('2+3');
    await page.getByRole('button', { name: 'Tính kết quả', exact: true }).click();
    await expect(page.getByTestId('calculator-popup').locator('[aria-live="polite"]').filter({ hasText: '5' }).first()).toBeVisible();
    await noPageOverflow(page);
    await testInfo.attach(`calculator-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByRole('button', { name: 'Đóng máy tính', exact: true }).click();

    await page.getByRole('button', { name: 'Bảo vệ thông tin riêng tư của em', exact: true }).click();
    const privacyDialog = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Đóng thông tin bảo mật', exact: true }) });
    await expect(privacyDialog.getByText('Bảo vệ thông tin cá nhân', { exact: true })).toBeVisible();
    await privacyDialog.getByRole('button', { name: 'Đóng thông tin bảo mật', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Chương trình Toán lớp 5', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Học bài / })).toHaveCount(width < 768 ? 1 : 3);
    if (width === 390 || width === 1440) {
      await quickCards.nth(1).click();
      await expect(page).toHaveURL(/\/study\/quiz\/?$/);
      await expect(page.getByRole('heading', { name: 'Câu đố của em', exact: true })).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/study\/?$/);
      const games = page.getByTestId('quick-actions-grid').getByRole('button', { name: 'Trò chơi', exact: true });
      if (isMobile) await games.tap();
      else if (width === 1440) await games.press('Enter');
      else await games.click();
      await expect(page).toHaveURL(/\/study\/games\/?$/);
      await expect(page.getByRole('heading', { name: /^Khu trò chơi(?: toán học)?$/ })).toBeVisible();
      await page.goBack();
      await expect(quickCards).toHaveCount(4);
    }
    await page.getByTestId('learning-journey').getByRole('button', { name: 'Luyện tập. Làm thêm bài cùng dạng.', exact: true }).click();
    await expect(page).toHaveURL(/\/study\/lessons/);
    await expect(page.getByRole('heading', { name: 'Toán lớp 5', exact: true })).toBeVisible();
    await expect(page.getByText('8 chương · 28 bài học', { exact: true })).toBeVisible();
    await expect(page.getByText('1 bài học có bài làm đã lưu', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(0);
    const savedSection = page.getByRole('button', { name: 'Chương 4: Chu vi và diện tích hình phẳng', exact: true });
    await expect(savedSection).toHaveAttribute('aria-expanded', 'false');
    await savedSection.click();
    await page.getByRole('button', { name: 'Mở bài: Diện tích hình tam giác', exact: true }).click();
    await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).click();
    await expect(page.getByText('Đã lưu bài làm', { exact: true })).toBeVisible();
    await savedSection.click();
    await expect(page.getByRole('button', { name: /^Chọn Lớp / })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Câu đố của em/ })).toHaveCount(0);
    await expect(page.getByText('Hôm nay em học gì?', { exact: true })).toHaveCount(0);
    await noPageOverflow(page);
    await testInfo.attach(`library-${width}`, { body: await page.screenshot(), contentType: 'image/png' });

    const search = page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true });
    await search.fill('cong so thap phan');
    await expect(page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(1);
    await page.getByRole('button', { name: 'Xóa tìm kiếm bài học', exact: true }).click();
    await search.fill('chuyen dong deu');
    await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(4);
    await search.fill('khong-co-bai-xyz');
    await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(0);
    await expect(page.getByText('Chưa tìm thấy bài phù hợp. Em thử tìm bằng từ khác nhé.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Xóa tìm kiếm bài học', exact: true }).click();
    await expect(search).toHaveValue('');
    await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(0);
    await page.getByRole('button', { name: 'Chương 2: Số thập phân', exact: true }).click();

    const problem = gradeFive.find(item => item.title === 'Cộng số thập phân');
    await page.getByRole('button', { name: `Mở bài: ${problem.title}`, exact: true }).click();
    await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).click();
    await page.getByRole('button', { name: `Bài 1 · ${problem.title}`, exact: true }).click();
    await page.getByRole('textbox', { name: 'Đáp án: Bài 1', exact: true }).fill('0');
    await page.getByRole('button', { name: 'Kiểm tra đáp án: Bài 1', exact: true }).click();
    await expect(page.getByText(problem.guidance, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Học từng bước: ${problem.title}`, exact: true }).click();
    await expect(page).toHaveURL(/\/study\/learning\/math-guide/);
    await expect(page.getByRole('checkbox', { name: 'Em đã kiểm tra đề bài và các số', exact: true })).toBeVisible();
    await page.goto(home);
    await page.getByRole('button', { name: 'Chụp bài toán', exact: true }).click();
    await expect(page).toHaveURL(/\/study\/camera\?mode=MATH_TUTOR/);
    await expect(page.getByRole('button', { name: 'Chọn ảnh từ thư viện', exact: true })).toBeVisible();
  });

  test(`welcome uses onboarding or shared login at ${width}px`, async ({ page, app }, testInfo) => {
    app.realStudent = true;
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${sites.portal.origin}/study/welcome`);
    if (width >= 768) {
      await expect(page).toHaveURL(`${sites.portal.origin}/login`);
      await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeVisible();
      return;
    }
    await expect(page.getByRole('heading', { name: 'Học Toán thông minh cùng AI', exact: true })).toBeVisible();
    await expect(page.getByTestId('welcome-card-2')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByTestId('welcome-card-3')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('button', { name: 'Trang giới thiệu trước', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Trang giới thiệu tiếp theo', exact: true })).toHaveCount(0);
    await expect(page.getByText(/^Trang [123] trên 3$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bỏ qua giới thiệu', exact: true })).toBeVisible();
    for (const index of [2, 3, 2, 1]) {
      await page.getByRole('tab', { name: `Trang giới thiệu ${index}`, exact: true }).click();
      await expect(page.getByRole('tab', { name: `Trang giới thiệu ${index}`, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId(`welcome-card-${index}`)).not.toHaveAttribute('aria-hidden', 'true');
    }
    await expect.poll(async () => {
      const [cardBounds, pagerBounds] = await Promise.all([
        page.getByTestId('welcome-card-1').boundingBox(),
        page.getByTestId('welcome-pager').boundingBox(),
      ]);
      if (!cardBounds || !pagerBounds) return Number.POSITIVE_INFINITY;
      return Math.max(Math.abs(cardBounds.x - pagerBounds.x), Math.abs(cardBounds.width - pagerBounds.width));
    }, { message: 'The selected welcome card settles within the pager before capture' }).toBeLessThanOrEqual(1);
    await noPageOverflow(page);
    await testInfo.attach(`welcome-${width}`, { body: await page.screenshot({ path: testInfo.outputPath('onboarding-recovered.png') }), contentType: 'image/png' });
    await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
    await expect(page).toHaveURL(`${sites.portal.origin}/login`);
    await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeVisible();
  });
}

test('library remains usable by keyboard in landscape with reduced motion and enlarged content', async ({ page, app }, testInfo) => {
  app.realStudent = true;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Bài học', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/lessons$/);
  await expect(page.getByRole('heading', { name: 'Toán lớp 5', exact: true })).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.zoom = '1.5'; });
  const search = page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true });
  await search.focus();
  await expect(search).toBeFocused();
  await page.keyboard.type('cong so thap phan');
  const lesson = page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true });
  await expect(lesson).toBeVisible();
  await lesson.focus();
  await page.keyboard.press('Enter');
  await expect(lesson).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).press('Enter');
  await page.getByRole('button', { name: 'Bài 1 · Cộng số thập phân', exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: 'Học từng bước: Cộng số thập phân', exact: true })).toBeVisible();
  await noPageOverflow(page);
  await testInfo.attach('library-landscape-keyboard-150-percent', { body: await page.screenshot(), contentType: 'image/png' });
});
