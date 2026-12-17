import { test, expect, sites, login } from '../browser/fixtures.mjs';

const fixtures = [
  { grade: 1, chapters: 6, lessons: 15, lesson: 'Phép cộng và bảng cộng', query: 'phep cong va bang cong', foreign: 'grade-5-decimals-add' },
  { grade: 2, chapters: 6, lessons: 16, lesson: 'Cộng có nhớ', query: 'cong co nho', foreign: 'grade-5-decimals-add' },
  { grade: 3, chapters: 16, lessons: 39, lesson: 'Diện tích hình chữ nhật', query: 'dien tich hinh chu nhat', foreign: 'grade-5-decimals-add' },
  { grade: 4, chapters: 7, lessons: 22, lesson: 'Nhân và chia hai phân số', query: 'nhan va chia hai phan so', foreign: 'grade-3-area-rectangle' },
  { grade: 5, chapters: 8, lessons: 28, lesson: 'Cộng số thập phân', query: 'cong so thap phan', foreign: 'grade-3-area-rectangle' },
];

async function enterLessons(page, app, grade) {
  app.realStudent = true;
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  // /me still returns grade 5. The personal profile must win for every other grade.
  await expect.poll(() => Boolean(app.studentProfile)).toBe(true);
  app.studentProfile.gradeLevel = grade;
  await page.goto(`${sites.portal.origin}/study/lessons`);
}

for (const { grade, chapters, lessons, lesson, query, foreign } of fixtures) {
  test(`grade ${grade} shows its own illustrated curriculum from Của em`, async ({ page, app }) => {
    await enterLessons(page, app, grade);
    await expect(page.getByRole('heading', { name: `Toán lớp ${grade}`, exact: true })).toBeVisible();
    const chapterButtons = page.getByRole('button', { name: /^Chương \d+: / });
    const lessonButtons = page.getByRole('button', { name: /^Mở bài: / });
    await expect(chapterButtons).toHaveCount(chapters);
    await expect(page.getByRole('button', { name: /^Chọn Lớp / })).toHaveCount(0);
    const imageSources = async cards => {
      await expect.poll(() => cards.evaluateAll(items => items.length > 0 && items.every(card => {
        const image = card.querySelector('img');
        return image?.complete && image.naturalWidth > 0;
      }))).toBe(true);
      return cards.locator('img').evaluateAll(items => items.map(img => img.currentSrc));
    };
    const sources = await imageSources(chapterButtons);
    for (const chapter of await chapterButtons.all()) {
      await chapter.click();
      await expect(page.getByRole('button', { name: /^Chương \d+: /, expanded: true })).toHaveCount(1);
      await expect(lessonButtons.first()).toBeVisible();
      sources.push(...await imageSources(lessonButtons));
    }
    expect(sources).toHaveLength(chapters + lessons);
    expect(new Set(sources).size).toBe(chapters + lessons);

    await page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true }).fill(query);
    const card = page.getByRole('button', { name: `Mở bài: ${lesson}`, exact: true });
    await expect(card).toBeVisible();
    await expect.poll(() => card.locator('img').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    await card.click();
    const lessonNumber = (await card.innerText()).match(/^(\d+)\./)?.[1];
    expect(lessonNumber).toBeTruthy();
    const examples = page.getByRole('button', { name: `${lessonNumber}.1 Ví dụ`, exact: true });
    const practice = page.getByRole('button', { name: `${lessonNumber}.2 Luyện tập (5 bài)`, exact: true });
    const exampleItems = page.getByRole('button', { name: /^Ví dụ (dễ|nâng cao)$/ });
    const practiceItems = page.getByRole('button', { name: /^Bài [1-5](?: · |$)/ });
    await expect(examples).toHaveAttribute('aria-expanded', 'false');
    await expect(practice).toHaveAttribute('aria-expanded', 'false');
    await expect(exampleItems.or(practiceItems)).toHaveCount(0);
    await practice.click();
    await expect(practiceItems).toHaveCount(5);
    await expect(exampleItems).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: /^Đáp án: Bài [1-5]$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Xem cách làm: Bài/ })).toHaveCount(0);
    await examples.press('Enter');
    await expect(examples).toHaveAttribute('aria-expanded', 'true');
    await expect(practice).toHaveAttribute('aria-expanded', 'false');
    await expect(exampleItems).toHaveCount(2);
    const sectionHeight = (await examples.boundingBox()).height;
    for (const row of await exampleItems.all()) {
      expect((await row.boundingBox()).height).toBeLessThan(sectionHeight);
    }
    await expect(practiceItems).toHaveCount(0);
    await page.getByRole('button', { name: 'Ví dụ dễ', exact: true }).press('Enter');
    await expect(page.getByRole('button', { name: 'Ví dụ dễ', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: 'Học từng bước: Ví dụ dễ', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ví dụ nâng cao', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Ví dụ nâng cao', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: 'Học từng bước: Ví dụ nâng cao', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Học từng bước: Ví dụ nâng cao', exact: true }).click();
    await expect(page.getByTestId('prepared-example-step')).toBeVisible();
    await expect(page.locator('#confirmed-problem-body')).toHaveCount(0);

    await page.goto(`${sites.portal.origin}/study/lessons?lesson=${foreign}&grade=5`);
    await expect(page.getByText(`Bài em mở không có trong chương trình lớp ${grade}.`, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mở bài: / })).toHaveCount(0);
  });
}

