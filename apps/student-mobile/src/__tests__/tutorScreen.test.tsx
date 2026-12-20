import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Image, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MathGuideScreen from '../app/learning/math-guide';
import { TutorService } from '../features/tutoring/api/TutorService';
import { recognitionDraftStore } from '../features/recognition/state/recognitionDraftStore';
import { AuthContext } from '../context/AuthContext';
import { StudentWorkReview } from '../features/tutoring/StudentWorkReview';
import { LessonNarration } from '../features/tutoring/LessonNarration';
import { LessonListening } from '../features/tutoring/LessonListening';
import { LessonQuestion } from '../features/tutoring/LessonQuestion';
import { ProblemSummary } from '../features/tutoring/ProblemSummary';
import { LessonCalculation } from '../features/tutoring/LessonCalculation';
import { saveNarrationVoice } from '../features/tutoring/narrationVoices';
import { prepareLessonMedia } from '../features/tutoring/narrationApi';
import { quizApi } from '../features/quiz/quizApi';

jest.mock('../features/quiz/quizApi', () => ({ ...jest.requireActual('../features/quiz/quizApi'), quizApi: {
  prepare: jest.fn().mockResolvedValue({ status: 'READY' }),
  fromLearning: jest.fn().mockRejectedValue(new Error('Quiz transport is mocked in screen tests')),
} }));
import * as progressStore from '../features/tutoring/learningProgress';

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn().mockResolvedValue(undefined), getAvailableVoicesAsync: jest.fn().mockResolvedValue([]) }));
// Native image decoding is outside this React renderer; browser export tests load the actual assets.
jest.mock('../components/ui/AppIllustration', () => ({
  AppIllustration: (props: any) => require('react').createElement('Image', props),
  prepareIllustrations: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('expo-audio', () => ({ AudioModule: {}, RecordingPresets: {}, useAudioRecorder: jest.fn(() => ({
  uri: null, prepareToRecordAsync: jest.fn(), record: jest.fn(), stop: jest.fn(),
})), useAudioRecorderState: jest.fn(() => ({ durationMillis: 0 })) }));
// Screen navigation tests must not start speech HTTP requests against a running service.
// The narration/preparation suites exercise the transport and audio lifecycle separately.
jest.mock('../features/tutoring/narrationApi', () => ({
  NARRATION_WAIT_SECONDS: 45, prioritizeNarration: jest.fn().mockResolvedValue(undefined),
  downloadNarration: jest.fn().mockRejectedValue(new Error('Speech transport is mocked in screen tests')),
  prepareLessonMedia: jest.fn().mockResolvedValue(undefined),
  readNarrationProgress: jest.fn().mockRejectedValue(new Error('Speech progress is mocked in screen tests')),
}));

const mockNavigation = { addListener: () => () => {} };
jest.mock('expo-router', () => ({
  useRouter: jest.fn(), useLocalSearchParams: jest.fn(),
  useNavigation: () => mockNavigation,
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('../features/tutoring/api/TutorService', () => ({
  ...jest.requireActual('../features/tutoring/api/TutorService'),
  TutorService: { resumeLesson:jest.fn(),prepareLesson: jest.fn().mockResolvedValue(undefined), inspect: jest.fn(), coach: jest.fn(), startLesson: jest.fn(), answerLesson: jest.fn(), lessonPreparation: jest.fn(), checkDivision: jest.fn(), reviewWork: jest.fn() },
}));
jest.mock('../features/recognition/components/RecognitionProgress', () => ({
  RecognitionProgress: ({ title, onCancel, cancelLabel, complete, onComplete }: any) => {
    const React = require('react'); const { View, Text, Pressable } = require('react-native');
    React.useEffect(() => { if (complete) onComplete?.(); }, [complete, onComplete]);
    return React.createElement(View, {}, React.createElement(Text, {}, title),
      React.createElement(Pressable, { accessibilityLabel: cancelLabel, onPress: onCancel }, React.createElement(Text, {}, cancelLabel)));
  },
}));
const PROBLEM = 'Cho hình thang ABCD có AB = 8 cm, CD = 15 cm. Diện tích tam giác ACD là 90 cm². Tính diện tích hình thang.';
const WORK = { kind: 'WORK', problemText: '', needsProblem: true, lines: [
  { text: 'Bài giải:', box: null, uncertain: false },
  { text: '90 × 2 : 15 = 12 (cm)', box: null, uncertain: false },
  { text: '(15 + 8) × 12 : 2 = 138 (cm²)', box: null, uncertain: false },
] };
const LESSON = { sessionId: 'abcdefghijklmnopqrstuv', revision: 0, topic: 'Hình thang', goal: 'Tìm chiều cao rồi tính diện tích.',
  outline: ['Tìm điều còn thiếu', 'Tìm chiều cao', 'Tính diện tích'], stepIndex: 0, completed: [], status: 'READY', feedback: '',
  hintCount: 2, hintLevel: 0, revealedHints: [] as string[],
  step: { title: 'Tìm điều còn thiếu', explanation: 'Cần hai đáy và chiều cao.', question: 'Em tìm gì trước?', choices: ['Chiều cao', 'Chu vi'], expression: '', unit: '', workExcerpt: '' } };
const hintReply = <T extends object>(lesson: T, ...revealedHints: string[]) => ({ ...lesson,
  status: 'HINT', feedback: revealedHints[revealedHints.length - 1], hintLevel: revealedHints.length, revealedHints,
});
const readText = () => view.root.findAllByType('Text' as any).map(node => String(node.props.children)).join(' ');
const button = (label: string) => view.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
const beginSolving = () => act(() => button('Bắt đầu giải').props.onPress());
const input = (label: string) => view.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onChangeText === 'function')[0];
const editProblem = () => {
  act(() => button('Chỉnh đề bài').props.onPress());
};
let view: TestRenderer.ReactTestRenderer;
// RN's Promise-based native image loader is not implemented by jest-expo's callback stub.
const imageSize = jest.spyOn(Image, 'getSize').mockImplementation(((_uri: string, success?: (width: number, height: number) => void) => { success?.(600, 900); }) as any);
// RN lazily loads these on the first render/ref attachment. Initialize the real
// implementations during suite setup so cold Babel transforms do not consume a
// behavior test's deadline. Keep the normal timeout and all render assertions.
for (const component of ['ScrollView', 'View', 'Text', 'TextInput', 'Pressable',
  'ActivityIndicator', 'KeyboardAvoidingView', 'TouchableOpacity', 'Modal']) {
  void require('react-native')[component];
}
require('react-native/Libraries/ReactNative/ReactFabricPublicInstance/ReactFabricPublicInstance');
afterAll(() => imageSize.mockRestore());

it('keeps the entire source visible after confirmation without an extra expand action', async () => {
  await render(false);
  expect(button('Xem đầy đủ')).toBeUndefined();
  await act(async () => button('Em đã kiểm tra đề bài và các số').props.onPress());
  expect(button('Xem đầy đủ')).toBeUndefined();
  expect(button('Thu gọn')).toBeUndefined();
  expect(readText()).toContain(PROBLEM);
  editProblem();
  expect(input('Nội dung đề bài').props.value).toBe(PROBLEM);
});

it('prepares a selected online voice before opening the listening sheet without delaying reading', async () => {
  await saveNarrationVoice('vi-VN-NamMinhNeural');
  const reading = { ...LESSON, preparingMath: true, understandingSteps: 3, outline: ['Dữ kiện','Câu hỏi','Đối chiếu'],
    step: { ...LESSON.step, kind: 'UNDERSTAND' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(reading);
  const auth = { user: { id: 'pupil-a' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
  await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
  expect(TutorService.prepareLesson).toHaveBeenCalledWith(PROBLEM, '', expect.anything());
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  act(() => button('Em đã kiểm tra đề bài và các số').props.onPress());
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(view.root.findAllByProps({ testID: 'lesson-preparation-screen' })).toHaveLength(0);
  expect(readText()).toContain(reading.step.question);
  expect(readText()).toContain('Em đọc đề trước nhé');
  expect(prepareLessonMedia).toHaveBeenCalledWith({ sessionId: reading.sessionId, revision: 0 }, 'vi-VN-NamMinhNeural', expect.anything());
  await act(async () => { await saveNarrationVoice('device'); });
  act(() => button('Xem thêm').props.onPress());
  expect(button('Xem video bài này')).toBeUndefined();
});

it('keeps the More menu focused without the removed fraction visual', async () => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: 'Có 1/3 cây táo, 2/5 cây xoài. Hỏi còn lại bao nhiêu phần?' });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  act(() => button('Xem thêm').props.onPress());
  expect(button('Xem hình phân số')).toBeUndefined(); expect(button('Xem video bài này')).toBeUndefined();
  expect(button('Lưu bài để học tiếp')).toBeDefined();
  act(() => button('Đóng Em cần gì thêm?').props.onPress());
  beginSolving();
  expect(readText()).toContain(LESSON.step.question); expect(TutorService.answerLesson).not.toHaveBeenCalled();
});

it('gives the summary its own transition before showing the first math step', async () => {
  const checked = { kind: 'UNDERSTAND', title: 'Dữ kiện', expression: '', answer: 'Có 12 bút', unit: '', explanation: 'Điều đã biết.' };
  const reading = { ...LESSON, revision: 2, stepIndex: 2, understandingSteps: 3, outline: ['Dữ kiện','Câu hỏi','Đối chiếu',...LESSON.outline],
    completed: [checked, { ...checked, answer: 'Hỏi còn bao nhiêu bút?' }],
    step: { ...LESSON.step, kind: 'UNDERSTAND', choices: ['Đúng', 'Sai'] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(reading);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...reading, revision: 3, stepIndex: 3, status: 'CORRECT',
    completed: [...reading.completed, { ...checked, answer: 'Đúng' }], summary: { givens: ['Có 12 bút', 'Cho 3 bút'], question: 'Hỏi còn bao nhiêu bút?' },
    step: { ...LESSON.step, kind: 'MATH', title: 'Tìm số bút còn lại', question: 'Em tính 12 trừ 3 nhé.', choices: [], expression: '12-3' } });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  await act(async () => button('Đúng').props.onPress());
  expect(readText()).not.toContain('Cho 3 bút'); expect(readText()).not.toContain('Em tính 12 trừ 3 nhé.');
  act(() => button('Tiếp tục').props.onPress());
  expect(readText()).toContain('Cho 3 bút');
  expect(view.root.findAllByProps({ testID: 'lesson-fixed-tools' }).length).toBeGreaterThan(0);
  act(() => button('Bước trước').props.onPress());
  expect(readText()).toContain('Bước này đã được kiểm tra đúng');
  act(() => button('Tiếp tục').props.onPress());
  act(() => button('Bắt đầu giải').props.onPress());
  expect(readText()).toContain('Em tính 12 trừ 3 nhé.'); expect(readText()).not.toContain('Cho 3 bút');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(1);
});

it('shows a summary after a single reading step', async () => {
  const source = 'Cửa hàng bán 10 kg gạo trong 2 ngày. Hỏi 7 ngày bán bao nhiêu kg gạo? Biết mỗi ngày bán như nhau.';
  const fact = 'Cửa hàng bán 10 kg gạo trong 2 ngày';
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: source });
  const reading = { ...LESSON, understandingSteps: 1, outline: ['Dữ kiện', ...LESSON.outline],
    step: { ...LESSON.step, kind: 'UNDERSTAND', choices: [fact, '7 ngày'] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(reading);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...reading, revision: 1, stepIndex: 1, status: 'CORRECT',
    completed: [{ ...reading.step, answer: fact }], step: LESSON.step });
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  await act(async () => button(fact).props.onPress());
  act(() => button('Tiếp tục').props.onPress());
  expect(readText()).toContain('Tóm tắt bài toán');
  expect(readText()).toContain('Biết mỗi ngày bán như nhau');
  expect(readText()).toContain('Hỏi 7 ngày bán bao nhiêu kg gạo?');
  expect(button('Chiều cao')).toBeUndefined();
  act(() => button('Bắt đầu giải').props.onPress());
  expect(button('Chiều cao')).toBeDefined();
});

it('opens the summary first for a word problem without a reading phase', async () => {
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(readText()).toContain('Tóm tắt bài toán');
  expect(readText()).toContain('Tính diện tích hình thang.');
  expect(button('Chiều cao')).toBeUndefined();
  act(() => button('Nghe giảng').props.onPress());
  expect(view.root.findByType(LessonNarration).props.paragraphs).toEqual([
    'Đề bài đã cho.', 'Cho hình thang ABCD có AB = 8 cm, CD = 15 cm. Diện tích tam giác ACD là 90 cm²',
    'Điều cần tìm.', 'Tính diện tích hình thang.',
  ]);
  act(() => button('Đóng Nghe giảng').props.onPress());
  act(() => button('Bắt đầu giải').props.onPress());
  expect(button('Chiều cao')).toBeDefined();
});

it('goes straight to a direct calculation and omits its summary', async () => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: 'Tính: 12 + 8' });
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(button('Bắt đầu giải')).toBeUndefined();
  expect(button('Chiều cao')).toBeDefined();
  act(() => button('Xem thêm').props.onPress());
  expect(button('Xem lại tóm tắt đề')).toBeUndefined();
});

it.each([{ code: 'ERR_NETWORK' }, { response: { status: 503 } }])('automatically recovers interrupted lesson preparation polling: %j', async failure => {
  jest.useFakeTimers();
  try {
    const pending = { ...LESSON, status: 'PREPARING', preparingMath: true, step: null };
    (TutorService.startLesson as jest.Mock).mockResolvedValue(pending);
    (TutorService.lessonPreparation as jest.Mock).mockReset().mockRejectedValueOnce(failure).mockRejectedValueOnce(failure).mockResolvedValue(LESSON);
    await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
    await act(async () => jest.advanceTimersByTime(500));
    expect(button('Thử chuẩn bị lại')).toBeUndefined();
    await act(async () => jest.advanceTimersByTime(1000));
    await act(async () => jest.advanceTimersByTime(2000));
    beginSolving();
    expect(readText()).toContain(LESSON.step.question);
    expect(TutorService.lessonPreparation).toHaveBeenCalledTimes(3);
    expect((TutorService.lessonPreparation as jest.Mock).mock.calls.every(call => call[1] === false)).toBe(true);
    expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('stops automatic lesson preparation polling for an expired session', async () => {
  jest.useFakeTimers();
  try {
    (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, status: 'PREPARING', preparingMath: true, step: null });
    (TutorService.lessonPreparation as jest.Mock).mockReset().mockRejectedValue({ response: { status: 410 } });
    await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
    await act(async () => jest.advanceTimersByTime(500));
    expect(button('Bắt đầu lại bài học')).toBeDefined();
    expect(readText()).toContain('Bài học đã hết phiên');
    expect(readText()).toContain(PROBLEM);
    await act(async () => jest.advanceTimersByTime(10000));
    expect(TutorService.lessonPreparation).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('keeps the full preparation progress screen visible during initial deferred preparation', async () => {
  jest.useFakeTimers();
  try {
    const pending = { ...LESSON, status: 'PREPARING', preparingMath: true, understandingSteps: 0, outline: [], step: null };
    (TutorService.startLesson as jest.Mock).mockResolvedValue(pending);
    (TutorService.lessonPreparation as jest.Mock).mockReset().mockResolvedValue(pending);
    await render();
    await act(async () => button('Bắt đầu từng bước').props.onPress());
    expect(view.root.findAllByProps({ testID: 'lesson-preparation-screen' }).length).toBeGreaterThan(0);
    expect(readText()).not.toContain('Sao đang chuẩn bị các bước giải');
  } finally { jest.useRealTimers(); }
});

it('waits for the server cooldown before automatically retrying the same preparation', async () => {
  jest.useFakeTimers();
  try {
    (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, status: 'RETRYABLE', preparingMath: true, step: null, retryAfterSeconds: 5 });
    (TutorService.lessonPreparation as jest.Mock).mockReset().mockResolvedValue(LESSON);
    await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
    await act(async () => jest.advanceTimersByTime(4999));
    expect(TutorService.lessonPreparation).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(TutorService.lessonPreparation).toHaveBeenCalledTimes(1);
    expect(TutorService.lessonPreparation).toHaveBeenCalledWith(expect.objectContaining({ sessionId: LESSON.sessionId }), true, expect.any(AbortSignal));
    beginSolving();
    expect(readText()).toContain(LESSON.step.question);
  } finally { jest.useRealTimers(); }
});

it.each(['PREPARING', 'RETRYABLE', 'UNAVAILABLE'])('keeps reading progress and opens math after %s without submitting the third answer again', async status => {
  jest.useFakeTimers();
  try {
    const checked = { kind: 'UNDERSTAND', title: 'Dữ kiện', expression: '', answer: 'Có 12 bút', unit: '', explanation: 'Đọc đề.' };
    const reading = { ...LESSON, preparingMath: true, revision: 2, stepIndex: 2, understandingSteps: 3,
      outline: ['Dữ kiện', 'Câu hỏi', 'Đối chiếu'], completed: [checked, checked],
      step: { ...LESSON.step, kind: 'UNDERSTAND', choices: ['Đúng', 'Sai'] } };
    const pending = { ...reading, revision: 3, stepIndex: 3, completed: [checked, checked, checked], status,
      feedback: 'Phần hiểu đề đã được giữ lại.', step: null };
    const ready = { ...pending, preparingMath: false, status: 'READY', outline: [...reading.outline, ...LESSON.outline],
      step: { ...LESSON.step, kind: 'MATH', question: 'Em tự tính số bút.', choices: [], expression: '12-3' } };
    (TutorService.startLesson as jest.Mock).mockResolvedValue(reading);
    (TutorService.answerLesson as jest.Mock).mockResolvedValue(pending);
    (TutorService.lessonPreparation as jest.Mock).mockResolvedValue(ready);
    await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
    await act(async () => button('Đúng').props.onPress());
    expect(readText()).toContain('Phần hiểu đề đã được giữ lại.');
    expect(readText()).not.toContain('Đây là các bước em đã tự tính');
    expect(quizApi.fromLearning).not.toHaveBeenCalled();
    act(() => button('Tiếp tục').props.onPress());
    await act(async () => jest.advanceTimersByTime(status === 'PREPARING' ? 500 : 1000));
    expect(readText()).toContain('Tóm tắt bài toán');
    act(() => button('Bắt đầu giải').props.onPress());
    expect(readText()).toContain('Em tự tính số bút.');
    expect(TutorService.answerLesson).toHaveBeenCalledTimes(1);
    expect(TutorService.lessonPreparation).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

beforeEach(() => {
  jest.clearAllMocks(); recognitionDraftStore.clearDraft();
  Object.values(TutorService).forEach(value => { if (jest.isMockFunction(value)) value.mockReset(); });
  (TutorService.prepareLesson as jest.Mock).mockResolvedValue(undefined);
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: PROBLEM });
  (useRouter as jest.Mock).mockReturnValue({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true });
  (TutorService.inspect as jest.Mock).mockResolvedValue(WORK);
  (TutorService.startLesson as jest.Mock).mockResolvedValue(LESSON);
  (TutorService.reviewWork as jest.Mock).mockImplementation(async ({ sourceId, workText }) => ({ sourceId, status: 'NEEDS_REVIEW',
    summary: 'Mình cần đối chiếu cách làm.', praise: '', nextAction: 'Xem từng dòng.', alternative: '',
    rows: workText.split('\n').filter((text: string) => text.trim()).map((sourceText: string, lineIndex: number) => ({ sourceText: sourceText.trim(), lineIndex, status: 'UNSURE', feedback: 'Đối chiếu dòng này.', hints: [] })) }));
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...LESSON, status: 'TRY_AGAIN', feedback: 'Em thử chọn lại nhé.' });
});
afterEach(() => { if (view) act(() => view.unmount()); });

it('restores a server-approved review with all choices and waits for Continue, without starting a new lesson',async()=>{
  const saved={version:1 as const,at:Date.now(),lessonId:'resume-lesson',sessionId:LESSON.sessionId,revision:1,stepIndex:1,problemText:PROBLEM,workText:'',attempt:'Chiều cao',reviewing:true};
  const load=jest.spyOn(progressStore,'loadLearningProgress').mockResolvedValue(saved),save=jest.spyOn(progressStore,'saveLearningProgress').mockResolvedValue(undefined);
  (TutorService.resumeLesson as jest.Mock).mockResolvedValue({...LESSON,revision:1,stepIndex:1,completed:[{...LESSON.step,kind:'MATH',answer:'Chiều cao'}],review:{question:LESSON.step.question,choices:LESSON.step.choices,studentAnswer:'Chiều cao'}});
  try{
    const auth={user:{id:'pupil-a'},isAuthenticated:true,isLoading:false,login:jest.fn(),logout:jest.fn()};
    await act(async()=>{view=TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen/></AuthContext.Provider>);});
    expect(TutorService.resumeLesson).toHaveBeenCalledWith(LESSON.sessionId,PROBLEM,expect.any(AbortSignal));expect(TutorService.startLesson).not.toHaveBeenCalled();
    expect(view.root.findAll(node=>node.props.accessibilityLabel==='Chiều cao'&&node.props.disabled).length).toBeGreaterThan(0);
    expect(view.root.findAll(node=>node.props.accessibilityLabel==='Chu vi').length).toBeGreaterThan(0);expect(readText()).toContain('Em đã chọn · Đúng');
    act(()=>button('Tiếp tục bước tiếp theo').props.onPress());expect(button('Chiều cao').props.disabled).toBe(false);
  }finally{act(()=>view.unmount());load.mockRestore();save.mockRestore();}
});
const render = async (confirmProblem = true) => {
  await act(async () => { view = TestRenderer.create(<MathGuideScreen />); });
  if (confirmProblem && button('Em đã kiểm tra đề bài và các số') && !button('Em đã kiểm tra đề bài và các số').props.disabled)
    act(() => button('Em đã kiểm tra đề bài và các số').props.onPress());
};

it('reviews a completed choice locally and restores the current wrong answer and opened hint', async () => {
  // Older servers omit question/choices from completed rows during rollout.
  const checked = { title: LESSON.step.title, expression: '', answer: 'Chiều cao', unit: '', explanation: LESSON.step.explanation };
  const second = { ...LESSON, revision: 1, stepIndex: 1, status: 'CORRECT', completed: [checked],
    step: { ...LESSON.step, title: 'Tìm chiều cao', question: 'Em tính chiều cao?', choices: [], expression: '90*2/15', unit: 'cm' } };
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(second)
    .mockResolvedValueOnce(hintReply(second, 'Xem lại diện tích và độ dài đáy.'))
    .mockResolvedValueOnce({ ...hintReply(second, 'Xem lại diện tích và độ dài đáy.'), status: 'TRY_AGAIN', feedback: 'Em tính lại nhé.' });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(button('Bước trước')).toBeUndefined();
  beginSolving();
  await act(async () => button('Chiều cao').props.onPress());
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  act(() => input('Câu trả lời của em').props.onChangeText('11'));
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  await act(async () => button('Kiểm tra bước này').props.onPress());
  act(() => button('Bước trước').props.onPress());
  expect(readText()).toContain(LESSON.step.question);
  const options = (label: string) => view.root.findAll(node => node.props.accessibilityLabel === label && node.props.accessibilityState?.disabled);
  expect(options('Chiều cao')[0].props.accessibilityState.selected).toBe(true);
  expect(options('Chu vi').length).toBeGreaterThan(0);
  expect(button('Bước trước').props.disabled).toBe(true);
  expect(input('Câu trả lời của em')).toBeUndefined();
  expect(view.root.findAllByProps({ testID: 'correct-answer-celebration' })).toHaveLength(0);
  act(() => button('Nghe giảng').props.onPress());
  expect(view.root.findByType(LessonListening).props.stepIndex).toBe(0);
  expect(view.root.findByType(LessonListening).props.step.title).toBe(checked.title);
  act(() => button('Đóng Nghe giảng').props.onPress());
  act(() => button('Hỏi bài').props.onPress());
  expect(view.root.findByType(LessonQuestion).props.stepIndex).toBe(0);
  act(() => button('Đóng Hỏi bài').props.onPress());
  act(() => button('Về bước đang học').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('11');
  expect(readText()).toContain('Xem lại diện tích và độ dài đáy.');
  expect(readText()).toContain('Em tính lại nhé.');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(3);
  expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
});

it('moves through several completed steps without losing the exact typed answer or current draft', async () => {
  const first = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5', unit: 'bút' } };
  const checked = { ...first.step, answer: '17' };
  const second = { ...first, revision: 1, stepIndex: 1, status: 'CORRECT', completed: [checked],
    step: { ...first.step, title: 'Bước hai', question: 'Em tính tiếp?', expression: '17+1' } };
  const third = { ...second, revision: 2, stepIndex: 2, completed: [checked, { ...second.step, answer: '18' }],
    step: { ...second.step, title: 'Bước ba', question: 'Câu hỏi chưa làm?', expression: '18+1' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(first);
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(second).mockResolvedValueOnce(third);
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  act(() => input('Câu trả lời của em').props.onChangeText('17.0'));
  await act(async () => button('Kiểm tra bước này').props.onPress());
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  act(() => input('Câu trả lời của em').props.onChangeText('18'));
  await act(async () => button('Kiểm tra bước này').props.onPress());
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  act(() => input('Câu trả lời của em').props.onChangeText('19'));
  act(() => button('Bước trước').props.onPress());
  expect(readText()).toContain(second.step.question);
  act(() => button('Bước trước').props.onPress());
  expect(readText()).toContain('17.0 bút');
  expect(readText()).not.toContain('Câu hỏi chưa làm?');
  act(() => button('Bước tiếp theo').props.onPress());
  expect(readText()).toContain(second.step.question);
  act(() => button('Bước tiếp theo').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('19');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
});

it('restores historical questions from the server and accepts only equivalent saved typed answers', async () => {
  const checked = { ...LESSON.step, choices: [], expression: '12+5', answer: '17' };
  const saved = { version: 1 as const, at: Date.now(), lessonId: 'resume-lesson', sessionId: LESSON.sessionId,
    revision: 2, stepIndex: 2, problemText: PROBLEM, workText: '', attempt: '99', completedAnswers: ['17.0', '999'] };
  const load = jest.spyOn(progressStore, 'loadLearningProgress').mockResolvedValue(saved);
  const save = jest.spyOn(progressStore, 'saveLearningProgress').mockResolvedValue(undefined);
  (TutorService.resumeLesson as jest.Mock).mockResolvedValue({ ...LESSON, revision: 2, stepIndex: 2,
    completed: [checked, { ...checked, question: 'Em tính lần hai?', answer: '18' }],
    step: { ...LESSON.step, choices: [], expression: '18+1' } });
  try {
    const auth = { user: { id: 'pupil-a' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
    await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
    act(() => button('Bước trước').props.onPress());
    expect(readText()).toContain('Em tính lần hai?'); expect(readText()).not.toContain('999');
    act(() => button('Bước trước').props.onPress()); expect(readText()).toContain('17.0');
    act(() => button('Về bước đang học').props.onPress()); expect(input('Câu trả lời của em').props.value).toBe('99');
    expect(TutorService.answerLesson).not.toHaveBeenCalled(); expect(TutorService.startLesson).not.toHaveBeenCalled();
  } finally { act(() => view.unmount()); load.mockRestore(); save.mockRestore(); }
});

it('allows review after completion without repeating completion actions or advancing the session', async () => {
  const done = { ...LESSON, revision: 3, stepIndex: 3, status: 'COMPLETE', step: null, conclusion: 'Đáp số: 138 cm².',
    completed: [0, 1, 2].map(index => ({ ...LESSON.step, title: `Bước ${index + 1}`, question: `Câu đã làm ${index + 1}?`, answer: 'Chiều cao' })) };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(done);
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  act(() => button('Bước trước').props.onPress());
  expect(readText()).toContain('Câu đã làm 3?');
  expect(button('Về trang chủ')).toBeUndefined();
  expect(button('Kiểm tra bước này')).toBeUndefined();
  act(() => button('Về bài giải').props.onPress());
  expect(readText()).toContain('Đáp số: 138 cm².'); expect(button('Về trang chủ')).toBeDefined();
  expect(TutorService.answerLesson).not.toHaveBeenCalled();
});

it.each([false, true])('keeps the checked numeric choice selected despite equivalent local input, reviewing=%s', async reviewing => {
  const checked = { ...LESSON.step, choices: ['0,5', '0,25'], answer: '0,5' };
  const saved = { version: 1 as const, at: Date.now(), lessonId: 'resume-choice', sessionId: LESSON.sessionId,
    revision: 1, stepIndex: 1, problemText: PROBLEM, workText: '', attempt: '1/2', completedAnswers: ['1/2'], reviewing };
  const load = jest.spyOn(progressStore, 'loadLearningProgress').mockResolvedValue(saved);
  const save = jest.spyOn(progressStore, 'saveLearningProgress').mockResolvedValue(undefined);
  (TutorService.resumeLesson as jest.Mock).mockResolvedValue({ ...LESSON, revision: 1, stepIndex: 1,
    completed: [checked], review: { question: checked.question, choices: checked.choices, studentAnswer: checked.answer } });
  try {
    const auth = { user: { id: 'pupil-a' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
    await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
    if (!reviewing) act(() => button('Bước trước').props.onPress());
    const selected = view.root.findAll(node => node.props.accessibilityLabel === '0,5' && node.props.accessibilityState?.selected);
    expect(selected.length).toBeGreaterThan(0);
    expect(readText()).toContain('Em đã chọn · Đúng');
    expect(TutorService.answerLesson).not.toHaveBeenCalled();
  } finally { act(() => view.unmount()); load.mockRestore(); save.mockRestore(); }
});

it('keeps completed history navigable when authentication expires without allowing another submission', async () => {
  const first = { ...LESSON.step, question: 'Câu đã làm đầu tiên?', answer: 'Chiều cao' };
  const second = { ...first, question: 'Câu đã làm thứ hai?' };
  (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, revision: 2, stepIndex: 2,
    completed: [first, second], step: { ...LESSON.step, choices: [], expression: '12+5' } });
  (TutorService.answerLesson as jest.Mock).mockRejectedValue({ response: { status: 401 } });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  act(() => input('Câu trả lời của em').props.onChangeText('17'));
  await act(async () => button('Kiểm tra bước này').props.onPress());
  act(() => button('Bước trước').props.onPress());
  act(() => button('Bước trước').props.onPress());
  expect(readText()).toContain(first.question);
  expect(button('Bước tiếp theo').props.disabled).toBe(false);
  act(() => button('Bước tiếp theo').props.onPress());
  expect(readText()).toContain(second.question);
  act(() => button('Về bước đang học').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('17');
  expect(button('Kiểm tra bước này').props.disabled).toBe(true);
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(1);
});

it('lets a pupil select one photographed task and confirms only that source', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'MULTIPLE', problemText: '', needsProblem: false, lines: [],
    questions: [{ label: 'Câu 1', problemText: 'Tính 1+1=?', uncertain: false }, { label: 'Câu 2', problemText: 'Tính 7+3=?', uncertain: false }] });
  await render(false);
  expect(readText()).toContain('Em muốn học câu nào?');
  expect(button('Học câu đã chọn').props.disabled).toBe(true);
  expect(TutorService.prepareLesson).not.toHaveBeenCalled();
  await act(async () => button('Câu 2').props.onPress());
  await act(async () => button('Học câu đã chọn').props.onPress());
  expect(readText()).toContain('Tính 7+3=?');
  expect(readText()).not.toContain('Tính 1+1=?');
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  await act(async () => button('Em đã kiểm tra đề bài và các số').props.onPress());
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect((TutorService.startLesson as jest.Mock).mock.calls.at(-1)[0]).toBe('Tính 7+3=?');
});

it('keeps source disagreement visible and waits for pupil confirmation before preparing it', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'MULTIPLE', problemText: '', needsProblem: false, lines: [],
    questions: [{ label: 'Câu cần kiểm tra', problemText: 'Tính 7+3=?', uncertain: true }] });
  const auth = { user: { id: 'pupil-a' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
  await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
  await act(async () => button('Câu cần kiểm tra').props.onPress());
  await act(async () => button('Học câu đã chọn').props.onPress());
  expect(readText()).toContain('Có chỗ cần kiểm tra lại với ảnh');
  expect(TutorService.prepareLesson).not.toHaveBeenCalled();
  await act(async () => button('Em đã kiểm tra đề bài và các số').props.onPress());
  expect(TutorService.prepareLesson).toHaveBeenCalledWith('Tính 7+3=?', '', expect.any(AbortSignal));
});

it('waits for the second hint before showing a standalone calculation', async () => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({problemText:'1+1=?'});
  const standalone = { ...LESSON, outline: ['Tính'], step: { ...LESSON.step, title: 'Tính', question: 'Em tính được bao nhiêu?', choices: [], expression: '', unit: '', answerFormat: 'INTEGER' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(standalone);
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(hintReply(standalone, 'Em đang gộp hai nhóm.'))
    .mockResolvedValueOnce(hintReply({ ...standalone, step: { ...standalone.step, expression: '1 + 1' } }, 'Em đang gộp hai nhóm.', 'Em tự cộng hai số nhé.'));
  await render(); await act(async()=>button('Bắt đầu từng bước').props.onPress());
  expect(view.root.findAllByType(LessonCalculation)).toHaveLength(0);
  expect(button('Nhập kết quả phân số')).toBeUndefined();
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  expect(view.root.findAllByType(LessonCalculation)).toHaveLength(0);
  await act(async () => button('Gợi ý sau').props.onPress());
  expect(view.root.findByType(LessonCalculation).props.expression).toBe('1 + 1');
  expect(button('Gợi ý sau')).toBeUndefined();
  expect(readText()).toContain('Làm xong, em kiểm tra lại kết quả nhé!');
});

it('keeps an older unverified hint response from displaying its worked answer', async () => {
  const legacy = { ...LESSON, status: 'HINT', revealedHints: null, feedback: 'Kết quả bằng sáu mươi.',
    step: { ...LESSON.step, choices: [], expression: '16 ÷ (4 ÷ 15)', explanation: 'Chia được 60 cây.' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(legacy);
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  expect(button('Gợi ý cách làm bước này')).toBeDefined();
  expect(view.root.findAllByType(LessonCalculation)).toHaveLength(0);
  expect(readText()).not.toMatch(/sáu mươi|60 cây/);
  expect(input('Câu trả lời của em')).toBeDefined();
  (TutorService.resumeLesson as jest.Mock).mockResolvedValue({ ...legacy, revealedHints: [], hintCount: 2,
    step: { ...legacy.step, expression: '', answerFormat: 'INTEGER', explanation: 'Em tìm cả vườn.' } });
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  expect(TutorService.resumeLesson).toHaveBeenCalledTimes(1);
  expect(readText()).not.toMatch(/sáu mươi|60 cây/);
  expect(readText()).toContain('Đã chuẩn bị gợi ý');
});

it('clears an expired-session notice after successfully starting a fresh lesson', async () => {
  const saved={version:1 as const,at:Date.now(),lessonId:'expired-test',sessionId:LESSON.sessionId,revision:0,stepIndex:0,
    problemText:PROBLEM,workText:'',attempt:''};
  const load=jest.spyOn(progressStore,'loadLearningProgress').mockResolvedValue(saved);
  (TutorService.resumeLesson as jest.Mock).mockRejectedValue(new Error('Expired session'));
  try {
    await render(false);expect(readText()).toContain('Em bắt đầu lại để mở phiên học mới nhé.');
    await act(async()=>button('Bắt đầu từng bước').props.onPress());
    beginSolving();
    expect(readText()).toContain(LESSON.step.question);
    expect(readText()).not.toContain('Em bắt đầu lại để mở phiên học mới nhé.');
  } finally {load.mockRestore();}
});

it('prepares Quiz from the confirmed text without waiting to start Tutor and invalidates it when editing', async () => {
  let completePreparation!: (value: unknown) => void;
  (quizApi.prepare as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { completePreparation = resolve; }));
  await render(false); expect(quizApi.prepare).not.toHaveBeenCalled();
  await act(async () => button('Em đã kiểm tra đề bài và các số').props.onPress());
  expect(quizApi.prepare).toHaveBeenCalledWith(expect.any(String), expect.any(Number), PROBLEM, true);
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  beginSolving();
  expect(readText()).toContain(LESSON.step.question);
  await act(async () => completePreparation({ status: 'READY' }));
  act(() => button('Chỉnh đề bài').props.onPress());
  expect((quizApi.prepare as jest.Mock).mock.calls.at(-1)!.slice(2)).toEqual(['', false]);
});

it('keeps unconfirmed source usable when optional background preparation fails', async () => {
  (TutorService.prepareLesson as jest.Mock).mockRejectedValue(new Error('private preparation failure'));
  const auth = { user: { id: 'pupil-a' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
  await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
  expect(TutorService.prepareLesson).toHaveBeenCalledWith(PROBLEM, '', expect.anything());
  expect(button('Bắt đầu từng bước').props.disabled).toBe(true);
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  expect(readText()).not.toContain('private preparation failure');
  act(() => button('Em đã kiểm tra đề bài và các số').props.onPress());
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  expect(readText()).toContain(LESSON.step.question);
});

it('keeps both checked questions in a multi-part reading summary', async () => {
  const first = 'Hỏi cần mua bao nhiêu viên gạch?';
  const second = 'Hỏi cần bao nhiêu tiền để lát nền?';
  const response = { ...LESSON, status: 'READY' as const, understandingSteps: 3 as const, stepIndex: 3, summary: null, completed:
    ['Nền nhà dài 8m.', first, second].map(answer => ({ kind: 'UNDERSTAND' as const, title: 'Hiểu đề',
      expression: '', unit: '', explanation: '', answer })) };
  await act(async () => { view = TestRenderer.create(<ProblemSummary lesson={response} compact />); });
  expect(readText()).toContain(first);
  expect(readText()).toContain(second);
});

it('shows lesson preparation by itself immediately, then replaces it with the ready lesson', async () => {
  let finish!: (value: typeof LESSON) => void;
  (TutorService.startLesson as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  const begin = button('Bắt đầu từng bước').props.onPress;
  act(() => begin());
  expect(view.root.findAllByProps({ testID: 'lesson-preparation-screen' }).length).toBeGreaterThan(0);
  expect(readText()).toContain('Chuẩn bị các bước học');
  expect(readText()).not.toContain(PROBLEM);
  expect(readText()).not.toContain('HỌC CÙNG MATHVISIONKID');
  expect(button('Chụp bài khác')).toBeUndefined();
  expect(button('Mở máy tính bỏ túi')).toBeUndefined();
  expect(button('Dừng chờ')).toBeDefined();
  await act(async () => begin());
  expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  await act(async () => finish(LESSON));
  expect(view.root.findAllByProps({ testID: 'lesson-preparation-screen' })).toHaveLength(0);
  beginSolving();
  expect(readText()).toContain(LESSON.step.question);
});

it('returns from preparation to the confirmed photo, ignores a late response, and allows another attempt', async () => {
  let finish!: (value: typeof LESSON) => void;
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'PROBLEM', problemText: PROBLEM, needsProblem: false, lines: [] });
  (TutorService.startLesson as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  const signal = (TutorService.startLesson as jest.Mock).mock.calls[0][3];
  act(() => button('Dừng chờ').props.onPress());
  expect(signal.aborted).toBe(true);
  expect(readText()).toContain(PROBLEM);
  expect(button('Em đã kiểm tra đề bài và các số').props['aria-checked']).toBe(true);
  expect(recognitionDraftStore.getDraft()?.croppedImageUri).toBe('file:///masked-crop.jpg');
  await act(async () => finish(LESSON));
  expect(readText()).not.toContain(LESSON.step.question);
  expect(button('Bắt đầu từng bước').props.disabled).toBe(false);
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  expect(readText()).toContain(LESSON.step.question);
  expect(TutorService.startLesson).toHaveBeenCalledTimes(2);
});

it('narrates only the current opened guidance and keeps the learner answer and hidden expression untouched', async () => {
  const current = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5',
    guidance: ['Dữ kiện của bước hiện tại.', 'Vì sao dùng phép cộng ở đây.'] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(current);
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(view.root.findAllByType(LessonNarration)).toHaveLength(0);
  beginSolving();
  act(() => button('Nghe giảng').props.onPress());
  const narration = view.root.findByType(LessonNarration);
  expect(narration.props.paragraphs).toEqual([...current.step.guidance, current.step.question]);
  expect(narration.props.paragraphs.join(' ')).not.toContain('12+5');
  expect(input('Câu trả lời của em').props.value).toBe('');
  expect(TutorService.answerLesson).not.toHaveBeenCalled();
});

it('asks a small maths response inside a hint without filling the lesson answer', async () => {
  const calculation = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5', question: 'Có tất cả bao nhiêu bút?', guidance: [] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(calculation);
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(hintReply(calculation, 'Em xác định hai nhóm bút.'))
    .mockResolvedValueOnce(hintReply(calculation, 'Em xác định hai nhóm bút.', 'Gộp hai nhóm bút lại nhé.'));
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  expect(readText()).not.toContain('Dấu + có nghĩa gì?');
  expect(button('Em muốn hiểu gợi ý rõ hơn')).toBeUndefined();
  await act(async () => button('Gợi ý sau').props.onPress());
  act(() => button('Em muốn hiểu gợi ý rõ hơn').props.onPress());
  expect(readText()).toContain('Dấu + có nghĩa gì?');
  act(() => button('Bớt một nhóm đi').props.onPress());
  expect(readText()).toContain('Đã chọn · Chưa đúng');
  act(() => button('Gộp các nhóm lại').props.onPress());
  expect(readText()).toContain('Đã chọn · Đúng');
  expect(input('Câu trả lời của em').props.value).toBe('');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
});

it('opens and closes the calculator without changing the lesson answer or requesting a hint', async () => {
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  const before = readText();
  act(() => button('Mở máy tính bỏ túi').props.onPress());
  act(() => input('Phép tính').props.onChangeText('17+5'));
  act(() => button('Tính kết quả').props.onPress());
  act(() => button('Đóng máy tính').props.onPress());
  expect(readText()).toBe(before);
  expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  expect(TutorService.answerLesson).not.toHaveBeenCalled();
});

it('returns home when a lesson is opened without navigation history', async () => {
  const replace = jest.fn();
  (useRouter as jest.Mock).mockReturnValue({ replace, back: jest.fn(), canGoBack: () => false });
  await render();
  act(() => button('Quay lại').props.onPress());
  expect(replace).toHaveBeenCalledWith('/');
});
const photo = (privacyConfirmed = true) => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
  recognitionDraftStore.setDraft({ rawUri: 'file:///original.jpg', uri: 'file:///masked-crop.jpg', croppedImageUri: 'file:///masked-crop.jpg',
    privacyImageUri: 'file:///masked.jpg', privacyConfirmed, mode: 'MATH_TUTOR', width: 500, height: 300, filename: 'photo.jpg', mimeType: 'image/jpeg' });
};

it('shows photo reading by itself, keeps the photo on cancel, and ignores the cancelled result', async () => {
  photo();
  let finish!: (value: object) => void;
  (TutorService.inspect as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  expect(view.root.findAllByProps({ testID: 'lesson-reading-screen' }).length).toBeGreaterThan(0);
  expect(readText()).toContain('Mình đang đọc bài của em');
  expect(readText()).not.toContain('HỌC CÙNG MATHVISIONKID');
  expect(button('Mở máy tính bỏ túi')).toBeUndefined();
  expect(button('Chụp bài khác')).toBeUndefined();
  const signal = (TutorService.inspect as jest.Mock).mock.calls[0][2];
  act(() => button('Dừng chờ, giữ ảnh').props.onPress());
  expect(signal.aborted).toBe(true);
  expect(recognitionDraftStore.getDraft()?.croppedImageUri).toBe('file:///masked-crop.jpg');
  expect(view.root.findAllByProps({ testID: 'lesson-reading-screen' })).toHaveLength(0);
  await act(async () => finish({ kind: 'PROBLEM', problemText: 'Cancelled reading', needsProblem: false, lines: [] }));
  expect(readText()).not.toContain('Cancelled reading');
  expect(button('Đọc lại ảnh')).toBeDefined();
  await act(async () => button('Đọc lại ảnh').props.onPress());
  expect(TutorService.inspect).toHaveBeenCalledTimes(2);
  expect(readText()).toContain('Cần thêm đề bài');
});

it('opens review from one full-page photo and never navigates to capture another solution', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ ...WORK, kind: 'MIXED', problemText: PROBLEM });
  await render();
  expect(readText()).toContain(WORK.lines[1].text);
  expect(TutorService.reviewWork).not.toHaveBeenCalled();
  expect(button('Bài đã làm').props.disabled).toBe(false);
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.inspect).toHaveBeenCalledTimes(1);
  expect(TutorService.reviewWork).toHaveBeenCalledTimes(1);
  expect(view.root.findByType(StudentWorkReview).props.imageUri).toBe('file:///masked-crop.jpg');
  expect((useRouter as jest.Mock).mock.results.at(-1)!.value.push).not.toHaveBeenCalled();
});

it('shows the photographed question unchanged and waits for confirmation when the readings disagree', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({
    ...WORK, kind: 'MIXED', problemText: PROBLEM, problemNeedsReview: true,
  });
  await render();
  expect(readText()).toContain(PROBLEM);
  expect(readText()).toContain('Em kiểm tra lại đề với ảnh');
  expect(readText()).not.toContain('[?]');
  expect(TutorService.reviewWork).not.toHaveBeenCalled();
  await act(async () => button('Bài đã làm').props.onPress());
  expect((TutorService.reviewWork as jest.Mock).mock.calls[0][0]).toEqual(expect.objectContaining({
    problemText: PROBLEM, problemConfirmed: true, workConfirmed: true,
  }));
});

it('keeps an unread photo after service failure and offers text entry without blaming the picture', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockRejectedValue({ response: { status: 503, data: { error: { code: 'TUTOR_CONFIGURATION' } } } });
  await render(false);
  expect(readText()).toContain('Chưa đọc được ảnh lúc này');
  expect(readText()).not.toContain('chưa chuẩn bị được hướng dẫn');
  expect(button('Nhập đề bằng chữ')).toBeDefined();
  expect(view.root.findAll(node => node.props.accessibilityLabel === 'Đọc lại ảnh' && typeof node.props.onPress === 'function')).toHaveLength(1);
  expect(recognitionDraftStore.getDraft()?.croppedImageUri).toBe('file:///masked-crop.jpg');
  act(() => button('Nhập đề bằng chữ').props.onPress());
  expect(input('Nội dung đề bài')).toBeDefined();
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  expect(TutorService.reviewWork).not.toHaveBeenCalled();
});

it.each([
  [503, 'TUTOR_TIMEOUT', 'Đọc ảnh lâu hơn dự kiến', 'Đọc lại ảnh'],
  [503, 'TUTOR_RATE_LIMITED', 'Đang có nhiều yêu cầu đọc ảnh', 'Đọc lại ảnh'],
  [413, 'IMAGE_TOO_LARGE', 'Ảnh hơi lớn', 'Chọn lại vùng bài toán'],
  [400, 'TUTOR_INPUT_INVALID', 'Mình chưa mở được ảnh này', 'Chọn lại vùng bài toán'],
])('shows the right photo recovery for %s / %s', async (status, code, message, action) => {
  jest.useFakeTimers();
  try {
    photo();
    (TutorService.inspect as jest.Mock).mockRejectedValue({ response: { status, data: { error: { code } } } });
    await render(false);
    if (code === 'TUTOR_TIMEOUT' || code === 'TUTOR_RATE_LIMITED') {
      await act(async () => jest.advanceTimersByTimeAsync(59_999));
      expect(readText()).not.toContain(message);
      expect(button('Đọc lại ảnh')).toBeUndefined();
      expect((TutorService.inspect as jest.Mock).mock.calls.length).toBeGreaterThan(2);
      await act(async () => jest.advanceTimersByTimeAsync(1));
    }
    expect(readText()).toContain(message);
    expect(button(action)).toBeDefined();
    if (action !== 'Đọc lại ảnh') expect(button('Đọc lại ảnh')).toBeUndefined();
    expect(recognitionDraftStore.getDraft()?.croppedImageUri).toBe('file:///masked-crop.jpg');
  } finally { jest.useRealTimers(); }
});

it.each([
  { response: { status: 503, data: { error: { code: 'TUTOR_TIMEOUT' } } } },
  { code: 'ERR_NETWORK' },
])('reads the same confirmed photo after an interrupted upload: %j', async firstFailure => {
  jest.useFakeTimers();
  try {
    photo();
    (TutorService.inspect as jest.Mock)
      .mockImplementationOnce(() => new Promise((_, reject) => setTimeout(() => reject(firstFailure), 35_000)))
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValue({ kind: 'PROBLEM', problemText: PROBLEM, needsProblem: false, lines: [] });
    await render(false);
    await act(async () => jest.advanceTimersByTimeAsync(35_000));
    expect(button('Đọc lại ảnh')).toBeUndefined();
    await act(async () => jest.advanceTimersByTimeAsync(4000));
    const [first, retry, last] = (TutorService.inspect as jest.Mock).mock.calls;
    expect(first.slice(0, 4)).toEqual(retry.slice(0, 4));
    expect(retry.slice(0, 4)).toEqual(last.slice(0, 4));
    expect(last[4]).toBeLessThan(retry[4]);
    expect(retry[4]).toBeLessThan(first[4]);
    expect(readText()).toContain(PROBLEM);
    expect(button('Đọc lại ảnh')).toBeUndefined();
    expect(button('Em đã kiểm tra đề bài và các số').props['aria-checked']).toBe(false);
  } finally { jest.useRealTimers(); }
});

it('offers to type the missing work if reading an added work photo fails', async () => {
  photo();
  recognitionDraftStore.updateDraft({ lessonContext: { purpose: 'ADD_WORK', problemText: PROBLEM } });
  (TutorService.inspect as jest.Mock).mockRejectedValue({ response: { status: 503, data: { error: { code: 'TUTOR_CONFIGURATION' } } } });
  await render(false);
  act(() => button('Nhập bài làm bằng chữ').props.onPress());
  expect(input('Nội dung bài làm')).toBeDefined();
  expect(button('Đọc lại ảnh')).toBeUndefined();
});

it('keeps source-bound work lines through adding the original problem photo', async () => {
  photo();
  const lines = WORK.lines.map((line, index) => ({ ...line, box: [50, 50 + index * 200, 950, 150 + index * 200] }));
  (TutorService.inspect as jest.Mock).mockResolvedValue({ ...WORK, lines });
  await render();
  act(() => button('Chụp thêm đề bài').props.onPress());
  const context = recognitionDraftStore.getDraft()!.lessonContext!;
  expect(context.workLines).toEqual(lines);
  act(() => view.unmount());
  photo();
  recognitionDraftStore.updateDraft({ lessonContext: context, croppedImageUri: 'file:///problem-masked-crop.jpg' });
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'PROBLEM', problemText: PROBLEM, needsProblem: false, lines: [] });
  await render();
  expect(view.root.findAllByType(StudentWorkReview)).toHaveLength(0);
  expect(TutorService.prepareLesson).not.toHaveBeenCalled();
  await act(async () => button('Bài đã làm').props.onPress());
  const review = view.root.findByType(StudentWorkReview);
  expect(review.props.lines).toEqual(lines);
  expect(review.props.imageUri).toBe('file:///masked-crop.jpg');
  expect(review.props.photoCurrent).toBe(true);
  expect(review.props.enabled).toBe(true);
  expect(TutorService.reviewWork).toHaveBeenCalledTimes(1);
  expect(button('Xem lại đề và bài làm')).toBeDefined();
  expect(button('Em đã kiểm tra đề bài và các số')).toBeUndefined();
  act(() => button('Xem lại đề và bài làm').props.onPress());
  expect(button('Bài đã làm')).toBeDefined();
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.reviewWork).toHaveBeenCalledTimes(1);
});

it('submits typed revisions immediately and invalidates image regions while keeping the review open', async () => {
  photo();
  const lines = WORK.lines.map((line, index) => ({ ...line, box: [50, 50 + index * 200, 950, 150 + index * 200] }));
  (TutorService.inspect as jest.Mock).mockResolvedValue({ ...WORK, kind: 'MIXED', problemText: PROBLEM, lines });
  await render();
  await act(async () => button('Bài đã làm').props.onPress());
  const revised = '90 × 2 : 15 = 13 (cm)';
  await act(async () => view.root.findByType(StudentWorkReview).props.onReviseWork(revised));
  expect(TutorService.reviewWork).toHaveBeenCalledTimes(2);
  expect((TutorService.reviewWork as jest.Mock).mock.calls[1][0]).toMatchObject({ workText: revised, workConfirmed: true });
  expect(button('Bài đã làm')).toBeUndefined();
  const review = view.root.findByType(StudentWorkReview);
  expect(review.props.workText).toBe(revised); expect(review.props.photoCurrent).toBe(false);
  expect(review.props.lines).toEqual([{ text: revised, box: null, uncertain: false }]);
  expect(review.props.imageUri).toBe('file:///masked-crop.jpg');
});

it('allows a pupil to photograph work during a lesson while keeping its confirmed original problem', async () => {
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  act(() => button('Xem thêm').props.onPress());
  act(() => button('Chụp bài em đã làm để nhận xét').props.onPress());
  const context = recognitionDraftStore.getDraft()!.lessonContext!;
  expect(context.purpose).toBe('ADD_WORK');
  expect(context.problemText).toBe(PROBLEM);
  expect(context.problemConfirmed).toBe(true);
});

it('shows the existing success celebration after reviewing the corrected photo against the retained problem', async () => {
  photo();
  recognitionDraftStore.updateDraft({ lessonContext: { purpose: 'ADD_WORK', problemText: PROBLEM,
    problemConfirmed: true, workConfirmed: true, workText: '90 × 2 : 15 = 13 (cm)',
    lessonId: 'recaptured-work-lesson', uncertainWork: false } });
  const corrected = WORK.lines.map(line => line.text).join('\n');
  (TutorService.inspect as jest.Mock).mockResolvedValue({ ...WORK, kind: 'MIXED', problemText: '[?] Đề đọc lại khác đề gốc' });
  (TutorService.reviewWork as jest.Mock).mockImplementation(async ({ sourceId }) => ({ sourceId,
    status: 'CORRECT', complete: true, praise: 'Em đã tính đúng.', summary: 'Bài đã hoàn thành.',
    nextAction: 'Em xem lại kết quả nhé.', alternative: '', rows: WORK.lines.map(({ text }, lineIndex) => ({
      sourceText: text, lineIndex, status: 'OK', feedback: 'Dòng này đã đúng.', hints: [],
    })) }));
  await render();
  expect(TutorService.reviewWork).not.toHaveBeenCalled();
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.reviewWork).toHaveBeenCalledWith(expect.objectContaining({
    problemText: PROBLEM, workText: corrected, problemConfirmed: true, workConfirmed: true,
  }), expect.any(AbortSignal));
  expect(view.root.findAllByProps({ testID: 'correct-answer-feedback' }).length).toBeGreaterThan(0);
  expect(button('Chụp lại bài em đã sửa')).toBeUndefined();
});

const division = { dividend: '17843', divisor: '3', quotient: '59947', rows: ['028', '014', '023', '02'] };
const divisionPhoto = () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'WORK', problemText: '', needsProblem: true,
    lines: [{ text: '17843 : 3', box: null, uncertain: true, division }] });
};

