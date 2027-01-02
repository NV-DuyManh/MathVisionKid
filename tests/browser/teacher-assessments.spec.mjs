import { readFile } from 'node:fs/promises';
import { test, expect, login, sites } from './fixtures.mjs';

const pageImage = await readFile(new URL('../../apps/teacher-web/public/ui/mathvision-star.png', import.meta.url));

test('teacher creates/reviews assessment submission, grades decimal criteria, draws error box, finalizes then publishes', async ({ page, app }) => {
  const periodId = '00000000-0000-0000-0000-000000000101';
  const subId = '00000000-0000-0000-0000-000000000201';
  const pageId = '00000000-0000-0000-0000-000000000301';
  const q1Id = '00000000-0000-0000-0000-000000000401';
  const q2Id = '00000000-0000-0000-0000-000000000402';

  let currentStatus = 'NEEDS_REVIEW';
  let currentScore1 = 2.0;

  app.responses.set('GET /teacher/assessments', ({ json }) => json([
    {
      examPeriodId: periodId,
      classId: 'class-5a',
      className: 'Lớp 5A',
      title: 'Kiểm tra giữa kỳ Toán 5',
      sourceMode: 'PAPER_EXAM',
      status: 'ACTIVE',
      publishedSpecVersion: 1,
      lockTutorDuringWork: false,
      counts: { missing: 0, analyzing: 0, needsReview: currentStatus === 'NEEDS_REVIEW' ? 1 : 0, finalized: currentStatus === 'FINALIZED' ? 1 : 0, published: currentStatus === 'PUBLISHED' ? 1 : 0 },
      createdAt: '2026-12-25T08:00:00Z',
    },
  ]));

  let replyOperationId;
  const buildSubmission = () => ({
    examSubmissionId: subId,
    examPeriodId: periodId,
    examTitle: 'Kiểm tra giữa kỳ Toán 5',
    studentId: 'student-1',
    studentName: 'Nguyễn Minh An',
    sourceChannel: 'TEACHER_PAPER_UPLOAD',
    variantCode: 'DEFAULT',
    specVersionNumber: 1,
    status: currentStatus,
    lockVersion: 1,
    currentPublishedVersionId: currentStatus === 'PUBLISHED' ? 'ver-1' : null,
    pages: [
      {
        pageId,
        pageOrder: 1,
        pageVersion: 1,
        widthPx: 800,
        heightPx: 600,
        rotationDeg: 0,
        exceptionFlag: null,
      },
    ],
    questions: [
      {
        questionId: q1Id,
        questionCode: 'Câu 1',
        displayOrder: 1,
        promptText: 'Tính 47 + 28',
        referenceAnswer: '75',
        maxScore: 4,
        aiStatus: 'MATCHED',
        ocrTranscript: '47 + 28 = 75',
        aiProposedScore: currentScore1,
        teacherScore: currentScore1,
        aiReason: 'Đúng phép cộng nhưng thiếu đặt tính thẳng cột',
        teacherComment: '',
      },
      {
        questionId: q2Id,
        questionCode: 'Câu 2',
        displayOrder: 2,
        promptText: 'Tính 63 - 19',
        referenceAnswer: '44',
        maxScore: 6,
        aiStatus: 'MATCHED',
        ocrTranscript: '63 - 19 = 44',
        aiProposedScore: 5.5,
        teacherScore: 5.5,
        aiReason: 'Trừ có nhớ chính xác',
        teacherComment: '',
      },
    ],
    annotations: [
      {
        annotationId: 'ann-1',
        questionId: q1Id,
        pageId,
        pageVersion: 1,
        x: 0.15,
        y: 0.2,
        w: 0.3,
        h: 0.18,
        commentText: 'Đặt tính hàng đơn vị chưa thẳng',
      },
    ],
    recheckRequests: currentStatus === 'PUBLISHED' ? [{
      recheckId: 'recheck-1', questionId: q1Id, reason: 'Cô xem lại giúp em.', status: replyOperationId ? 'RESOLVED' : 'SUBMITTED',
      teacherResponse: replyOperationId ? 'Cô đã xem lại.' : null,
    }] : [],
    gradeHistory: currentStatus === 'NEEDS_REVIEW' ? [] : [
      {
        gradeVersionId: 'ver-1',
        versionNumber: 1,
        totalScore: 9.0,
        maxScore: 10.0,
        isPublished: currentStatus === 'PUBLISHED',
        editClassification: 'INITIAL_FINALIZE',
        createdAt: '2026-12-25T09:00:00Z',
      },
    ],
  });

  app.responses.set(`GET /teacher/assessments/submissions/${subId}`, ({ json }) => json(buildSubmission()));

  app.responses.set(`GET /teacher/assessments/pages/${pageId}/image`, ({ route }) => route.fulfill({
    body: pageImage,
    contentType: 'image/png',
    headers: { 'access-control-allow-origin': '*' },
  }));

  app.responses.set(`PUT /teacher/assessments/submissions/${subId}/grading`, ({ body, json }) => {
    expect(body.questionGrades).toHaveLength(2);
    expect(body.questionGrades[0].teacherScore).toBe(3.5);
    currentScore1 = 3.5;
    if (body.finalizeSubmission) currentStatus = 'FINALIZED';
    return json(buildSubmission());
  });

  app.responses.set(`POST /teacher/assessments/${periodId}/publish`, ({ body, json }) => {
    expect(body.examSubmissionIds).toEqual([subId]);
    currentStatus = 'PUBLISHED';
    return json({ examPeriodId: periodId });
  });

  app.responses.set('POST /teacher/assessments/rechecks/recheck-1/reply', ({ body, json }) => {
    expect(body.teacherResponse).toBe('Cô đã xem lại.');
    if (!replyOperationId) {
      expect(body.operationId).toMatch(/^[0-9a-f-]{36}$/);
      replyOperationId = body.operationId;
      return json({ error: { code: 'NETWORK_RETRY', message: 'Chưa nhận được xác nhận.' } }, 503);
    }
    expect(body.operationId).toBe(replyOperationId);
    return json(buildSubmission());
  });

  await login(page, 'TEACHER');
  await page.goto(`${sites.teacher.origin}/assessments`);
  await expect(page.getByText('Kiểm tra giữa kỳ Toán 5')).toBeVisible();

  await page.goto(`${sites.teacher.origin}/assessments/${periodId}/submissions/${subId}`);
  await expect(page.getByRole('img', { name: 'Ảnh bài làm' })).toBeVisible();

  // Trả bài button is disabled until Chốt điểm completes
  const publishBtn = page.getByRole('button', { name: 'Trả bài', exact: true });
  await expect(publishBtn).toBeDisabled();

  // Update first decimal score and finalize
  const scoreInputs = page.getByLabel('Điểm cô chốt');
  await scoreInputs.first().fill('3.5');
  await page.getByRole('button', { name: 'Chốt điểm', exact: true }).click();
  await expect(page.getByText('Đã chốt điểm bài làm.')).toBeVisible();

  // Now Trả bài is enabled
  await expect(publishBtn).toBeEnabled();
  await publishBtn.click();
  await expect(page.getByText('Đã trả kết quả riêng cho học sinh.')).toBeVisible();
  await page.getByLabel('Phản hồi của cô').fill('Cô đã xem lại.');
  const reply = page.getByRole('button', { name: 'Giữ nguyên điểm & trả lời' });
  await reply.click();
  await expect(page.getByText('Chưa nhận được xác nhận.')).toBeVisible();
  await reply.click();
  await expect(page.getByText('Đã trả lời yêu cầu xem lại điểm và cập nhật lịch sử.')).toBeVisible();
  await expect(page.getByText(/Cô đã xem lại\./)).toBeVisible();
});

