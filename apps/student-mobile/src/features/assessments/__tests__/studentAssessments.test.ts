import {
  computeClockOffsetMs,
  computeRemainingMs,
  extractExamApiError,
  formatCountdown,
  generateUuid,
  parseQuestionSnapshot,
} from '../../../services/api/studentExamApi';
import { attemptDraftStorage } from '../attemptDraftStorage';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (key: string) => store.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: async (key: string) => {
        store.delete(key);
      },
      getAllKeys: async () => Array.from(store.keys()),
    },
  };
});

describe('student assessments countdown, draft isolation, and error parsing', () => {
  beforeEach(async () => {
    await attemptDraftStorage.clearAllDrafts();
    await attemptDraftStorage.setActiveAccount(null);
  });

  test('countdown compensates for skewed device clock using serverNow', () => {
    const serverNow = '2026-12-25T10:00:00.000Z';
    const workEndsAt = '2026-12-25T10:15:00.000Z';
    // Local device clock is wrongly set 2 hours in the future
    const skewedLocalNowMs = Date.parse('2026-12-25T12:00:00.000Z');

    const offsetMs = computeClockOffsetMs(serverNow, skewedLocalNowMs);
    const remainingMs = computeRemainingMs(workEndsAt, offsetMs, skewedLocalNowMs);

    expect(remainingMs).toBe(15 * 60 * 1000);
    expect(formatCountdown(remainingMs)).toBe('15:00');
  });

  test('draft storage isolates records by accountId + attemptId and clears on account switch', async () => {
    await attemptDraftStorage.setActiveAccount('student-1');
    await attemptDraftStorage.saveDraft({
      accountId: 'student-1',
      attemptId: 'attempt-A',
      submitRequestId: 'req-111',
      receiptCode: 'MVK-ABCD1234',
      updatedAt: '2026-12-25T10:05:00.000Z',
    });

    const loadedA = await attemptDraftStorage.loadDraft('student-1', 'attempt-A');
    expect(loadedA?.receiptCode).toBe('MVK-ABCD1234');

    // Another account cannot read student-1's attempt key directly
    const wrongAccountRead = await attemptDraftStorage.loadDraft('student-2', 'attempt-A');
    expect(wrongAccountRead).toBeNull();

    // Switching active account clears student-1 drafts immediately
    await attemptDraftStorage.setActiveAccount('student-2');
    const afterSwitch = await attemptDraftStorage.loadDraft('student-1', 'attempt-A');
    expect(afterSwitch).toBeNull();
  });

  test('parseQuestionSnapshot handles valid JSON and malformed fallback safely', () => {
    const parsed = parseQuestionSnapshot(
      JSON.stringify([
        { questionId: 'q1', questionCode: 'Câu 1', maxScore: 3, score: 2.5, comment: 'Đúng hướng' },
      ]),
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].score).toBe(2.5);

    expect(parseQuestionSnapshot('not-json')).toEqual([]);
    expect(parseQuestionSnapshot(null)).toEqual([]);
  });

  test('extractExamApiError surfaces structured backend message cleanly', () => {
    const res = extractExamApiError({
      response: {
        status: 409,
        data: {
          code: 'RECHECK_ALREADY_OPEN',
          message: 'Em đã có yêu cầu xem lại đang chờ xử lý cho mục này.',
        },
      },
    });
    expect(res.code).toBe('RECHECK_ALREADY_OPEN');
    expect(res.status).toBe(409);
    expect(res.message).toContain('yêu cầu xem lại');
  });

  test('extractExamApiError reads the Business API error envelope', () => {
    expect(extractExamApiError({
      response: {
        status: 409,
        data: { error: { code: 'SUBMIT_DEADLINE_PASSED', message: 'Đã hết hạn nộp bài.' } },
      },
    })).toEqual({ code: 'SUBMIT_DEADLINE_PASSED', message: 'Đã hết hạn nộp bài.', status: 409 });
  });

  test('generateUuid produces unique RFC-like v4 identifiers', () => {
    const a = generateUuid();
    const b = generateUuid();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });
});