it('keeps the division editor and companion text when a photo has one division plus a note', async () => {
  divisionPhoto();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'WORK', problemText: '', needsProblem: true,
    lines: [{ text: '17843 : 3', box: null, uncertain: true, division },
      { text: 'Chữ ghi bên cạnh', box: null, uncertain: false }] });
  await render();
  expect(input('Thương em viết').props.value).toBe('59947');
  expect(readText()).toContain('Chữ ghi bên cạnh');
  act(() => input('Thương em viết').props.onChangeText('5947'));
  expect(input('Thương em viết').props.value).toBe('5947');
  expect(readText()).toContain('Chữ ghi bên cạnh');
});

it('reviews every long-division field before grading and lets the pupil repair a wrong quotient', async () => {
  divisionPhoto(); await render();
  expect(readText()).not.toContain('Cần thêm đề bài');
  expect(input('Thương em viết').props.value).toBe('59947');
  expect(input('Hàng 1').props.value).toBe('028');
  expect(input('Hàng 4 · Số dư cuối').props.value).toBe('02');
  expect(button('Kiểm tra phép chia').props.disabled).toBe(true);
  expect(TutorService.checkDivision).not.toHaveBeenCalled();
  (TutorService.checkDivision as jest.Mock).mockResolvedValue({ status: 'TRY_AGAIN', field: 'quotient', rowIndex: null, message: 'Em xem lại thương ở lượt 3.' });
  act(() => button('Em đã đối chiếu các số với ảnh').props.onPress());
  expect(button('Em đã đối chiếu các số với ảnh').props['aria-checked']).toBe(true);
  await act(async () => { await button('Kiểm tra phép chia').props.onPress(); });
  expect(TutorService.checkDivision).toHaveBeenCalledWith(division, true, expect.anything());
  expect(readText()).toContain('Em xem lại thương ở lượt 3.');
  act(() => input('Thương em viết').props.onChangeText('5947'));
  expect(readText()).not.toContain('Em xem lại thương ở lượt 3.');
  expect(button('Kiểm tra phép chia').props.disabled).toBe(true);
  (TutorService.checkDivision as jest.Mock).mockResolvedValue({ status: 'CORRECT', field: '', rowIndex: null, message: 'Các hàng đã đúng.' });
  act(() => button('Em đã kiểm tra phần vừa sửa').props.onPress());
  await act(async () => { await button('Kiểm tra phép chia').props.onPress(); });
  expect(TutorService.checkDivision).toHaveBeenLastCalledWith({ ...division, quotient: '5947' }, true, expect.anything());
  expect(readText()).toContain('Em làm đúng rồi!');
  expect(TutorService.startLesson).not.toHaveBeenCalled();
});

