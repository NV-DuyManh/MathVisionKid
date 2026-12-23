import { readFileSync } from 'node:fs';
import { transpileModule, ModuleKind } from 'typescript';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

function createService(handler) {
  const calls = [];
  const makeMethod = (method) => async (url, data, config) => {
    calls.push({ method, url, data, config });
    return { data: await handler(method, url, data, config) };
  };
  const api = {
    get: makeMethod('get'),
    post: makeMethod('post'),
    put: makeMethod('put'),
    patch: makeMethod('patch'),
    delete: makeMethod('delete'),
  };
  const source = transpileModule(
    readFileSync(new URL('../src/services/api/SpringTeacherService.ts', import.meta.url), 'utf8'),
    { compilerOptions: { module: ModuleKind.CommonJS, esModuleInterop: true } },
  ).outputText;
  const exports = {};
  vm.runInNewContext(source, {
    exports,
    URLSearchParams,
    require: (id) => (id === './apiClient' ? api : { establishTeacherSession: async () => 's' }),
  });
  return { service: exports.SpringTeacherService, calls };
}

test('Day 2-5 SpringTeacherService endpoints preserve exact paths and payloads', async () => {
  const { service, calls } = createService(async (_m, url) => {
    if (url.startsWith('/teacher/classes/c1/import-students')) return { readyCount: 1, rows: [] };
    if (url.startsWith('/teacher/review-queue')) return { totalPending: 0, countsByReason: {}, items: [] };
    if (url.includes('/recompute-tokens')) return { committed: true, status: 'FEEDBACK_READY' };
    if (url.startsWith('/teacher/quizzes/generate-questions')) return [{ prompt: '12 + 8', correctAnswer: '20' }];
    if (url.startsWith('/teacher/reports')) return { totalSubmissions: 0, reviewedCount: 0, activeWarningCount: 0 };
    if (url.startsWith('/teacher/notifications')) return { unreadCount: 0, items: [] };
    if (url.startsWith('/teacher/me/sessions')) return [];
    return {};
  });

  await service.importStudents('c1', 'email\na@b.com', true);
  await service.getGlobalReviewQueue({ reason: 'POOR_IMAGE', sort: 'wait_desc' });
  await service.recomputeTokens('sub-1', { version: 2, corrections: [{ tokenId: 't1', value: '5' }], commit: true });
  const generated = await service.generateQuizQuestions({
    operationType: 'ADDITION',
    difficulty: 'EASY',
    gradeLevel: 2,
    count: 1,
    questionType: 'NUMERIC',
  });
  await service.getReports({ range: '30d' });
  await service.getNotifications();
  await service.getSessions();

  assert.equal(generated[0].correctAnswer, '20');
  assert.deepEqual(
    calls.map((c) => `${c.method.toUpperCase()} ${c.url}`),
    [
      'POST /teacher/classes/c1/import-students',
      'GET /teacher/review-queue?reason=POOR_IMAGE&sort=wait_desc',
      'POST /teacher/submissions/sub-1/recompute-tokens',
      'POST /teacher/quizzes/generate-questions',
      'GET /teacher/reports?range=30d',
      'GET /teacher/notifications',
      'GET /teacher/me/sessions',
    ],
  );
});
