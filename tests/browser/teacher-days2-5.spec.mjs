import { expect, login, sites, test } from './fixtures.mjs';

test('Teacher Web Days 2-5 workspace routes render cleanly and support core interactive workflows', async ({ page, app }) => {
  const classId = 'cls-3a';
  const studentId = 'stu-an';
  const quizId = 'qz-1';

  app.responses.set('GET /teacher/classes', ({ json }) =>
    json([
      {
        classId,
        name: 'Lớp 3A',
        gradeLevel: 3,
        academicYear: '2025-2026',
        joinCode: 'ABC345',
        joinCodeEnabled: true,
        archived: false,
        pendingJoinRequestsCount: 1,
        studentCount: 1,
      },
    ]),
  );

  app.responses.set(`GET /teacher/classes/${classId}`, ({ json }) =>
    json({
      classId,
      name: 'Lớp 3A',
      gradeLevel: 3,
      academicYear: '2025-2026',
      joinCode: 'ABC345',
      joinCodeEnabled: true,
      archived: false,
      pendingJoinRequestsCount: 1,
      studentCount: 1,
      students: [
        { userId: studentId, displayName: 'Nguyễn Văn An', email: 'an@truonghoc.vn', gradeLevel: 3, active: true },
      ],
    }),
  );

  app.responses.set(`GET /teacher/classes/${classId}/join-requests`, ({ json }) =>
    json([
      {
        requestId: 'jr-1',
        classId,
        studentId: 'stu-minh',
        studentName: 'Trần Minh',
        studentEmail: 'minh@truonghoc.vn',
        gradeLevel: 3,
        status: 'PENDING',
        note: 'Em xin vào lớp 3A',
        createdAt: '2026-12-20T08:00:00Z',
      },
    ]),
  );

  app.responses.set('GET /teacher/students', ({ json }) =>
    json([
      {
        studentId,
        displayName: 'Nguyễn Văn An',
        email: 'an@truonghoc.vn',
        gradeLevel: 3,
        active: true,
        classes: [{ classId, className: 'Lớp 3A', gradeLevel: 3 }],
        submissionCount: 4,
        reviewedCount: 3,
        pendingReviewCount: 1,
        averageScorePercent: 85,
      },
    ]),
  );

  app.responses.set(`GET /teacher/students/${studentId}`, ({ json }) =>
    json({
      studentId,
      displayName: 'Nguyễn Văn An',
      email: 'an@truonghoc.vn',
      gradeLevel: 3,
      active: true,
      classes: [{ classId, className: 'Lớp 3A', gradeLevel: 3 }],
      submissionCount: 4,
      reviewedCount: 3,
      pendingReviewCount: 1,
      averageScorePercent: 85,
      quizAttemptCount: 1,
      submissions: [],
      quizAttempts: [],
      commonErrors: [{ label: 'Cộng nhầm hàng chục', count: 2 }],
      notes: [{ noteId: 'n1', content: 'Tiến bộ tốt tuần này', createdAt: '2026-12-20T09:00:00Z' }],
    }),
  );

  app.responses.set('GET /teacher/review-queue', ({ json }) =>
    json({
      totalPending: 1,
      countsByReason: { ALL: 1, LOW_CONFIDENCE_DIGIT: 1, POOR_IMAGE: 0, OUT_OF_SCOPE: 0, AI_RULE_CONFLICT: 0, COMPLAINT: 0 },
      items: [
        {
          submissionId: 'sub-99',
          assignmentTitle: 'Cộng có nhớ',
          classId,
          className: 'Lớp 3A',
          studentId,
          studentName: 'Nguyễn Văn An',
          status: 'REVIEW_REQUIRED',
          reasonCategory: 'LOW_CONFIDENCE_DIGIT',
          reasonLabel: 'Chữ số khó đọc',
          createdAt: '2026-12-20T09:00:00Z',
          waitSeconds: 300,
          maxScore: 10,
        },
      ],
    }),
  );

  app.responses.set('GET /teacher/quizzes', ({ json }) =>
    json([
      {
        quizId,
        classId,
        className: 'Lớp 3A',
        title: 'Quiz ôn cộng trừ',
        gradeLevel: 3,
        status: 'OPEN',
        shuffleQuestions: false,
        hintsEnabled: true,
        questionCount: 5,
        attemptCount: 1,
        averageScore: 4,
        createdAt: '2026-12-20T09:00:00Z',
        updatedAt: '2026-12-20T09:00:00Z',
      },
    ]),
  );

  app.responses.set('GET /teacher/library', ({ json }) =>
    json({
      chapters: [{ chapterId: 'ch-3-1', gradeLevel: 3, title: 'Cộng trừ trong phạm vi 1000', icon: 'number', sortOrder: 1 }],
      lessons: [
        {
          lessonId: 'ls-3-1',
          chapterId: 'ch-3-1',
          chapterTitle: 'Cộng trừ trong phạm vi 1000',
          gradeLevel: 3,
          sortOrder: 1,
          title: 'Phép cộng có nhớ một lần',
          explanation: 'Đặt tính thẳng hàng đơn vị, chục, trăm rồi cộng từ phải sang trái.',
          favorite: true,
          examples: [{ id: 'ex1', level: 'basic', prompt: '125 + 38', answer: '163' }],
          practice: [],
        },
      ],
      collections: [],
    }),
  );

  app.responses.set('GET /teacher/reports', ({ json }) =>
    json({
      totalSubmissions: 4,
      reviewedCount: 3,
      averageScorePercent: 85,
      activeWarningCount: 1,
      progressOverTime: [{ date: '2026-12-20', label: '20/12', submissions: 4, reviewed: 3, averageScorePercent: 85 }],
      errorBreakdown: [{ label: 'Cộng nhầm hàng chục', count: 2, percent: 100 }],
      heatmapTopics: ['ADDITION', 'SUBTRACTION', 'MIXED'],
      heatmap: [
        {
          studentId,
          studentName: 'Nguyễn Văn An',
          className: 'Lớp 3A',
          topicAverages: { ADDITION: 90, SUBTRACTION: 80, MIXED: null },
          overallPercent: 85,
        },
      ],
      classComparison: [
        { classId, className: 'Lớp 3A', gradeLevel: 3, studentCount: 1, submissionCount: 4, reviewedCount: 3, averageScorePercent: 85 },
      ],
      earlyWarnings: [
        { studentId, studentName: 'Nguyễn Văn An', className: 'Lớp 3A', severity: 'MEDIUM', submissionCount: 4, signals: ['Lặp lại lỗi "Cộng nhầm hàng chục" (2 lần)'] },
      ],
    }),
  );

  app.responses.set('GET /teacher/notifications', ({ json }) =>
    json({
      unreadCount: 1,
      items: [
        {
          notificationId: 'notif-1',
          type: 'JOIN_REQUEST',
          title: 'Yêu cầu tham gia lớp 3A',
          body: 'Trần Minh vừa xin vào lớp 3A.',
          linkPath: `/classes/${classId}`,
          read: false,
          createdAt: '2026-12-20T09:00:00Z',
        },
      ],
    }),
  );

  app.responses.set('GET /teacher/announcements', ({ json }) => json([]));
  app.responses.set('GET /teacher/notifications/preferences', ({ json }) =>
    json({
      notifyPendingReview: true,
      notifyRetakeOrComplaint: true,
      notifyLateSubmission: true,
      notifyQuizEnded: true,
      notifyEarlyWarning: true,
    }),
  );
  app.responses.set('GET /teacher/me/sessions', ({ json }) =>
    json([{ tokenId: '11111111-1111-1111-1111-111111111111', createdAt: '2026-12-20T08:00:00Z', expiryDate: '2026-12-27T08:00:00Z', current: true }]),
  );

  await login(page, 'TEACHER');

  await page.goto(`${sites.teacher.origin}/classes`);
  await expect(page.getByText('ABC345')).toBeVisible();
  await page.getByRole('link', { name: 'Xem học sinh' }).click();
  await expect(page).toHaveURL(`${sites.teacher.origin}/classes/${classId}`);
  await expect(page.getByText('Trần Minh')).toBeVisible();

  await page.goto(`${sites.teacher.origin}/students`);
  await expect(page.getByText('Nguyễn Văn An')).toBeVisible();
  await page.getByRole('link', { name: 'Xem hồ sơ' }).click();
  await expect(page).toHaveURL(`${sites.teacher.origin}/students/${studentId}`);

  await page.goto(`${sites.teacher.origin}/review`);
  await expect(page.getByRole('heading', { name: 'Hàng đợi duyệt bài' })).toBeVisible();
  await expect(page.getByText('Nguyễn Văn An')).toBeVisible();

  await page.goto(`${sites.teacher.origin}/quizzes`);
  await expect(page.getByText('Quiz ôn cộng trừ')).toBeVisible();

  await page.goto(`${sites.teacher.origin}/library`);
  await expect(page.getByText('Phép cộng có nhớ một lần')).toBeVisible();

  await page.goto(`${sites.teacher.origin}/reports`);
  await expect(page.getByRole('heading', { name: 'Kết quả học tập & Cảnh báo sớm' })).toBeVisible();

  await page.goto(`${sites.teacher.origin}/notifications`);
  await expect(page.getByText('Yêu cầu tham gia lớp 3A')).toBeVisible();

  await page.goto(`${sites.teacher.origin}/settings`);
  await page.getByRole('tab', { name: 'Phiên đăng nhập' }).click();
  await expect(page.getByText('Phiên hiện tại')).toBeVisible();
});