it('does not apply stale grading after editing a row and preserves inputs through failure', async () => {
  divisionPhoto(); await render();
  let finish!: (value: unknown) => void;
  (TutorService.checkDivision as jest.Mock).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  act(() => button('Em đã đối chiếu các số với ảnh').props.onPress());
  await act(async () => { button('Kiểm tra phép chia').props.onPress(); });
  const signal = (TutorService.checkDivision as jest.Mock).mock.calls[0][2];
  act(() => input('Hàng 1').props.onChangeText('029'));
  expect(signal.aborted).toBe(true);
  await act(async () => { finish({ status: 'CORRECT', field: '', rowIndex: null, message: 'Stale success' }); });
  expect(readText()).not.toContain('Stale success');
  expect(input('Hàng 1').props.value).toBe('029');
  (TutorService.checkDivision as jest.Mock).mockRejectedValue(new Error('connection'));
  act(() => button('Em đã đối chiếu các số với ảnh').props.onPress());
  await act(async () => { button('Kiểm tra phép chia').props.onPress(); });
  expect(readText()).toContain('Các số em đã sửa vẫn được giữ');
  expect(input('Hàng 1').props.value).toBe('029');
});

it('reveals division hints progressively without auto-filling and resets them on repair', async () => {
  divisionPhoto(); await render();
  const hints = ['Ở lượt 3, thử nhân 3 với một chữ số.', 'Chọn tích không lớn hơn 14.'];
  (TutorService.checkDivision as jest.Mock).mockResolvedValue({ status: 'TRY_AGAIN', field: 'quotient', rowIndex: null,
    message: 'Em xem lại lượt 3.', hints });
  act(() => button('Em đã đối chiếu các số với ảnh').props.onPress());
  await act(async () => { await button('Kiểm tra phép chia').props.onPress(); });
  expect(readText()).not.toContain(hints[0]);
  act(() => button('Gợi ý sửa bước này').props.onPress());
  expect(readText()).toContain(hints[0]);
  expect(readText()).not.toContain(hints[1]);
  act(() => button('Gợi ý rõ hơn').props.onPress());
  expect(readText()).toContain(hints[1]);
  expect(button('Gợi ý rõ hơn')).toBeUndefined();
  expect(TutorService.checkDivision).toHaveBeenCalledTimes(1);
  expect(input('Thương em viết').props.value).toBe('59947');
  expect(input('Hàng 1').props.value).toBe('028');
  act(() => input('Thương em viết').props.onChangeText('5947'));
  expect(readText()).not.toContain(hints[0]);
  expect(readText()).not.toContain(hints[1]);
  expect(button('Kiểm tra phép chia').props.disabled).toBe(true);
});

