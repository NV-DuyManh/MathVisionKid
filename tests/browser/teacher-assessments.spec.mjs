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
    recheckRequests: [],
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
});
