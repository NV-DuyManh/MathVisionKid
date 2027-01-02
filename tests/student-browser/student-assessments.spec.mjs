import { readFile } from 'node:fs/promises';
import { test, expect, login, sites } from '../browser/fixtures.mjs';

const sampleImage = await readFile(new URL('../../apps/teacher-web/public/ui/mathvision-star.png', import.meta.url));

test('student opens timed homework, sees server countdown & locked AI tutor notice, uploads photo, submits receipt, and views published result with error box & recheck', async ({ page, app }) => {
  app.realStudent = true;
  const periodId = '00000000-0000-0000-0000-000000000501';
  const attemptId = '00000000-0000-0000-0000-000000000601';
  const submissionId = '00000000-0000-0000-0000-000000000701';
  const pageId = '00000000-0000-0000-0000-000000000801';
  const questionId = '00000000-0000-0000-0000-000000000901';

  const nowIso = new Date().toISOString();
  const workEndsIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const submitEndsIso = new Date(Date.now() + 20 * 60 * 1000).toISOString();

  let uploadedPages = [];
  let submitted = false;
  const submitRequestIds = [];
  let rechecks = [];
  let firstRecheckRequestId;

  app.responses.set('GET /student/assessments/timed', ({ json }) => json([
    {
      examPeriodId: periodId,
      title: 'Bài tập có giờ Tuần 12',
      className: 'Lớp 5A',
      lockTutorDuringWork: true,
      workOpensAt: '2026-12-25T07:00:00Z',
      workClosesAt: '2026-12-25T23:00:00Z',
      durationMinutes: 15,
      uploadGraceMinutes: 5,
      serverNow: nowIso,
      canStart: !submitted,
      attemptStatus: submitted ? 'SUBMITTED' : 'NOT_STARTED',
      receiptCode: submitted ? 'MVK-00000601' : null,
    },
  ]));

  app.responses.set(`POST /student/assessments/timed/${periodId}/start`, ({ json }) => json({
    attemptId,
    examPeriodId: periodId,
    title: 'Bài tập có giờ Tuần 12',
    variantCode: 'DEFAULT',
    specVersionNumber: 1,
    startedAt: nowIso,
    workEndsAt: workEndsIso,
    submitEndsAt: submitEndsIso,
    serverNow: nowIso,
    tutorLocked: true,
    status: submitted ? 'SUBMITTED' : 'IN_PROGRESS',
    submittedAt: submitted ? nowIso : null,
    receiptCode: submitted ? 'MVK-00000601' : null,
    promptPages: [],
    questions: [
      {
        questionId,
        questionCode: 'Câu 1',
        displayOrder: 1,
        promptText: 'Một cửa hàng bán 10 kg gạo trong 2 ngày. Hỏi 7 ngày bán bao nhiêu kg?',
        maxScore: 5,
      },
    ],
    uploadedPages,
  }));

  app.responses.set(`POST /student/assessments/attempts/${attemptId}/pages`, ({ json }) => {
    uploadedPages = [{
      pageId,
      examSubmissionId: submissionId,
      pageOrder: 1,
      widthPx: 800,
      heightPx: 600,
    }];
    return json({
      attemptId,
      examPeriodId: periodId,
      title: 'Bài tập có giờ Tuần 12',
      variantCode: 'DEFAULT',
      specVersionNumber: 1,
      startedAt: nowIso,
      workEndsAt: workEndsIso,
      submitEndsAt: submitEndsIso,
      serverNow: nowIso,
      tutorLocked: true,
      status: 'IN_PROGRESS',
      promptPages: [],
      questions: [
        {
          questionId,
          questionCode: 'Câu 1',
          displayOrder: 1,
          promptText: 'Một cửa hàng bán 10 kg gạo trong 2 ngày. Hỏi 7 ngày bán bao nhiêu kg?',
          maxScore: 5,
        },
      ],
      uploadedPages,
    });
  });

  app.responses.set(`POST /student/assessments/attempts/${attemptId}/submit`, ({ body, json }) => {
    submitRequestIds.push(body.submitRequestId);
    if (submitRequestIds.length === 1) {
      return json({ error: { code: 'STORAGE_ERROR', message: 'Chưa ghi nhận được bài. Em hãy nộp lại.' } }, 503);
    }
    submitted = true;
    return json({
      attemptId,
      examSubmissionId: submissionId,
      status: 'SUBMITTED',
      submittedAt: nowIso,
      receiptCode: 'MVK-00000601',
    });
  });

  app.responses.set('GET /student/assessments/results', ({ json }) => json([
    {
      examSubmissionId: submissionId,
      examPeriodId: periodId,
      title: 'Bài kiểm tra Tuần 11',
      sourceChannel: 'TEACHER_PAPER_UPLOAD',
      variantCode: 'DEFAULT',
      publishedVersionNumber: 1,
      totalScore: 8.5,
      maxScore: 10,
      publishedAt: nowIso,
      openRecheckCount: rechecks.length,
    },
  ]));

  app.responses.set(`GET /student/assessments/results/${submissionId}`, ({ json }) => json({
    examSubmissionId: submissionId,
    examPeriodId: periodId,
    title: 'Bài kiểm tra Tuần 11',
    sourceChannel: 'TEACHER_PAPER_UPLOAD',
    publishedGradeVersionId: 'gv-1',
    versionNumber: 1,
    totalScore: 8.5,
    maxScore: 10,
    generalComment: 'Em trình bày sạch sẽ.',
    publishedAt: nowIso,
    questionSnapshotJson: JSON.stringify([
      { questionId, questionCode: 'Câu 1', maxScore: 5, score: 3.5, comment: 'Thiếu đơn vị ở bước cuối' },
    ]),
    pages: [{ pageId, pageOrder: 1, pageVersion: 1, widthPx: 800, heightPx: 600 }],
    annotations: [
      { annotationId: 'ann-1', questionId, pageId, pageVersion: 1, x: 0.2, y: 0.25, w: 0.35, h: 0.2, commentText: 'Quên ghi (kg) ở đáp số' },
    ],
    rechecks,
  }));

  app.responses.set(`GET /student/assessments/results/${submissionId}/pages/${pageId}/image`, ({ route }) => route.fulfill({
    body: sampleImage,
    contentType: 'image/png',
    headers: { 'access-control-allow-origin': '*' },
  }));

  app.responses.set(`POST /student/assessments/results/${submissionId}/rechecks`, ({ body, json }) => {
    expect(body.reason).toBe('Em có ghi kg ở trang sau ạ');
    const created = {
      recheckId: 'rec-1',
      questionId: body.questionId ?? null,
      reason: body.reason,
      status: 'SUBMITTED',
      teacherResponse: null,
      beforeScore: 8.5,
      afterScore: null,
      createdAt: nowIso,
      resolvedAt: null,
    };
    if (!firstRecheckRequestId) {
      firstRecheckRequestId = body.requestId;
      expect(firstRecheckRequestId).toMatch(/^[0-9a-f-]{36}$/);
      rechecks = [created];
      return json({ error: { code: 'NETWORK_RETRY', message: 'Chưa nhận được xác nhận phúc khảo.' } }, 503);
    }
    expect(body.requestId).toBe(firstRecheckRequestId);
    return json(rechecks[0], 201);
  });

  await login(page, 'STUDENT');
  await expect(page.getByTestId('student-assessments-entry')).toBeVisible();
  await page.getByTestId('student-assessments-entry').click();

  await expect(page.getByText('Bài tập có giờ Tuần 12')).toBeVisible();
  await page.getByRole('button', { name: /Bắt đầu làm Bài tập có giờ Tuần 12/i }).click();

  await expect(page.getByTestId('timed-countdown')).toBeVisible();
  await expect(page.getByText(/Hỏi AI tạm khóa trong giờ làm bài/i)).toBeVisible();

  await page.getByLabel('Chọn tệp ảnh bài làm').setInputFiles({ name: 'work.png', mimeType: 'image/png', buffer: sampleImage });
  await expect(page.getByText('Trang 1')).toBeVisible();

  await page.clock.setFixedTime(new Date(Date.now() + 16 * 60 * 1000));
  await expect(page.getByText('Hết giờ làm · Còn hạn chụp nộp ảnh')).toBeVisible();
  await expect(page.getByText(/Hỏi AI tạm khóa trong giờ làm bài/i)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Nộp bài', exact: true })).toBeEnabled();

  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await expect(page.getByText('Chưa ghi nhận được bài. Em hãy nộp lại.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Trang 1')).toBeVisible();
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await expect(page.getByTestId('submission-receipt')).toBeVisible();
  expect(submitRequestIds).toHaveLength(2);
  expect(submitRequestIds[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(submitRequestIds[1]).toBe(submitRequestIds[0]);
  await expect(page.getByText('Mã biên nhận: MVK-00000601')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Mã biên nhận: MVK-00000601')).toBeVisible();

  await page.getByTestId('submission-receipt').getByRole('button', { name: 'Quay lại danh sách bài' }).click();
  await page.getByRole('tab', { name: /Bài đã chấm/i }).click();
  await page.getByRole('button', { name: /Xem chi tiết điểm bài Bài kiểm tra Tuần 11/i }).click();

  await expect(page.getByText('8.5 / 10 điểm')).toBeVisible();
  await expect(page.getByText('Quên ghi (kg) ở đáp số')).toBeVisible();

  await page.getByLabel('Lý do muốn giáo viên xem lại').fill('Em có ghi kg ở trang sau ạ');
  await page.getByRole('button', { name: 'Gửi yêu cầu xem lại' }).click();
  await expect(page.getByText('Chưa nhận được xác nhận phúc khảo.')).toBeVisible();
  await page.getByRole('button', { name: 'Gửi yêu cầu xem lại' }).click();
  await expect(page.getByText('Đã gửi yêu cầu xem lại điểm tới giáo viên.')).toBeVisible();
  expect(rechecks).toHaveLength(1);
});