it('lets pupils add missing rows, blocks unread digits, and restores saved division fields', async () => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ workText: '87268 : 3\nThương đã viết: 2989\nCác hàng đã viết:\n27\n0026\n008\n01' });
  await render();
  expect(input('Thương em viết').props.value).toBe('2989');
  act(() => button('Thêm hàng bị thiếu').props.onPress());
  expect(input('Hàng 5 · Số dư cuối').props.value).toBe('');
  expect(button('Em đã đối chiếu các số với ảnh').props.disabled).toBe(true);
  act(() => input('Hàng 5 · Số dư cuối').props.onChangeText('[?]'));
  expect(button('Em đã đối chiếu các số với ảnh').props.disabled).toBe(true);
  act(() => input('Hàng 5 · Số dư cuối').props.onChangeText('01'));
  expect(button('Em đã đối chiếu các số với ảnh').props.disabled).toBe(false);
  act(() => button('Xóa hàng 4').props.onPress());
  expect(input('Hàng 4 · Số dư cuối').props.value).toBe('01');
  act(() => button('Thêm hàng sau hàng 1').props.onPress());
  expect(input('Hàng 2').props.value).toBe('');
  expect(input('Hàng 3').props.value).toBe('0026');
  expect(input('Hàng 5 · Số dư cuối').props.value).toBe('01');
  expect(TutorService.inspect).not.toHaveBeenCalled();
});