test('portal teacher login route renders teacher split screen and authenticates into dashboard', async ({ page, app }) => {
  void app;
  await page.goto(`${sites.portal.origin}/login?role=TEACHER`);
  await expect(page.getByRole('heading', { name: 'Đăng nhập Giáo viên', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Chào mừng thầy cô\s+trở lại\./ })).toBeVisible();

  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('teacher@example.test');
  await page.getByLabel(/^Mật khẩu/).fill('synthetic-password');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(`${sites.teacher.origin}/dashboard`);
  await expect(page.getByRole('heading', { name: 'Tổng quan giảng dạy', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở menu tài khoản', exact: true })).toBeVisible();
});

test('teacher assessment draft keeps periodId and saved questions after page reload (F5)', async ({ page, app }) => {
  const periodId = '00000000-0000-0000-0000-000000000909';
  let savedQuestions = [];
  let created = false;

  app.responses.set('POST /teacher/assessments', ({ json }) => {
    created = true;
    return json({
      examPeriodId: periodId,
      classId: 'class-5a',
      className: '5A',
      title: 'Bài kiểm tra F5 Nháp',
      sourceMode: 'PAPER_EXAM',
      status: 'DRAFT',
      lockTutorDuringWork: false,
      counts: { missing: 0, analyzing: 0, needsReview: 0, finalized: 0, published: 0 },
      createdAt: '2026-12-26T08:00:00Z',
    }, 201);
  });
  app.responses.set(`GET /teacher/assessments/${periodId}`, ({ json }) => json({
    examPeriodId: periodId,
    classId: 'class-5a',
    className: '5A',
    title: 'Bài kiểm tra F5 Nháp',
    sourceMode: 'PAPER_EXAM',
    status: 'DRAFT',
    lockTutorDuringWork: false,
    counts: { missing: 0, analyzing: 0, needsReview: 0, finalized: 0, published: 0 },
    createdAt: '2026-12-26T08:00:00Z',
    questions: savedQuestions,
    sourcePages: [],
    submissions: [],
    exceptionPages: [],
    studentOverrides: [],
    roster: [],
  }));
  app.responses.set(`PUT /teacher/assessments/${periodId}/spec`, ({ body, json }) => {
    savedQuestions = body.questions.map((q, idx) => ({ ...q, questionId: `q-${idx + 1}` }));
    return json({
      examPeriodId: periodId,
      classId: 'class-5a',
      className: '5A',
      title: 'Bài kiểm tra F5 Nháp',
      sourceMode: 'PAPER_EXAM',
      status: 'DRAFT',
      lockTutorDuringWork: false,
      counts: { missing: 0, analyzing: 0, needsReview: 0, finalized: 0, published: 0 },
      createdAt: '2026-12-26T08:00:00Z',
      questions: savedQuestions,
      sourcePages: [],
      submissions: [],
      exceptionPages: [],
      studentOverrides: [],
      roster: [],
    });
  });

  await login(page, 'TEACHER');
  await page.goto(`${sites.teacher.origin}/assessments/create`);
  await page.getByRole('combobox', { name: 'Lớp học' }).click();
  await page.getByRole('option', { name: '5A' }).click();
  await page.getByLabel('Tên kỳ kiểm tra / bài giao').fill('Bài kiểm tra F5 Nháp');
  await page.getByRole('button', { name: 'Khởi tạo kỳ nháp' }).click();

  await expect.poll(() => created).toBe(true);
  await expect(page).toHaveURL(`${sites.teacher.origin}/assessments/create?periodId=${periodId}`);

  await page.getByRole('button', { name: 'Thêm câu thủ công' }).click();
  await page.getByLabel('Nội dung câu hỏi').first().fill('45 - 18 = ?');
  await page.getByLabel('Đáp án tham chiếu').first().fill('27');
  await page.getByRole('button', { name: 'Lưu nháp' }).click();
  await expect(page.getByText('Đã lưu nháp đề và hướng dẫn chấm.')).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(`${sites.teacher.origin}/assessments/create?periodId=${periodId}`);
  await expect(page.getByLabel('Nội dung câu hỏi').first()).toHaveValue('45 - 18 = ?');
  await expect(page.getByLabel('Đáp án tham chiếu').first()).toHaveValue('27');
});

test('teacher can delete uploaded draft asset, remove accidental duplicate manual questions, and cancel changes', async ({ page, app }) => {
  const periodId = '00000000-0000-0000-0000-000000000910';
  const assetId = '00000000-0000-0000-0000-000000000a01';
  const sourcePageId = '00000000-0000-0000-0000-000000000b01';
  let assets = [];
  let sourcePages = [];

  const detailPayload = () => ({
    examPeriodId: periodId,
    classId: 'class-5a',
    className: '5A',
    title: 'Kiểm tra xóa tài liệu & câu hỏi',
    sourceMode: 'PAPER_EXAM',
    status: 'DRAFT',
    lockTutorDuringWork: false,
    counts: { missing: 0, analyzing: 0, needsReview: 0, finalized: 0, published: 0 },
    createdAt: '2026-12-26T08:00:00Z',
    activeSpecVersion: { specVersionId: 'spec-1', versionNumber: 1, status: 'DRAFT', hasVariants: false },
    assets,
    sourcePages,
    questions: [],
    submissions: [],
    exceptionPages: [],
    studentOverrides: [],
    roster: [],
  });

  app.responses.set(`GET /teacher/assessments/${periodId}`, ({ json }) => json(detailPayload()));
  app.responses.set(`POST /teacher/assessments/${periodId}/spec/assets`, ({ json }) => {
    assets = [{ assetId, assetRole: 'PROMPT_DOC', variantCode: 'DEFAULT', originalFilename: 'de-nham.png', pageCount: 1, parseStatus: 'PARSED' }];
    sourcePages = [{ sourcePageId, assetId, assetRole: 'PROMPT_DOC', variantCode: 'DEFAULT', pageIndex: 1, widthPx: 100, heightPx: 100, extractedText: '' }];
    return json({ ...detailPayload(), acceptedFiles: [{ assetId, filename: 'de-nham.png', variantCode: 'DEFAULT', pageCount: 1 }], rejectedFiles: [] });
  });
  app.responses.set(`GET /teacher/assessments/${periodId}/source-pages/${sourcePageId}/file`, ({ route }) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: pageImage }));
  app.responses.set(`DELETE /teacher/assessments/${periodId}/spec/assets/${assetId}`, ({ json }) => {
    assets = [];
    sourcePages = [];
    return json(detailPayload());
  });

  await login(page, 'TEACHER');
  await page.goto(`${sites.teacher.origin}/assessments/create?periodId=${periodId}`);

  // Upload a document then remove it
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'de-nham.png',
    mimeType: 'image/png',
    buffer: pageImage,
  });
  await expect(page.getByText('Tài liệu đã tải lên (1)')).toBeVisible();
  await expect(page.getByText('Ảnh trang nguồn (1)')).toBeVisible();

  await page.getByRole('button', { name: 'Xóa tài liệu de-nham.png' }).click();
  await expect(page.getByText('Ảnh trang nguồn (0)')).toBeVisible();

  // Double-click Thêm câu thủ công -> remove Q2 -> clear all with Xóa tất cả
  const addManualBtn = page.getByRole('button', { name: 'Thêm câu thủ công' });
  await addManualBtn.click();
  await addManualBtn.click();
  await expect(page.getByText('Câu #1 · Q1')).toBeVisible();
  await expect(page.getByText('Câu #2 · Q2')).toBeVisible();

  await page.getByRole('button', { name: 'Xóa câu Q2' }).click();
  await expect(page.getByText('Câu #2 · Q2')).toHaveCount(0);
  await expect(page.getByText('Câu #1 · Q1')).toBeVisible();

  await page.getByRole('button', { name: 'Hủy thay đổi' }).click();
  await expect(page.getByText('Câu #1 · Q1')).toHaveCount(0);
});