test('missing profile grade offers recovery without showing a default grade', async ({ page, app }) => {
  await enterLessons(page, app, null);
  await expect(page.getByText('Chưa tải được lớp của em', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Chương / })).toHaveCount(0);
  app.studentProfile.gradeLevel = 3;
  await page.getByRole('button', { name: 'Tải lại hồ sơ', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Toán lớp 3', exact: true })).toBeVisible();
});

test('a guided example opens by ID when the lesson has two examples at the same level', async ({ page, app }) => {
  const lessonId = 'grade-5-review-natural';
  const chapterId = 'grade-5-review';
  const lesson = {
    lessonId, chapterId, title: 'Ôn phép tính với số tự nhiên', gradeLevel: 5, publishedVersion: 2,
    explanation: 'Đặt thừa số chung ra ngoài ngoặc.', sortOrder: 1,
    examples: [
      { id: 'new-easy', level: 'easy', prompt: 'Tính tổng của hai số 6 và 9.', answer: '15' },
      { id: 'prepared-easy', level: 'easy', prompt: 'Tính nhẩm 48 × 13 + 48 × 7.', answer: '48 × (13 + 7) = 960.' },
    ],
    practice: [],
  };
  app.responses.set('GET /student/lessons', ({ json }) => json({ gradeLevel: 5, chapters: [
    { chapterId, gradeLevel: 5, title: 'Ôn số tự nhiên và phân số', icon: 'review', sortOrder: 1, lessons: [lesson] },
  ] }));
  app.responses.set(`GET /student/lessons/${lessonId}`, ({ json }) => json(lesson));
  await enterLessons(page, app, 5);
  await page.goto(`${sites.portal.origin}/study/lessons?lesson=${lessonId}`);
  await page.getByRole('button', { name: '1.1 Ví dụ', exact: true }).click();
  await page.getByRole('button', { name: 'Ví dụ 2', exact: true }).click();
  await page.getByRole('button', { name: 'Học từng bước: Ví dụ 2', exact: true }).click();
  await expect(page).toHaveURL(/publishedExampleId=prepared-easy/);
  await expect(page.getByTestId('prepared-example-step')).toBeVisible();
});

test('prepared examples open directly and teach with the authored choices', async ({ page, app }) => {
  const tutorRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/v1/student/tutor/')) tutorRequests.push(request);
  });
  await enterLessons(page, app, 5);
  await page.goto(`${sites.portal.origin}/study/lessons?lesson=grade-5-review-natural`);
  for (const [level, label, choice] of [['easy', 'Ví dụ dễ', '48'], ['advanced', 'Ví dụ nâng cao', '75 × (28 + 12)']]) {
    const examples = page.getByRole('button', { name: /^\d+\.1 Ví dụ$/ });
    if ((await examples.getAttribute('aria-expanded')) === 'false') await examples.click();
    const toggle = page.getByRole('button', { name: label, exact: true });
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.press('Enter');
    const panelId = await toggle.getAttribute('aria-controls');
    expect(panelId).toBeTruthy();
    const panel = page.locator(`[id="${panelId}"]`);
    await expect(panel.getByRole('button', { name: /Chụp bài làm/ })).toHaveCount(0);
    const hintButton = panel.getByRole('button', { name: 'Xem gợi ý cách giải' });
    await hintButton.click();
    const hintId = await panel.getByRole('button', { name: 'Ẩn gợi ý cách giải' }).getAttribute('aria-controls');
    expect(hintId).toBeTruthy();
    await expect(panel.locator(`[id="${hintId}"]`)).toBeVisible();
    await panel.getByRole('button', { name: `Học từng bước: ${label}` }).click();
    await expect(page).toHaveURL(new RegExp(`exampleLevel=${level}`));
    await expect(page.getByTestId('prepared-example-step')).toBeVisible();
    await expect(page.locator('#confirmed-problem-body')).toHaveCount(0);
    if (level === 'easy') {
      await page.getByRole('button', { name: '13', exact: true }).click();
      await expect(page.getByText('Chưa đúng. Em thử lại hoặc xem gợi ý nhé.')).toBeVisible();
    }
    await page.getByRole('button', { name: choice, exact: true }).click();
    await page.getByRole('button', { name: 'Bước tiếp theo', exact: true }).click();
    await expect(page.getByTestId('prepared-example-step')).toContainText(level === 'easy'
      ? 'Tính nhẩm 48 × (13 + 7).' : 'Tính nhanh 75 × (28 + 12) − 480 : 6.');
    await page.getByRole('button', { name: level === 'easy' ? '960' : '2.920', exact: true }).click();
    await page.getByRole('button', { name: 'Xem bài giải', exact: true }).click();
    await expect(page.getByTestId('prepared-example-solution')).toBeVisible();
    await page.getByRole('button', { name: 'Về bài học', exact: true }).click();
  }
  expect(tutorRequests).toHaveLength(0);
  await page.goto(`${sites.portal.origin}/study/saved?tab=work`);
  const examples = page.getByTestId('notebook-tile');
  await expect(examples).toHaveCount(2);
  const easy = examples.getByRole('button', { name: 'Xem lại: Tính nhẩm 48 × 13 + 48 × 7.', exact: true });
  await easy.click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByText('Các bước đã học', { exact: true })).toBeVisible();
  await expect(detail.getByText(/960/)).toBeVisible();
  await detail.getByRole('button', { name: 'Mở bài học', exact: true }).click();
  await expect(page).toHaveURL(/exampleLevel=easy/);
  await expect(page.getByTestId('prepared-example-step')).toBeVisible();
  expect(tutorRequests).toHaveLength(0);
});