it.each(['web', 'android', 'ios'] as const)('offers recovery on %s without claiming an unreadable image is blurred', async os => {
  const platform = jest.replaceProperty(Platform, 'OS', os);
  try {
    photo();
    (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'UNREADABLE', problemText: '', lines: [], needsProblem: false });
    await render();
    expect(readText()).toContain('Chưa đọc được đề từ ảnh này');
    expect(readText()).not.toContain('Ảnh chưa đủ rõ');
    expect(button('Chọn lại vùng bài toán')).toBeDefined();
    expect(button('Nhập đề bằng chữ')).toBeDefined();
    act(() => button('Nhập đề bằng chữ').props.onPress());
    expect(input('Nội dung đề bài')).toBeDefined();
    expect(TutorService.startLesson).not.toHaveBeenCalled();
  } finally { platform.restore(); }
});

it('asks for a smaller crop without starting a lesson from an incomplete page', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'UNREADABLE', problemText: '', lines: [], needsProblem: false, needsCrop: true });
  await render();
  expect(readText()).toContain('Ảnh cần chọn vùng nhỏ hơn');
  expect(button('Bắt đầu từng bước')).toBeUndefined();
  act(() => button('Chọn lại vùng bài toán').props.onPress());
  expect((useRouter as jest.Mock).mock.results.at(-1)!.value.push).toHaveBeenCalledWith('/crop');
  expect(recognitionDraftStore.getDraft()?.privacyImageUri).toBe('file:///masked.jpg');
  expect(TutorService.startLesson).not.toHaveBeenCalled();
});

it('starts meaningful reasoning steps without displaying the answer key', async () => {
  await render();
  await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
  expect(TutorService.startLesson).toHaveBeenCalledWith(PROBLEM, '', expect.objectContaining({ problemConfirmed: true, workConfirmed: false, guidedUnderstanding: true,
    startWithReading: true, operationId: expect.any(String) }), expect.any(AbortSignal), expect.any(Number), expect.any(String));
  beginSolving();
  expect(readText()).toContain('Em tìm gì trước?');
  expect(readText()).not.toContain('138');
  expect(button('Xem bước tiếp')).toBeUndefined();
});

it('keeps a wrong response at the same reasoning step', async () => {
  await render();
  await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
  beginSolving();
  await act(async () => { await button('Chu vi').props.onPress(); });
  expect(TutorService.answerLesson).toHaveBeenCalledWith(LESSON, 'Chu vi', false, expect.anything());
  expect(readText()).toContain('Em thử chọn lại nhé.');
  expect(readText()).toContain('Em tìm gì trước?');
});

it('opens the confirmed source by default and can collapse without leaving the lesson', async () => {
  await render();
  await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
  expect(readText()).toContain(PROBLEM);
  expect(view.root.findAllByProps({ testID: 'lesson-problem-content' }).length).toBeGreaterThan(0);
  const toggle = button('Thu gọn đề bài');
  expect(toggle.props.accessibilityState.expanded).toBe(true);
  expect(view.root.findAllByProps({ nativeID: toggle.props['aria-controls'] }).length).toBeGreaterThan(0);
  act(() => toggle.props.onPress());
  expect(view.root.findAllByProps({ testID: 'lesson-problem-content' })).toHaveLength(0);
  expect(button('Mở đề bài').props.accessibilityState.expanded).toBe(false);
  act(() => button('Mở đề bài').props.onPress());
  expect(view.root.findAllByProps({ testID: 'lesson-problem-content' }).length).toBeGreaterThan(0);
  beginSolving();
  expect(readText()).toContain('Em tìm gì trước?');
  expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  expect(TutorService.answerLesson).not.toHaveBeenCalled();
  editProblem();
  expect(input('Nội dung đề bài').props.value).toBe(PROBLEM);
  expect(view.root.findAllByProps({ testID: 'lesson-problem-reference' })).toHaveLength(0);
});

it('removes duplicated question and calculator entries from more tools while retaining the header calculator', async () => {
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  act(() => button('Xem thêm').props.onPress());
  expect(button('Xem lại đề bài')).toBeUndefined();
  expect(button('Máy tính')).toBeUndefined();
  expect(button('Xem video bài này')).toBeUndefined();
  expect(button('Lưu bài để học tiếp')).toBeDefined();
  act(() => button('Đóng Em cần gì thêm?').props.onPress());
  expect(button('Mở máy tính bỏ túi')).toBeDefined();
  expect(button('Thu gọn đề bài')).toBeDefined();
});

it('uses a short numeric input and unit only after the server advances', async () => {
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...LESSON, status: 'CORRECT', stepIndex: 1, revision: 1,
    completed: [{ title: LESSON.step.title, expression: '', answer: 'Chiều cao', unit: '', explanation: LESSON.step.explanation }],
    step: { ...LESSON.step, title: 'Tìm chiều cao', question: 'Em tính chiều cao?', choices: [], expression: '90 × 2 ÷ 15', unit: 'cm' } });
  await render();
  await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
  expect(button('Thu gọn đề bài')).toBeDefined();
  beginSolving();
  await act(async () => { await button('Chiều cao').props.onPress(); });
  expect(readText()).not.toContain('Em tính chiều cao?');
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  expect(button('Thu gọn đề bài')).toBeDefined();
  expect(readText()).not.toContain('90 × 2 ÷ 15 = ?');
  expect(readText()).not.toContain('138');
  expect(input('Câu trả lời của em').props.keyboardType).toBe('decimal-pad');
});

it('keeps lesson tools responsive and shows checking feedback during a delayed choice request', async () => {
  let finish!: (result: unknown) => void;
  (TutorService.answerLesson as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Chiều cao').props.onPress());
  expect(readText()).toContain('Đang kiểm tra câu trả lời');
  expect(readText()).toContain('Đang kiểm tra đáp án này…');
  expect(view.root.findAllByProps({ accessibilityLabel: 'Đang kiểm tra đáp án đã chọn' }).length).toBeGreaterThan(0);
  expect(button('Chiều cao').props.accessibilityState.selected).toBe(true);
  expect(button('Chiều cao').props.disabled).toBe(true);
  for (const label of ['Nghe giảng', 'Hỏi bài', 'Xem thêm']) expect(button(label).props.disabled).toBe(false);
  act(() => button('Xem thêm').props.onPress());
  expect(button('Đóng Em cần gì thêm?')).toBeDefined();
  act(() => button('Đóng Em cần gì thêm?').props.onPress());
  await act(async () => finish({ ...LESSON, status: 'TRY_AGAIN', feedback: 'Em thử chọn lại nhé.' }));
  expect(readText()).not.toContain('Đang kiểm tra câu trả lời');
  expect(button('Chiều cao').props.disabled).toBe(false);
  expect(button('Chiều cao').props.accessibilityState.selected).toBe(true);
});

it.each([
  'Bài 6. Có (5)/(?) số cây là cây xoài. Hỏi có tất cả bao nhiêu cây?',
  'Tính: 4(3)/(5) - 2(1)/(4) = …',
  'Tính: 2(2)/(3) : 1(2)/(5) = …',
  'Cứ 1 m² thu hoạch được (6)/(5) thóc. Hỏi thu được bao nhiêu tạ thóc?',
  'Số thập phân lớn nhất nào được làm tròn đến 90? A. 89,9 B. 89,99 C. 90,1 D. 91,4',
])('asks for source clarification before background preparation or lesson start: %s', async problemText => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText });
  const auth = { user: { id: 'pupil-a' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
  await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
  expect(readText()).toContain('Cần làm rõ một chỗ trong đề');
  expect(TutorService.prepareLesson).not.toHaveBeenCalled();
  act(() => button('Em đã kiểm tra đề bài và các số').props.onPress());
  expect(button('Bắt đầu từng bước').props.disabled).toBe(true);
  expect(quizApi.prepare).not.toHaveBeenCalled();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  act(() => button('Chỉnh chỗ chưa rõ trong đề').props.onPress());
  expect(input('Nội dung đề bài').props.value).toBe(problemText);
});

it('changes an ambiguous mixed number only after explicit confirmation and asks to recheck the source', async () => {
  const original = 'Tính: 4(3)/(5) - 2(1)/(4) = …';
  const corrected = 'Tính: 4 (3)/(5) - 2 (1)/(4) = …';
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: original });
  await render();
  expect(button('Bắt đầu từng bước').props.disabled).toBe(true);
  act(() => button('Đúng, đây là các hỗn số').props.onPress());
  expect(button('Bắt đầu từng bước').props.disabled).toBe(true);
  expect(readText()).not.toContain('Cần làm rõ một chỗ trong đề');
  act(() => button('Em đã kiểm tra đề bài và các số').props.onPress());
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect((TutorService.startLesson as jest.Mock).mock.calls.at(-1)[0]).toBe(corrected);
});

it('shows hint activity at the action and releases it on failure without losing the selected answer', async () => {
  let rejectHint!: (error: Error) => void;
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Chu vi').props.onPress());
  (TutorService.answerLesson as jest.Mock).mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectHint = reject; }));
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  expect(readText()).toContain('Đang mở gợi ý…');
  expect(button('Gợi ý cách làm bước này').props.disabled).toBe(true);
  expect(button('Chu vi').props.accessibilityState.selected).toBe(true);
  await act(async () => rejectHint(new Error('Connection interrupted')));
  expect(readText()).not.toContain('Đang mở gợi ý…');
  expect(button('Gợi ý cách làm bước này').props.disabled).toBe(false);
  expect(button('Chu vi').props.accessibilityState.selected).toBe(true);
});

it('releases the answer controls and preserves the choice when checking fails', async () => {
  let fail!: (error: unknown) => void;
  (TutorService.answerLesson as jest.Mock).mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Chu vi').props.onPress());
  await act(async () => fail(new Error('Connection interrupted')));
  expect(button('Chu vi').props.disabled).toBe(false);
  expect(button('Chu vi').props.accessibilityState.selected).toBe(true);
  expect(readText()).not.toContain('Đang kiểm tra câu trả lời');
  await act(async () => button('Chiều cao').props.onPress());
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
});

it('checks every choice on the server and explains a wrong selection before a retry', async () => {
  (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, step: { ...LESSON.step, choiceChecks: [true, false] } });
  let finish!: (result: unknown) => void;
  (TutorService.answerLesson as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  act(() => button('Chu vi').props.onPress());
  expect(readText()).toContain('Đang kiểm tra đáp án này');
  expect(readText()).not.toContain('Em đã chọn · Đúng');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(1);
  await act(async () => finish({ ...LESSON, status: 'TRY_AGAIN', feedback: 'Chu vi đo đường bao; bài cần chiều cao vuông góc với đáy để tính diện tích.' }));
  expect(readText()).toContain('Chu vi đo đường bao');
  expect(button('Thử lại')).toBeDefined();
  expect(button('Tiếp tục bước tiếp theo')).toBeUndefined();
  act(() => button('Thử lại').props.onPress());
  expect(view.root.findAllByProps({ testID: 'incorrect-answer-feedback' })).toHaveLength(0);
  (TutorService.answerLesson as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  act(() => button('Chiều cao').props.onPress());
  expect(readText()).not.toContain('Em đã chọn · Đúng');
  expect(readText()).toContain('Đang kiểm tra đáp án này');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
  expect(button('Tiếp tục bước tiếp theo')).toBeUndefined();
  expect(button('Hỏi bài').props.disabled).toBe(false);
  await act(async () => finish({ ...LESSON, revision: 1, stepIndex: 1, status: 'CORRECT',
    completed: [{ title: 'Tìm điều còn thiếu', answer: 'Chiều cao', expression: '', explanation: '', unit: '' }],
    step: { ...LESSON.step, choices: ['Nhân', 'Chia'], choiceChecks: [false, true] } }));
  expect(button('Tiếp tục bước tiếp theo')).toBeDefined();
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  expect(readText()).not.toContain('Em đã chọn · Đúng');
  expect(view.root.findAllByProps({ testID: 'incorrect-answer-feedback' })).toHaveLength(0);
});

it('retains the selected choice after a failed request without claiming an unverified correct answer', async () => {
  (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, step: { ...LESSON.step, choiceChecks: [true, false] } });
  (TutorService.answerLesson as jest.Mock).mockRejectedValueOnce(new Error('Offline'));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Chiều cao').props.onPress());
  expect(readText()).not.toContain('Em đã chọn · Đúng');
  expect(readText()).toContain('Em vừa chọn');
  expect(button('Tiếp tục bước tiếp theo')).toBeUndefined();
  expect(button('Chiều cao').props.disabled).toBe(false);
  expect(button('Chu vi').props.disabled).toBe(false);
  expect(readText()).not.toContain('Đang lưu tiến độ…');
});

it('reconciles a preview with an authoritative response instead of retaining a contradicted correct state', async () => {
  (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, step: { ...LESSON.step, choiceChecks: [true, false] } });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Chiều cao').props.onPress());
  expect(readText()).not.toContain('Em đã chọn · Đúng');
  expect(readText()).toContain('Em vừa chọn · Chưa đúng');
  expect(button('Tiếp tục bước tiếp theo')).toBeUndefined();
});

