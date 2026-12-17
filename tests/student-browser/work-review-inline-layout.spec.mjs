import { test, expect, sites, login } from '../browser/fixtures.mjs';

test('correction labels stay inside their feedback cards and editing survives compact resizing', async ({ page, app }) => {
  test.setTimeout(90000);
  app.realStudent = true;
  const problemText = 'Có 30 kg táo, bán 15 kg. Sau đó bán một nửa số táo còn lại. Hỏi lần sau bán bao nhiêu kg táo?';
  const workText = 'Bài giải:\n30 - 15 = 14 (kg)\n14 × 1/2 = 7 (kg)';
  app.responses.set('POST /student/tutor/work-review', ({ body, json }) => json({
    sourceId: body.sourceId, status: 'NEEDS_REVISION', complete: true, arithmeticVerified: false,
    summary: 'Em sửa hai phép tính được đánh dấu.', praise: '', nextAction: 'Em tính lại từng dòng nhé.', alternative: '',
    rows: workText.split('\n').map((sourceText, lineIndex) => ({
      sourceText, lineIndex, rowKind: lineIndex ? 'CALCULATION' : 'HEADING',
      status: lineIndex ? 'FIX' : 'OK', errorKind: !lineIndex ? 'NONE' : lineIndex === 1 ? 'CALCULATION' : 'DEPENDENT',
      feedback: lineIndex ? 'Em tính lại sau khi sửa bước trước nhé.' : 'Đã đọc dòng này.', hints: [],
    })),
  }));
  await login(page, 'STUDENT');
  await expect(page.getByText('Tiện ích nhanh', { exact: true })).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/learning/math-guide?${new URLSearchParams({ problemText, workText })}`);
  await page.getByRole('button', { name: 'Bài đã làm', exact: true }).click();
  await page.getByRole('button', { name: 'Em nhập các dòng vừa sửa', exact: true }).click();
  const scalar = page.getByRole('textbox', { name: 'Dòng 2 em vừa sửa', exact: true });
  await scalar.fill('30 - 15 = 15 (kg)');
  await page.getByTestId('work-evidence-line-2').click();

  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(scalar).toHaveValue('30 - 15 = 15 (kg)');
    await expect(page.getByTestId(/^work-rewrite-row-/)).toHaveCount(2);
    const card = page.getByTestId('work-evidence-card-2');
    const frame = await card.boundingBox();
    for (const text of ['Dòng 3 · Cần tính lại sau khi sửa bước trước', 'Đang xem dòng này']) {
      const label = card.getByText(text, { exact: true });
      await expect(label).toBeVisible();
      const bounds = await label.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(frame.x);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(frame.x + frame.width);
    }
    for (const line of [1, 2]) {
      expect(await page.getByTestId(`work-rewrite-row-${line}`).evaluate(node =>
        node.previousElementSibling?.getAttribute('data-testid'))).toBe(`work-evidence-card-${line}`);
    }
  }
});