test('practice checks an answer and offers a hint only after a wrong attempt', async ({ page, app }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enterLessons(page, app, 5);
  await page.goto(`${sites.portal.origin}/study/lessons?lesson=grade-5-review-natural`);
  const first = page.getByRole('textbox', { name: 'Đáp án: Bài 1', exact: true });
  const second = page.getByRole('textbox', { name: 'Đáp án: Bài 2', exact: true });
  const check = page.getByRole('button', { name: 'Kiểm tra đáp án: Bài 1', exact: true });
  const search = page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true });
  await search.click();
  await expect(search).toHaveCSS('outline-style', 'none');
  await expect(first.or(second)).toHaveCount(0);
  const practice = page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ });
  await practice.click();
  await page.getByRole('button', { name: 'Bài 1', exact: true }).click();
  await first.click();
  await expect(first).toHaveCSS('outline-style', 'none');
  await expect(check).toBeDisabled();
  await expect(check).toHaveAttribute('data-sakuga-action', 'primary');
  await expect(page.getByText('Gợi ý cách giải', { exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Boolean(customElements.get('sakuga-progress')))).toBe(true);
  await first.fill('350');
  await check.press('Enter');
  await expect(page.locator('canvas.sakuga-fx')).toHaveAttribute('aria-hidden', 'true');
  await expect(first).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText(/Hai tích có chung thừa số 35/)).toBeVisible();
  await expect(page.getByTestId('correct-answer-feedback')).toHaveCount(0);
  await expect(page.getByTestId('correct-answer-celebration')).toHaveCount(0);
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const celebration = document.querySelector('[data-testid="correct-answer-celebration"]');
      if (celebration) {
        document.documentElement.dataset.observedCelebration = celebration.getAttribute('data-tone') ?? '';
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await first.fill('700');
  await check.click();
  await expect(page.getByTestId('correct-answer-feedback')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-observed-celebration', 'mint');
  await expect(page.getByText('Gợi ý cách giải', { exact: true })).toHaveCount(0);
  const firstDone = page.getByRole('button', { name: 'Bài 1, đã làm đúng', exact: true });
  await expect(firstDone).toBeVisible();
  await page.getByRole('button', { name: 'Bài 2', exact: true }).click();
  await expect(firstDone).toHaveAttribute('aria-expanded', 'false');
  await second.fill('21.102');
  await second.press('Enter');
  await expect(page.getByRole('button', { name: 'Bài 2, đã làm đúng', exact: true })).toBeVisible();
  await page.reload();
  await practice.click();
  await expect(firstDone).toBeVisible();
  await firstDone.click();
  await expect(page.getByText('Em đã làm đúng bài này.')).toBeVisible();
  await expect(page.getByTestId('correct-answer-celebration')).toHaveCount(0);
});