it('ignores a second tap before the checking state renders without changing the submitted selection', async () => {
  let finish!: (result: unknown) => void;
  (TutorService.answerLesson as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  const first = button('Chiều cao').props.onPress, second = button('Chu vi').props.onPress;
  await act(async () => { first(); second(); });
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(1);
  expect(button('Chiều cao').props.accessibilityState.selected).toBe(true);
  expect(button('Chu vi').props.accessibilityState.selected).toBe(false);
  await act(async () => finish({ ...LESSON, status: 'TRY_AGAIN', feedback: 'Em thử chọn lại nhé.' }));
});

it('keeps both choices and the pupil selection after wrong and correct answers until manual continue', async () => {
  const correctChoice = LESSON.step.choices[0], wrongChoice = LESSON.step.choices[1];
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce({ ...LESSON, revision: 1, status: 'TRY_AGAIN', feedback: 'Em chọn lại nhé.' })
    .mockResolvedValueOnce({ ...LESSON, revision: 2, status: 'CORRECT', stepIndex: 1, feedback: 'Đúng rồi!',
      completed: [{ ...LESSON.step, answer: correctChoice }], step: { ...LESSON.step, question: 'Câu hỏi tiếp theo?' } });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button(wrongChoice).props.onPress());
  expect(button(wrongChoice).props.accessibilityState.selected).toBe(true);
  expect(button(wrongChoice).props.disabled).toBe(false);
  expect(button(correctChoice).props.disabled).toBe(false);
  expect(readText()).toContain('Chưa đúng');
  await act(async () => button(correctChoice).props.onPress());
  expect(readText()).toContain(LESSON.step.question);
  expect(readText()).not.toContain('Câu hỏi tiếp theo?');
  expect(view.root.findAll(node => node.props.accessibilityLabel === correctChoice && node.props.accessibilityRole === 'button')[0].props.accessibilityState).toEqual({ selected: true, disabled: true });
  expect(view.root.findAll(node => node.props.accessibilityLabel === wrongChoice && node.props.accessibilityRole === 'button')[0].props.accessibilityState).toEqual({ selected: false, disabled: true });
  expect(view.root.findAll(node => node.props.accessibilityLabel === correctChoice && node.props.accessibilityRole === 'button')[0].props['aria-pressed']).toBe(true);
  expect(view.root.findAll(node => node.props.accessibilityLabel === wrongChoice && node.props.accessibilityRole === 'button')[0].props['aria-pressed']).toBe(false);
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  expect(readText()).toContain('Câu hỏi tiếp theo?');
  expect(button(correctChoice).props.accessibilityState.selected).toBe(false);
});

it('keeps the exact typed answer in the checked step instead of replacing it with the canonical result', async () => {
  const first = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5', unit: 'bút' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(first);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...first, revision: 1, status: 'CORRECT', stepIndex: 1,
    completed: [{ ...first.step, answer: '17', solutionSentence: 'Số bút là:' }] });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  act(() => input('Câu trả lời của em').props.onChangeText('17,0'));
  await act(async () => button('Kiểm tra bước này').props.onPress());
  expect(readText()).toContain('17,0 bút');
  expect(view.root.findAllByProps({ testID: 'checked-student-answer' }).length).toBeGreaterThan(0);
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('');
});

it('reveals the operation after the second hint and pauses on the checked classroom solution', async () => {
  const first = { ...LESSON, outline: ['Tìm phần hai nhóm', 'Tìm phần còn lại'], step: { ...LESSON.step,
    title: 'Tìm phần hai nhóm', solutionSentence: 'Phân số chỉ số cây táo và xoài là:',
    explanation: 'Cần biết phần hai nhóm để tìm phần còn lại.', question: 'Hai nhóm chiếm mấy phần?',
    choices: [], expression: '1/3 + 2/5', unit: 'số cây' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(first);
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(hintReply(first, 'Đọc lại các phần đã biết.'))
    .mockResolvedValueOnce(hintReply(first, 'Đọc lại các phần đã biết.', 'Đổi về các phần cùng cỡ.'))
    .mockResolvedValueOnce({ ...first, revision: 1, stepIndex: 1, status: 'CORRECT', feedback: 'Đã đúng.',
      completed: [{ ...first.step, answer: '11/15', calculationDetails: ['5/15 + 6/15 = 11/15'] }],
      step: { ...first.step, title: 'Tìm phần còn lại', question: 'Còn lại mấy phần?', expression: '1 − 11/15' } });
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  expect(readText()).toContain(first.step.explanation);
  expect(view.root.findAllByType(LessonCalculation)).toHaveLength(0);
  expect(input('Tử số câu trả lời')).toBeDefined();
  act(() => input('Tử số câu trả lời').props.onChangeText('11'));
  act(() => input('Mẫu số câu trả lời').props.onChangeText('15'));
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  expect(view.root.findAllByType(LessonCalculation)).toHaveLength(0);
  await act(async () => button('Gợi ý sau').props.onPress());
  expect(input('Tử số câu trả lời').props.value).toBe('11');
  expect(input('Mẫu số câu trả lời').props.value).toBe('15');
  expect(view.root.findAllByProps({ accessibilityLabel: '1 phần 3 + 2 phần 5 = ?' }).length).toBeGreaterThan(0);
  expect(readText()).toContain('Đổi về các phần cùng cỡ.');
  expect(readText()).not.toContain(first.step.explanation);
  await act(async () => button('Kiểm tra bước này').props.onPress());
  expect(readText()).toContain('Viết vào bài giải');
  expect(readText()).not.toContain('Còn lại mấy phần?');
  const calls = (TutorService.answerLesson as jest.Mock).mock.calls.length;
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  expect(view.root.findAllByType(LessonCalculation)).toHaveLength(0);
  expect(readText()).toContain('Còn lại mấy phần?');
  expect(readText()).not.toContain('Viết vào bài giải');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(calls);
});

it('opens the richer explanation on demand without changing the pupil answer', async () => {
  const items = ['Hiểu các nhóm cây trong đề.', 'Chia lại thành các phần bằng nhau.', 'Cộng số phần của hai nhóm.'];
  const first = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5', guidance: items } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(first);
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(readText()).not.toContain(items[0]);
  beginSolving();
  act(() => input('Câu trả lời của em').props.onChangeText('22'));
  act(() => button('Nghe giảng').props.onPress());
  act(() => button('Đọc lời giảng chi tiết').props.onPress());
  items.forEach(item => expect(readText()).toContain(item));
  act(() => button('Đóng Nghe giảng').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('22');
  expect(readText()).not.toContain(items[0]);
  expect(TutorService.answerLesson).not.toHaveBeenCalled();
});

it('assembles checked solution sentences and an answer only after all steps are complete', async () => {
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...LESSON, status: 'COMPLETE', step: null, stepIndex: 1,
    conclusion: 'Đáp số: 60 cây.', completed: [{ title: 'Tìm cả vườn', solutionSentence: 'Số cây trong vườn là:',
      expression: '16 ÷ (4/15)', answer: '60', unit: 'cây', explanation: 'Tìm một phần rồi gộp cả vườn.', calculationDetails: [] }] });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(readText()).not.toContain('Đáp số');
  beginSolving();
  await act(async () => button('Chiều cao').props.onPress());
  expect(view.root.findAllByProps({ testID: 'correct-answer-feedback' }).length).toBeGreaterThan(0);
  expect(readText()).not.toContain('Đáp số: 60 cây.');
  expect(button('Về trang chủ')).toBeUndefined();
  expect(button('Thử sức với Quiz')).toBeUndefined();
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(1);
  await act(async () => button('Xem bài giải').props.onPress());
  expect(readText()).toContain('Bài giải');
  expect(readText()).toContain('Số cây trong vườn là:');
  expect(readText()).toContain('Đáp số: 60 cây.');
  expect(readText()).not.toContain('Tìm một phần rồi gộp cả vườn.');
  act(() => button('Xem chi tiết: Tìm cả vườn').props.onPress());
  expect(readText()).toContain('Tìm một phần rồi gộp cả vườn.');
  expect(readText()).not.toContain('Nhìn lại cách giải');
  expect(button('Nghe giảng')).toBeDefined();
  // A missing/unsupported practice suggestion must not remove the completion exits.
  expect(button('Về trang chủ')).toBeDefined();
  expect(button('Làm bài khác')).toBeUndefined();
  expect(quizApi.fromLearning).toHaveBeenCalledWith('LESSON', LESSON.sessionId, expect.any(AbortSignal));
  expect(readText()).not.toContain('Sao đang chuẩn bị một câu luyện tập');
  expect(button('Thử sức với Quiz')).toBeUndefined();
  expect(button('Thử lại Quiz')).toBeDefined();
});

it('keeps the unchanged lesson tools outside the scrolling work area', async () => {
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  const area = view.root.findAllByProps({ testID: 'lesson-working-area' })[0];
  const tools = view.root.findAllByProps({ testID: 'lesson-fixed-tools' })[0];
  expect(area.findAll(node => ['Nghe giảng', 'Hỏi bài', 'Xem thêm'].includes(node.props.accessibilityLabel))).toHaveLength(0);
  for (const label of ['Nghe giảng', 'Hỏi bài', 'Xem thêm']) {
    expect(tools.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function').length).toBeGreaterThan(0);
  }
});

it('offers a working web recovery sheet when no written solution was supplied', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  try {
    await render();
    act(() => button('Bài đã làm').props.onPress());
    expect(button('Chụp thêm bài làm')).toBeDefined();
    act(() => button('Nhập bài làm bằng chữ').props.onPress());
    expect(input('Nội dung bài làm')).toBeDefined();
    expect(button('Đóng Thêm bài em đã làm')).toBeUndefined();
    expect(TutorService.startLesson).not.toHaveBeenCalled();
  } finally {
    platform.restore();
  }
});

it('converts compatible answer modes exactly and recovers a repeating fraction draft', async () => {
  (TutorService.startLesson as jest.Mock).mockResolvedValue({ ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5' } });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  act(() => input('Câu trả lời của em').props.onChangeText('2'));
  act(() => button('Nhập kết quả phân số').props.onPress());
  expect(input('Tử số câu trả lời').props.value).toBe('2');
  expect(input('Mẫu số câu trả lời').props.value).toBe('1');
  act(() => input('Tử số câu trả lời').props.onChangeText('1'));
  act(() => input('Mẫu số câu trả lời').props.onChangeText('3'));
  act(() => button('Nhập số thường').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('2');
  act(() => button('Nhập kết quả phân số').props.onPress());
  expect(input('Tử số câu trả lời').props.value).toBe('1');
  expect(input('Mẫu số câu trả lời').props.value).toBe('3');
  act(() => input('Mẫu số câu trả lời').props.onChangeText('8'));
  act(() => button('Nhập số thường').props.onPress());
  expect(input('Câu trả lời của em').props.value).toBe('0,125');
});

it('pages through already-opened hints without another server request', async () => {
  (TutorService.answerLesson as jest.Mock)
    .mockResolvedValueOnce(hintReply(LESSON, 'Gợi ý thứ nhất.'))
    .mockResolvedValueOnce(hintReply(LESSON, 'Gợi ý thứ nhất.', 'Gợi ý thứ hai.'));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  await act(async () => button('Gợi ý sau').props.onPress());
  expect(readText()).toContain('Gợi ý thứ hai.');
  expect(readText()).not.toContain('Gợi ý thứ nhất.');
  act(() => button('Gợi ý trước').props.onPress());
  expect(readText()).toContain('Gợi ý thứ nhất.');
  expect(readText()).not.toContain('Gợi ý thứ hai.');
  act(() => button('Gợi ý sau').props.onPress());
  expect(readText()).toContain('Gợi ý thứ hai.');
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
});

it('never uploads before privacy review', async () => {
  photo(false); await render();
  expect(TutorService.inspect).not.toHaveBeenCalled();
  act(() => button('Kiểm tra thông tin cá nhân trên ảnh').props.onPress());
  expect((useRouter as jest.Mock).mock.results.at(-1)!.value.replace).toHaveBeenCalledWith('/privacy');
});

it('offers progressive help for a concept step without clearing the pupil answer', async () => {
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(hintReply(LESSON, 'Tìm chiều cao trong hình.'))
    .mockResolvedValueOnce(hintReply(LESSON, 'Tìm chiều cao trong hình.', 'Kẻ đường vuông góc với đáy.'));
  await render();
  await act(async () => { button('Bắt đầu từng bước').props.onPress(); });
  beginSolving();
  await act(async () => { button('Gợi ý cách làm bước này').props.onPress(); });
  expect(TutorService.answerLesson).toHaveBeenCalledWith(LESSON, '', true, expect.anything());
  await act(async () => { button('Gợi ý sau').props.onPress(); });
  expect(readText()).toContain('Kẻ đường vuông góc');
  expect(readText()).toContain('Em tìm gì trước?');
});

it('allows numerator and denominator input, keeps fraction source, and clears stale wrong feedback on editing', async () => {
  const fraction = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '1 − 1/3 − 2/5', unit: 'phần' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(fraction);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...fraction, status: 'TRY_AGAIN', feedback: 'Em kiểm tra lại nhé.' });
  await render();
  await act(async () => { button('Bắt đầu từng bước').props.onPress(); });
  beginSolving();
  act(() => input('Tử số câu trả lời').props.onChangeText('4'));
  expect(button('Kiểm tra bước này').props.disabled).toBe(true);
  act(() => input('Mẫu số câu trả lời').props.onChangeText('15'));
  await act(async () => { button('Kiểm tra bước này').props.onPress(); });
  expect(TutorService.answerLesson).toHaveBeenCalledWith(fraction, '4/15', false, expect.anything());
  expect(readText()).toContain('Em kiểm tra lại nhé.');
  act(() => input('Tử số câu trả lời').props.onChangeText('8'));
  expect(readText()).not.toContain('Em kiểm tra lại nhé.');
  expect(input('Mẫu số câu trả lời').props.value).toBe('15');
});

it('collapses native hints without losing the expression or a fraction draft and hides tools while the keyboard is open', async () => {
  const fraction = { ...LESSON, outline: ['Tìm phần còn lại', 'Tìm tất cả'],
    step: { ...LESSON.step, choices: [], expression: '1-(1/3+2/5)', question: 'Phần còn lại bằng bao nhiêu?', unit: 'phần' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(fraction);
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(hintReply(fraction, 'Cả vườn là một đơn vị.'))
    .mockResolvedValueOnce(hintReply(fraction, 'Cả vườn là một đơn vị.', 'Quy đồng để trừ các phần đã biết.'));
  const keyboardListeners: Record<string, () => void> = {};
  const keyboardSpy = jest.spyOn(require('react-native').Keyboard, 'addListener').mockImplementation(((event: string, callback: () => void) => {
    keyboardListeners[event] = callback;
    return { remove: jest.fn() };
  }) as any);
  try {
    await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
    beginSolving();
    act(() => input('Tử số câu trả lời').props.onChangeText('8'));
    act(() => input('Mẫu số câu trả lời').props.onChangeText('0'));
    expect(readText()).toContain('Mẫu số phải khác 0');
    expect(button('Kiểm tra bước này').props.disabled).toBe(true);
    act(() => input('Mẫu số câu trả lời').props.onChangeText('30'));
    await act(async () => button('Gợi ý cách làm bước này').props.onPress());
    await act(async () => button('Gợi ý sau').props.onPress());
    expect(view.root.findByType(LessonCalculation).props.expression).toBe(fraction.step.expression);
    act(() => button('Thu gọn gợi ý').props.onPress());
    expect(view.root.findAllByProps({ testID: 'lesson-hint-panel' })).toHaveLength(0);
    expect(input('Tử số câu trả lời').props.value).toBe('8');
    expect(input('Mẫu số câu trả lời').props.value).toBe('30');
    act(() => keyboardListeners.keyboardDidShow());
    expect(view.root.findAllByProps({ testID: 'lesson-fixed-tools' })).toHaveLength(0);
    expect(button('Kiểm tra bước này')).toBeDefined();
    act(() => keyboardListeners.keyboardDidHide());
    expect(view.root.findAllByProps({ testID: 'lesson-fixed-tools' }).length).toBeGreaterThan(0);
  } finally { keyboardSpy.mockRestore(); }
});

it.each([['1 ÷ 3', '1', '3'], ['1 − 5', '-4', '1']])('accepts an exact signed fraction for an ordinary calculation: %s', async (expression, numerator, denominator) => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: expression });
  const lesson = { ...LESSON, step: { ...LESSON.step, choices: [], expression, unit: '' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(lesson);
  await render();
  await act(async () => { button('Bắt đầu từng bước').props.onPress(); });
  act(() => button('Nhập kết quả phân số').props.onPress());
  act(() => input('Tử số câu trả lời').props.onChangeText(numerator));
  act(() => input('Mẫu số câu trả lời').props.onChangeText('0'));
  expect(button('Kiểm tra bước này').props.disabled).toBe(true);
  act(() => input('Mẫu số câu trả lời').props.onChangeText(denominator));
  await act(async () => { button('Kiểm tra bước này').props.onPress(); });
  expect(TutorService.answerLesson).toHaveBeenCalledWith(lesson, `${numerator}/${denominator}`, false, expect.anything());
});

it('requires a problem and preserves the work when taking its companion photo', async () => {
  photo(); await render();
  expect(button('Cùng hiểu và đối chiếu bài')).toBeUndefined();
  act(() => button('Chụp thêm đề bài').props.onPress());
  const context = recognitionDraftStore.getDraft()?.lessonContext;
  expect(context?.purpose).toBe('ADD_PROBLEM');
  expect(context?.workText).toContain('90 × 2 : 15');
  expect(context?.workImageUri).toBe('file:///masked-crop.jpg');
  expect((useRouter as jest.Mock).mock.results.at(-1)!.value.push).toHaveBeenCalledWith({ pathname: '/camera', params: { mode: 'MATH_TUTOR' } });
});

it('combines the second privacy-approved problem photo with the first work', async () => {
  photo();
  recognitionDraftStore.updateDraft({ lessonContext: { purpose: 'ADD_PROBLEM', problemText: '', workText: '90 × 2 : 15 = 12 (cm)',
    workImageUri: 'file:///previous-masked.jpg', lessonId: 'lesson_existing', uncertainWork: false } });
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'PROBLEM', problemText: PROBLEM, lines: [], needsProblem: false });
  await render();
  act(() => button('Đối chiếu đề bài').props.onPress());
  expect(readText()).toContain(PROBLEM);
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  expect(TutorService.reviewWork).toHaveBeenCalledWith(expect.objectContaining({ problemText: PROBLEM, workText: '90 × 2 : 15 = 12 (cm)', problemConfirmed: true, workConfirmed: true }), expect.any(AbortSignal));
  act(() => button('Xem lại đề và bài làm').props.onPress());
  act(() => button('Đối chiếu bài làm').props.onPress());
  expect(view.root.findAll(node => node.props.accessibilityLabel === 'Ảnh bài em đã làm')[0].props.source.uri).toBe('file:///previous-masked.jpg');
});

it('does not treat another work photo as the missing original problem', async () => {
  photo();
  recognitionDraftStore.updateDraft({ lessonContext: { purpose: 'ADD_PROBLEM', problemText: '', workText: '90 × 2 : 15 = 12 (cm)',
    lessonId: 'lesson_existing', uncertainWork: false } });
  await render();
  expect(readText()).toContain('Ảnh này chưa có đề bài');
  expect(button('Cùng hiểu và đối chiếu bài')).toBeUndefined();
});

it('allows a manually supplied original question without losing work', async () => {
  photo(); await render();
  act(() => button('Nhập đề bài').props.onPress());
  act(() => input('Nội dung đề bài').props.onChangeText(PROBLEM));
  act(() => button('Dùng nội dung này').props.onPress());
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  expect(TutorService.reviewWork).toHaveBeenCalledWith(expect.objectContaining({ problemText: PROBLEM, workText: WORK.lines.map(row => row.text).join('\n'), problemConfirmed: true, workConfirmed: true }), expect.any(AbortSignal));
});

it('offers recropping for several exercises', async () => {
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'MULTIPLE', problemText: '', lines: [], needsProblem: false });
  photo(); await render();
  expect(readText()).toContain('Ảnh có nhiều bài toán');
  act(() => button('Chọn lại vùng bài toán').props.onPress());
  expect((useRouter as jest.Mock).mock.results.at(-1)!.value.push).toHaveBeenCalledWith('/crop');
});