test('the personal profile and lesson search agree on grade five', async ({ page, app }) => {
  app.responses.set('POST /student/tutor/lesson/prepare', ({ json }) => json({ phase: 'ready' }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await enterLessons(page, app, 5);
  const navigation = page.getByRole('navigation', { name: 'Điều hướng học sinh' });
  await navigation.getByRole('link', { name: 'Của em', exact: true }).click();
  await expect(page.getByText('Khối 5', { exact: true })).toBeVisible();
  await navigation.getByRole('link', { name: 'Bài học', exact: true }).click();
  const search = page.getByRole('textbox', { name: 'Tìm bài học trong lớp', exact: true });
  await search.fill('dien tich hinh chu nhat');
  await expect(page.getByRole('button', { name: 'Mở bài: Diện tích hình chữ nhật', exact: true })).toHaveCount(0);
  await search.fill('cong so thap phan');
  await page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true }).click();
  await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).click();
  await page.getByRole('button', { name: 'Bài 1 · Cộng số thập phân', exact: true }).click();
  await page.getByRole('button', { name: 'Học từng bước: Cộng số thập phân', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/learning\/math-guide\?/);
  await expect(page.locator('#confirmed-problem-body')).toBeVisible();

  const globalSearch = page.getByRole('searchbox', { name: 'Tìm bài học, chủ đề' });
  await globalSearch.fill('dien tich hinh chu nhat');
  await expect(page.getByRole('link', { name: 'Diện tích hình chữ nhật', exact: true })).toHaveCount(0);
  await globalSearch.fill('cong so thap phan');
  await page.getByRole('link', { name: 'Cộng số thập phân', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/lessons\?lesson=grade-5-decimals-add/);
  await expect(page.getByRole('button', { name: 'Mở bài: Cộng số thập phân', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: /^\d+\.2 Luyện tập \(5 bài\)$/ }).click();
  await page.getByRole('button', { name: 'Bài 1 · Cộng số thập phân', exact: true }).click();
  await page.getByRole('button', { name: 'Chụp bài làm: Cộng số thập phân', exact: true }).click();
  await expect(page).toHaveURL(/\/study\/camera\?mode=MATH_TUTOR/);
  expect(new URL(page.url()).searchParams.get('problemText')).toBeTruthy();
});