it('shows a retry without exposing service errors', async () => {
  jest.useFakeTimers();
  try {
    (TutorService.inspect as jest.Mock).mockRejectedValue({ response: { status: 503, data: { message: 'provider secret' } } });
    photo(); await render(false);
    await act(async () => jest.advanceTimersByTimeAsync(59_999));
    expect(button('Đọc lại ảnh')).toBeUndefined();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(readText()).toContain('Ảnh của em vẫn được giữ');
    expect(readText()).not.toContain('provider secret');
    expect(button('Đọc lại ảnh')).toBeDefined();
  } finally { jest.useRealTimers(); }
});

it.each(['web', 'android', 'ios'] as const)('identifies the uncertain answer and waits for confirmation on %s', async os => {
  const platform = jest.replaceProperty(Platform, 'OS', os);
  try {
    photo();
    const lines = [{ text: '38 + 47 = 85', box: [100, 200, 800, 300], uncertain: false },
      { text: 'Đáp số: 86 bút.', box: [100, 350, 800, 450], uncertain: true }];
    (TutorService.inspect as jest.Mock).mockResolvedValue({ ...WORK, kind: 'MIXED',
      problemText: 'Mai có 38 bút rồi được thêm 47 bút. Hỏi Mai có tất cả bao nhiêu bút?', lines });
    await render();
    expect(readText()).toContain('Em đối chiếu với ảnh các dòng cần xác nhận: 2.');
    expect(readText()).toContain('Đáp số: 86 bút.');
    expect(TutorService.reviewWork).not.toHaveBeenCalled();
    expect(TutorService.startLesson).not.toHaveBeenCalled();
    await act(async () => button('Em đã đối chiếu · Xem nhận xét').props.onPress());
    expect(TutorService.reviewWork).toHaveBeenCalledTimes(1);
    expect(TutorService.reviewWork).toHaveBeenCalledWith(expect.objectContaining({ problemConfirmed: true, workConfirmed: true,
      workText: lines.map(line => line.text).join('\n') }), expect.any(AbortSignal));
  } finally { platform.restore(); }
});

it('blocks even confident photo text until the pupil confirms and invalidates confirmation on editing', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ ...WORK, kind: 'MIXED', problemText: PROBLEM });
  await render(false);
  expect(button('Bài đã làm')).toBeDefined();
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  expect(TutorService.reviewWork).not.toHaveBeenCalled();
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.reviewWork).toHaveBeenCalledWith(expect.objectContaining({ problemConfirmed: true, workConfirmed: true }), expect.any(AbortSignal));
  act(() => button('Xem lại đề và bài làm').props.onPress());
  act(() => button('Đối chiếu đề bài').props.onPress());
  editProblem();
  act(() => input('Nội dung đề bài').props.onChangeText(PROBLEM.replace('90', '[?]')));
  act(() => button('Dùng nội dung này').props.onPress());
  expect(button('Bài đã làm').props.disabled).toBe(true);
  expect(button('Cùng hiểu và đối chiếu bài')).toBeUndefined();
});

it('keeps a disputed original question for editing and cannot start until the pupil repairs it', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'PROBLEM', problemText: '[?] ' + PROBLEM, needsProblem: false, lines: [] });
  await render(false);
  expect(readText()).not.toContain('Cần thêm đề bài');
  expect(button('Em đã kiểm tra đề bài và các số').props.disabled).toBe(true);
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  editProblem();
  expect(input('Nội dung đề bài').props.value).toBe('[?] ' + PROBLEM);
  act(() => input('Nội dung đề bài').props.onChangeText(PROBLEM));
  act(() => button('Dùng nội dung này').props.onPress());
  expect(button('Em đã kiểm tra đề bài và các số').props['aria-checked']).toBe(true);
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(TutorService.startLesson).toHaveBeenCalledWith(PROBLEM, '', expect.objectContaining({ problemConfirmed: true, workConfirmed: false, guidedUnderstanding: true,
    startWithReading: true, operationId: expect.any(String) }), expect.any(AbortSignal), expect.any(Number), expect.any(String));
});

it('preserves a wrong written value and uses work only after explicit source review', async () => {
  photo();
  (TutorService.inspect as jest.Mock).mockResolvedValue({ kind: 'MIXED', problemText: PROBLEM, needsProblem: false,
    lines: [{ text: '4(3x - 5) + 15 = 11', box: null, uncertain: false }] });
  await render();
  expect(readText()).toContain('4(3x - 5) + 15 = 11');
  act(() => button('Chỉnh chỗ chưa đọc đúng').props.onPress());
  act(() => input('Nội dung bài làm').props.onChangeText('4(2x - 5) + 15 = 11'));
  act(() => button('Dùng nội dung này').props.onPress());
  await act(async () => button('Bài đã làm').props.onPress());
  expect(TutorService.startLesson).not.toHaveBeenCalled();
  expect(TutorService.reviewWork).toHaveBeenCalledWith(expect.objectContaining({ problemText: PROBLEM, workText: '4(2x - 5) + 15 = 11',
    problemConfirmed: true, workConfirmed: true }), expect.any(AbortSignal));
});

it('shows the explanation before the pupil answers, rather than a generic extra hint', async () => {
  await render();
  await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
  beginSolving();
  expect(readText()).toContain('Cần hai đáy và chiều cao.');
  expect(readText()).toContain(LESSON.step.question);
  expect(readText()).not.toContain('HỌC CÙNG MATHVISIONKID');
});

it('distinguishes lesson generation failure from a network error and offers a concrete retry', async () => {
  jest.useFakeTimers();
  try {
    (TutorService.startLesson as jest.Mock).mockRejectedValue({ response: { status: 503, data: { message: 'provider secret' } } });
    await render();
    await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
    await act(async () => jest.advanceTimersByTimeAsync(60000));
    expect(readText()).toContain('Mình chưa chuẩn bị được hướng dẫn lúc này.');
    expect(readText()).not.toContain('em kiểm tra đề đầy đủ');
    expect(readText()).not.toContain('Chưa kết nối được');
    expect(readText()).not.toContain('provider secret');
    expect(view.root.findAllByProps({ testID: 'lesson-preparation-screen' })).toHaveLength(0);
    expect(readText()).toContain(PROBLEM);
    expect(button('Bắt đầu lại bài học')).toBeDefined();
    expect(button('Nhận một gợi ý để bắt đầu')).toBeUndefined();
  } finally { jest.useRealTimers(); }
});

it('offers source comprehension choices and fraction exploration without advancing the server lesson locally', async () => {
  const problem = 'Một tấm vải dùng 1/3 để may áo, dùng 1/4 để may túi. Hỏi còn lại bao nhiêu phần tấm vải?';
  const fact = 'Một tấm vải dùng 1/3 để may áo';
  const question = 'Hỏi còn lại bao nhiêu phần tấm vải?';
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: problem });
  const comprehension = { ...LESSON, understandingSteps: 3, outline: ['Dữ kiện', 'Câu hỏi', 'Đúng hay sai', ...LESSON.outline],
    step: { ...LESSON.step, kind: 'UNDERSTAND', question: 'Câu nào là điều đề đã cho biết?', choices: [question, fact] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(comprehension);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...comprehension, status: 'TRY_AGAIN', feedback: 'Em đọc lại điều đã biết nhé.' });
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(readText()).toContain('Hiểu đề trước khi tính');
  expect(input('Câu trả lời của em')).toBeUndefined();
  expect(view.root.findAll(node => node.props.accessibilityRole === 'checkbox' && node.props.onPress)).toHaveLength(0);
  expect(button('Kiểm tra phần em chọn')).toBeUndefined();
  expect(readText()).not.toContain('Cùng nhìn phân số');
  expect(TutorService.answerLesson).not.toHaveBeenCalled();
  await act(async () => button(question).props.onPress());
  expect(readText()).toContain('Em đọc lại điều đã biết nhé.');
  expect(TutorService.answerLesson).toHaveBeenCalledWith(comprehension, question, false, expect.anything());
  expect(readText()).not.toContain('Bài giải');
  editProblem();
  expect(readText()).not.toContain('Cùng nhìn phân số');
  expect(button(fact)).toBeUndefined();
});

it('reviews comprehension as understanding and keeps it out of the written arithmetic solution', async () => {
  const completed = { kind: 'UNDERSTAND', title: 'Dữ kiện', expression: '', answer: 'Có 8 cm', unit: '', explanation: 'Đây là điều đã biết.' };
  const initial = { ...LESSON, understandingSteps: 3, step: { ...LESSON.step, kind: 'UNDERSTAND' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(initial);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue({ ...initial, revision: 1, stepIndex: 1, completed: [completed], status: 'CORRECT' });
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  await act(async () => button('Chiều cao').props.onPress());
  expect(readText()).toContain('Em đã chọn · Đúng');
  expect(readText()).not.toContain('Viết vào bài giải');
  expect(button('Tiếp tục bước tiếp theo')).toBeDefined();
});

it('aborts an old-source request and ignores its late response after navigation changes the problem', async () => {
  let finish!: (value: typeof LESSON) => void;
  (TutorService.startLesson as jest.Mock).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  const signal = (TutorService.startLesson as jest.Mock).mock.calls[0][3];
  const next = 'Lan có 12 bút, thêm 5 bút. Hỏi có tất cả bao nhiêu bút?';
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: next });
  await act(async () => view.update(<MathGuideScreen />));
  expect(signal.aborted).toBe(true);
  expect(readText()).toContain(next);
  expect(button('Em đã kiểm tra đề bài và các số').props['aria-checked']).toBe(false);
  await act(async () => finish(LESSON));
  expect(readText()).not.toContain('Em tìm gì trước?');
  expect(button('Bắt đầu từng bước').props.disabled).toBe(true);
});

it('discards lesson progress and answers when the active pupil changes', async () => {
  const auth = (id: string) => ({ user: { id }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() });
  const screen = (id: string) => <AuthContext.Provider value={auth(id)}><MathGuideScreen /></AuthContext.Provider>;
  await act(async () => { view = TestRenderer.create(screen('pupil-a')); });
  act(() => button('Em đã kiểm tra đề bài và các số').props.onPress());
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  expect(readText()).toContain('Em tìm gì trước?');
  await act(async () => view.update(screen('pupil-b')));
  expect(readText()).not.toContain('Em tìm gì trước?');
  expect(button('Em đã kiểm tra đề bài và các số').props['aria-checked']).toBe(false);
  expect(button('Bắt đầu từng bước').props.disabled).toBe(true);
});

it('does not re-adopt a prior pupil photo draft or its late OCR response for another pupil', async () => {
  photo();
  let finish!: (value: object) => void;
  (TutorService.inspect as jest.Mock).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const auth = (id: string) => ({ user: { id }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() });
  const screen = (id: string) => <AuthContext.Provider value={auth(id)}><MathGuideScreen /></AuthContext.Provider>;
  await act(async () => { view = TestRenderer.create(screen('pupil-a')); });
  expect(TutorService.inspect).toHaveBeenCalledTimes(1);
  const signal = (TutorService.inspect as jest.Mock).mock.calls[0][2];
  await act(async () => view.update(screen('pupil-b')));
  expect(signal.aborted).toBe(true);
  expect(recognitionDraftStore.getDraft()).toBeNull();
  await act(async () => finish({ kind: 'PROBLEM', problemText: 'Private old pupil problem', lines: [], needsProblem: false }));
  expect(readText()).not.toContain('Private old pupil problem');
  expect(TutorService.inspect).toHaveBeenCalledTimes(1);
  expect(button('Bắt đầu từng bước')).toBeUndefined();
});

it('guides summary choices, then shows the grouped source only after both reading answers are checked', async () => {
  const fact = 'Có 12 bút đỏ';
  const question = 'Hỏi có tất cả bao nhiêu bút?';
  const first = { ...LESSON, understandingSteps: 3, outline: ['Dữ kiện', 'Câu hỏi', 'Đối chiếu', ...LESSON.outline],
    step: { ...LESSON.step, kind: 'UNDERSTAND', question: 'Câu nào là điều đã biết?', choices: [fact, question] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(first);
  await render();
  await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(readText()).not.toContain('Em tập tóm tắt đề');
  expect(readText()).not.toContain('Bản tóm tắt từ đề');
  const checked = { kind: 'UNDERSTAND', title: 'Dữ kiện', expression: '', answer: fact, unit: '', explanation: 'Điều đã biết.' };
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce({ ...first, stepIndex: 1, revision: 1, status: 'CORRECT',
    completed: [checked], step: { ...first.step, question: 'Đề hỏi gì?', choices: [fact, question] } });
  await act(async () => button(fact).props.onPress());
  expect(readText()).toContain('Em đã chọn · Đúng');
  expect(readText()).not.toContain('Bản tóm tắt từ đề');
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce({ ...first, stepIndex: 2, revision: 2, status: 'CORRECT',
    completed: [checked, { ...checked, title: 'Câu hỏi', answer: question }],
    step: { ...first.step, choices: ['Đúng', 'Sai'] }, summary: { givens: [fact, 'thêm 5 bút xanh'], question } });
  await act(async () => button(question).props.onPress());
  expect(readText()).not.toContain('thêm 5 bút xanh');
  act(() => button('Xem thêm').props.onPress());
  act(() => button('Xem lại tóm tắt đề').props.onPress());
  expect(readText()).toContain('thêm 5 bút xanh');
  act(() => button('Đóng Tóm tắt đề').props.onPress());
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(2);
  editProblem();
  expect(readText()).not.toContain('Bản tóm tắt từ đề');
});

it('keeps opened hints visible after a wrong attempt and avoids requesting the same deep help indefinitely', async () => {
  const calculation = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(calculation);
  const firstHint = 'Gộp hai nhóm, giữ cùng một đơn vị.';
  (TutorService.answerLesson as jest.Mock).mockResolvedValueOnce(hintReply(calculation, firstHint))
    .mockResolvedValueOnce({ ...hintReply(calculation, firstHint), status: 'TRY_AGAIN', feedback: 'Em kiểm tra phép cộng nhé.' })
    .mockResolvedValueOnce(hintReply(calculation, firstHint, 'Đếm tiếp từ nhóm đã có.'));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  act(() => input('Câu trả lời của em').props.onChangeText('18'));
  await act(async () => button('Kiểm tra bước này').props.onPress());
  expect(readText()).toContain('Gộp hai nhóm, giữ cùng một đơn vị.');
  expect(readText()).toContain('Em kiểm tra phép cộng nhé.');
  await act(async () => button('Gợi ý sau').props.onPress());
  expect(readText()).toContain('Đếm tiếp từ nhóm đã có.');
  expect(button('Gợi ý sau')).toBeUndefined();
  expect(TutorService.answerLesson).toHaveBeenCalledTimes(3);
  expect(input('Câu trả lời của em').props.value).toBe('18');
});

it('keeps guidance for reading choices free of instructions to calculate', async () => {
  const reading = { ...LESSON, understandingSteps: 3, step: { ...LESSON.step, kind: 'UNDERSTAND', guidance: ['Đọc lại đề.', 'Tìm câu hỏi.'] } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(reading);
  (TutorService.answerLesson as jest.Mock).mockResolvedValue(hintReply(reading, 'Tách điều đã biết với câu hỏi.'));
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  expect(button('Xem ý tiếp theo')).toBeUndefined();
  expect(readText()).toContain(reading.step.question);
  expect(readText()).not.toContain('Em thử tự tính');
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  expect(readText()).not.toContain('Ở bước hiểu đề, em cần làm gì?');
  act(() => button('Em muốn hiểu gợi ý rõ hơn').props.onPress());
  expect(readText()).toContain('Phần gợi ý này giúp em xác định điều gì?');
});

it('stops after two distinct hints and clears old help when the server advances', async () => {
  const calculation = { ...LESSON, step: { ...LESSON.step, choices: [], expression: '12+5' } };
  (TutorService.startLesson as jest.Mock).mockResolvedValue(calculation);
  (TutorService.answerLesson as jest.Mock)
    .mockResolvedValueOnce(hintReply(calculation, 'Gộp hai nhóm.'))
    .mockResolvedValueOnce(hintReply(calculation, 'Gộp hai nhóm.', 'Đếm tiếp từng chiếc bút.'))
    .mockResolvedValueOnce({ ...calculation, revision: 1, stepIndex: 1, status: 'CORRECT', completed: [{ ...calculation.step, answer: '17' }] });
  await render(); await act(async () => button('Bắt đầu từng bước').props.onPress());
  beginSolving();
  await act(async () => button('Gợi ý cách làm bước này').props.onPress());
  await act(async () => button('Gợi ý sau').props.onPress());
  expect(readText()).toContain('Đếm tiếp từng chiếc bút.');
  expect(button('Gợi ý sau')).toBeUndefined();
  act(() => input('Câu trả lời của em').props.onChangeText('17'));
  await act(async () => button('Kiểm tra bước này').props.onPress());
  act(() => button('Tiếp tục bước tiếp theo').props.onPress());
  expect(readText()).not.toContain('Đếm tiếp từng chiếc bút.');
  expect(button('Gợi ý cách làm bước này')).toBeDefined();
});

it.each([
  ['TUTOR_RATE_LIMITED', 'Đang có nhiều yêu cầu'],
  ['TUTOR_TIMEOUT', 'chưa kịp chuẩn bị trong thời gian chờ'],
  ['LESSON_VALIDATION_FAILED', 'chưa đạt kiểm tra'],
])('explains %s while preserving source and hiding raw provider errors', async (code, message) => {
  jest.useFakeTimers();
  try {
    (TutorService.startLesson as jest.Mock).mockRejectedValue({ response: { status: 503, data: { error: { code, message: 'private provider response' } } } });
    await render();
    await act(async () => { await button('Bắt đầu từng bước').props.onPress(); });
    await act(async () => jest.advanceTimersByTimeAsync(60000));
    expect(readText()).toContain(message);
    expect(readText()).toContain(PROBLEM);
    expect(readText()).not.toContain('private provider response');
    expect(readText()).not.toContain('kiểm tra đề đầy đủ');
    expect(button('Bắt đầu lại bài học')).toBeDefined();
  } finally { jest.useRealTimers(); }
});

it('keeps a restored source and its lesson ID independent when the confirmed problem changes', async () => {
  const previous = { ...LESSON, revision: 1, stepIndex: 1, status: 'COMPLETE', step: null, outline: ['Ancien'],
    completed: [{ ...LESSON.step, unit: 'km', answer: '84', expression: '36+48', kind: 'MATH' }], conclusion: 'Đáp số: 84 km.' };
  const source = {version: 1 as const, at: Date.now(), lessonId: 'original-saved-lesson', sessionId: previous.sessionId,
    revision: 1, stepIndex: 1, problemText: PROBLEM, workText: '', attempt: '84'};
  const next = 'Một bể đang chứa 56 lít nước. Hỏi trong bể có bao nhiêu lít nước?';
  const load = jest.spyOn(progressStore, 'loadLearningProgress').mockResolvedValue(source);
  const save = jest.spyOn(progressStore, 'saveLearningProgress').mockResolvedValue(undefined);
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  (TutorService.resumeLesson as jest.Mock).mockResolvedValue(previous);
  (useLocalSearchParams as jest.Mock).mockReturnValue({ problemText: PROBLEM, lessonId: source.lessonId });
  const auth = {user: {id: 'pupil-source'}, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn()};
  try {
    await act(async () => { view = TestRenderer.create(<AuthContext.Provider value={auth}><MathGuideScreen /></AuthContext.Provider>); });
    expect(readText()).toContain('Đã khôi phục bước đang học');
    expect(readText()).toContain('84');
    act(() => button('Chỉnh đề bài').props.onPress());
    act(() => input('Nội dung đề bài').props.onChangeText(next));
    act(() => button('Dùng nội dung này').props.onPress());
    expect(readText()).not.toContain('84');
    expect(readText()).not.toContain('Đã khôi phục bước đang học');
    await act(async () => button('Bắt đầu từng bước').props.onPress());
    act(() => view.unmount());
    const saved = save.mock.calls.at(-1)?.[1];
    expect(saved).toMatchObject({ problemText: next });
    expect(saved?.lessonId).not.toBe(source.lessonId);
  } finally {
    os.restore(); load.mockRestore(); save.mockRestore();
  }
});


it('offers an immediate OCR retry after the wait and preserves manual entry during provider cooldown', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  jest.useFakeTimers();
  try {
    photo();
    (TutorService.inspect as jest.Mock).mockRejectedValueOnce({
      response: { status: 503, headers: { 'retry-after': '90' }, data: { error: { code: 'TUTOR_BUSY' } } },
    });
    await render(false);
    expect(TutorService.inspect).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTimeAsync(59_999));
    expect(button('Đọc lại ảnh')).toBeUndefined();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(button('Đọc lại ảnh').props.disabled).toBe(false);
    expect(TutorService.inspect).toHaveBeenCalledTimes(1);
    act(() => button('Nhập đề bằng chữ').props.onPress());
    act(() => input('Nội dung đề bài').props.onChangeText('Tính 5 + 8.'));
    act(() => button('Dùng nội dung này').props.onPress());
    await act(async () => jest.advanceTimersByTimeAsync(91000));
    expect(TutorService.inspect).toHaveBeenCalledTimes(1);
    expect(readText()).toContain('Tính 5 + 8.');
  } finally { os.restore(); jest.useRealTimers(); }
});

it('cancels the queued OCR retry before sending the photo when the user stops waiting', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  jest.useFakeTimers();
  try {
    photo();
    (TutorService.inspect as jest.Mock).mockRejectedValueOnce({
      response: { status: 503, headers: { 'retry-after': '90' }, data: { error: { code: 'TUTOR_BUSY' } } },
    });
    await render(false);
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    await act(async () => button('Đọc lại ảnh').props.onPress());
    expect(readText()).toContain('Mình đang đọc bài của em');
    await act(async () => jest.advanceTimersByTimeAsync(29_999));
    expect(TutorService.inspect).toHaveBeenCalledTimes(1);
    act(() => button('Dừng chờ, giữ ảnh').props.onPress());
    await act(async () => jest.advanceTimersByTimeAsync(2));
    expect(TutorService.inspect).toHaveBeenCalledTimes(1);
    expect(recognitionDraftStore.getDraft()?.croppedImageUri).toBe('file:///masked-crop.jpg');
  } finally { os.restore(); jest.useRealTimers(); }
});

it('checks the existing job without launching another one near the 60-second deadline', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  jest.useFakeTimers();
  try {
    const pending = { ...LESSON, status: 'PREPARING', preparingMath: true, step: null };
    (TutorService.startLesson as jest.Mock).mockResolvedValue(pending);
    (TutorService.lessonPreparation as jest.Mock).mockReset()
      .mockResolvedValueOnce({ ...pending, status: 'RETRYABLE', retryAfterSeconds: 51 })
      .mockResolvedValueOnce(LESSON);
    await render();
    await act(async () => button('Bắt đầu từng bước').props.onPress());
    await act(async () => jest.advanceTimersByTimeAsync(500));
    await act(async () => jest.advanceTimersByTimeAsync(51000));
    beginSolving();
    expect(readText()).toContain(LESSON.step.question);
    expect((TutorService.lessonPreparation as jest.Mock).mock.calls.map(call => call[1])).toEqual([false, false]);
    expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  } finally { os.restore(); jest.useRealTimers(); }
});

it('shows recovery promptly for a terminal preparation failure and preserves the same retryable session', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  jest.useFakeTimers();
  try {
    const pending = { ...LESSON, status: 'PREPARING', preparingMath: true, step: null };
    (TutorService.startLesson as jest.Mock).mockResolvedValue(pending);
    (TutorService.lessonPreparation as jest.Mock).mockReset()
      .mockResolvedValueOnce({ ...pending, status: 'UNAVAILABLE', feedback: 'Đề đã được giữ lại.' })
      .mockResolvedValueOnce(LESSON);
    await render();
    await act(async () => button('Bắt đầu từng bước').props.onPress());
    await act(async () => jest.advanceTimersByTimeAsync(500));
    expect(readText()).toContain('Đề đã được giữ lại.');
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    expect(TutorService.lessonPreparation).toHaveBeenCalledTimes(1);
    await act(async () => button('Thử chuẩn bị lại').props.onPress());
    beginSolving();
    expect(readText()).toContain(LESSON.step.question);
    expect((TutorService.lessonPreparation as jest.Mock).mock.calls.map(call => call[1])).toEqual([false, true]);
    expect(TutorService.startLesson).toHaveBeenCalledTimes(1);
  } finally { os.restore(); jest.useRealTimers(); }
});
