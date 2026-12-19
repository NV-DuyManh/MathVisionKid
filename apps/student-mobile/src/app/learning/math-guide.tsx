import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { isCompactStudentWeb, isDesktopStudentWeb, isWideDesktopStudentWeb } from '../../components/ui/useIsCompactStudentWeb';
import React, { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { ScrollViewInstance, TextInputInstance, ViewInstance } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppHeader } from '../../components/ui/AppHeader';
import { AppButton } from '../../components/ui/AppButton';
import { TaskProgress } from '../../components/ui/TaskProgress';
import type { RecoveryAction } from '../../components/ui/RecoveryNotice';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { COLORS, FONTS, SHADOWS } from '../../constants/theme';
import { ImageDraft, recognitionDraftStore } from '../../features/recognition/state/recognitionDraftStore';
import { imageDraftPersistence } from '../../features/recognition/state/imageDraftPersistence';
import { RecognitionProgress } from '../../features/recognition/components/RecognitionProgress';
import { LESSON_WAIT_MS, LESSON_WAIT_SECONDS, OCR_WAIT_MS, divisionText, savedDivision, CompletedLessonStep, LessonResponse, NotebookLine, NotebookRead, TutorService, trimWorkReviewLine, workReviewLines, unreadReviewProblem, unreadReviewWorkLines } from '../../features/tutoring/api/TutorService';
import { DivisionReview } from '../../features/tutoring/DivisionReview';
import { AuthContext } from '../../context/AuthContext';
import { saveCompletedLesson, saveLesson } from '../../features/tutoring/learningHistory';
import { MathText } from '../../components/domain/MathText';
import { problemPresentation } from '../../components/domain/problemPresentation';
import { AppIllustration } from '../../components/ui/AppIllustration';
import { PocketCalculator } from '../../features/calculator/PocketCalculator';
import { HintCheckIn } from '../../features/tutoring/HintCheckIn';
import { HintSheetContent } from '../../features/tutoring/HintSheetContent';
import { buildHintVisual } from '../../features/tutoring/hintVisualModel';
import { ProblemSummary } from '../../features/tutoring/ProblemSummary';
import { summarizeConfirmedProblem } from '../../features/tutoring/problemSummarySource';
import { StudentWorkReview, type WorkReviewCheckpoint } from '../../features/tutoring/StudentWorkReview';
import { WorkReviewPreparation } from '../../features/tutoring/WorkReviewPreparation';
import { QuestionPicker } from '../../features/tutoring/QuestionPicker';
import { WorksheetCards } from '../../features/tutoring/WorksheetCards';
import { combineUnitWorksheet, restoreWorksheet, unitWorksheetParts, type WorksheetProgress } from '../../features/tutoring/unitWorksheet';
import { sourceClarification } from '../../features/tutoring/sourceClarification';
import { LessonListening } from '../../features/tutoring/LessonListening';
import { LessonCalculation } from '../../features/tutoring/LessonCalculation';
import { LessonHint } from '../../features/tutoring/LessonHint';
import { convertAnswerInput } from '../../features/tutoring/answerInput';
import { completedNarration, stepNarration } from '../../features/tutoring/narration';
import { LessonSheet } from '../../features/tutoring/LessonSheet';
import { LessonQuestion } from '../../features/tutoring/LessonQuestion';
import { LessonProblem } from '../../features/tutoring/LessonProblem';
import { CorrectAnswerFeedback } from '../../features/tutoring/CorrectAnswerFeedback';
import { ComprehensionCheck } from '../../features/tutoring/ComprehensionCheck';
import { loadLearningProgress,saveLearningProgress,sameStoredAnswer,type LearningProgress } from '../../features/tutoring/learningProgress';
import { NarrationPreparation, useNarrationPreparation } from '../../features/tutoring/NarrationPreparation';
import { isRiceReviewPrompt } from '../../features/tutoring/riceReviewNarration';
import { QuizAfterLearningButton } from '../../features/quiz/QuizInvitation';
import { useQuizPreparation } from '../../features/quiz/useQuizPreparation';
import { tokenStorage } from '../../services/auth/tokenStorage';
import { quizWait } from '../../features/quiz/quizApi';
import { submissionId } from '../../features/quiz/quizInput';
import { mathGuideScope, readMathGuideCheckpoint, saveMathGuideCheckpoint, type MathGuideCheckpoint } from '../../features/tutoring/mathGuideCheckpoint';
import { getCurriculumProblem } from '../../data/primaryMathCurriculum';
import { fetchPublishedStudentLesson, type PublishedLessonExample } from '../../features/primary-lessons/studentLessonsApi';
import { exampleNarrationParagraphs, getPrimaryMathExample, type ExampleNarrationPart, type PrimaryMathExample } from '../../data/primaryMathExampleSteps';
import { LessonNarration } from '../../features/tutoring/LessonNarration';
import { downloadExampleNarration } from '../../features/tutoring/narrationApi';
import type { NarrationVoice } from '../../features/tutoring/narrationVoices';

const MASCOT = require('../../../assets/illustrations/robot-mascot.png');
const PHOTO_BUSY_MESSAGE = 'Đang có nhiều yêu cầu đọc ảnh. Ảnh vẫn được giữ để em đọc lại.';

function SolutionLine({ item }: { item: CompletedLessonStep }) {
  const [expanded, setExpanded] = useState(false);
  const details = [...new Set([...(item.guidance?.length ? item.guidance.slice(0, 1) : item.explanation ? [item.explanation] : []), ...(item.calculationDetails ?? []), ...(item.guidance?.slice(1) ?? [])])];
  return <View style={styles.completedStep}>
    <MathText style={styles.question}>{item.solutionSentence || `${item.title} là:`}</MathText>
    <MathText style={styles.body}>{`${item.expression} = ${item.answer}${item.unit ? ` (${item.unit})` : ''}`}</MathText>
    {details.length ? <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? 'Thu gọn' : 'Xem chi tiết'}: ${item.title}`}
      accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setExpanded(value => !value)} style={styles.solutionToggle}>
      <Text style={styles.historyLabel}>{expanded ? 'Thu gọn chi tiết' : 'Xem chi tiết'}</Text>
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.primaryDark} accessible={false} />
    </Pressable> : null}
    {expanded ? <View style={styles.solutionDetails}>{details.map((detail, index) => <MathText key={index} style={styles.body}>{detail}</MathText>)}</View> : null}
  </View>;
}

function retryAfterMs(header?: string) {
  if (!header) return 0;
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(delay) ? Math.max(0, delay) : 0;
}

type TutorRequestFailure = {
  code?: string;
  response?: { status?: number; headers?: Record<string, string>; data?: { error?: { code?: string } } };
};

function recoverableTutorRequest({ code, response }: TutorRequestFailure) {
  return !['LESSON_VALIDATION_FAILED', 'TUTOR_CONFIGURATION'].includes(response?.data?.error?.code ?? '')
    && ([408, 429, 500, 502, 503, 504].includes(response?.status ?? 0)
      || !response && ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT', 'ECONNRESET'].includes(code ?? ''));
}

function checkedStudentAnswer(step: Pick<CompletedLessonStep, 'answer' | 'choices'>, entered?: string): string {
  // Choices keep the server's exact label; equivalent numbers only preserve typed input.
  return !step.choices?.length && entered !== undefined && sameStoredAnswer(entered, step.answer) ? entered : step.answer;
}

type GuideParams = { problemText?: string; workText?: string; lessonId?: string; reflection?: string; notebookResume?: string; guidePhotoId?: string; guideEntryId?: string; exampleId?: string; exampleLevel?: string; publishedExampleId?: string };
type GuideTask = 'read' | 'lesson' | 'answer' | 'hint';
type EditableField = 'problem' | 'work';

function startsWithFraction(step: LessonResponse['step']) {
  return step?.answerFormat === 'FRACTION' || (!!step && !step.answerFormat && (step.unit === 'phần' || /phân số|mấy phần/i.test(step.question)));
}

function LessonDockPlacement({ columns, photo = false, children }: {
  columns: boolean; photo?: boolean; children: React.ReactNode;
}) {
  return columns ? <View style={[styles.desktopLessonColumns, photo && styles.desktopPhotoColumns]}>
    <View style={styles.desktopSource} />
    <View style={styles.flex}>{children}</View>
  </View> : children;
}

function PreparedExampleGuide({ owner, example }: { owner?: string; example: PrimaryMathExample }) {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const spacious = width >= 1100 && fontScale <= 1.3;
  const desktop = spacious && isWideDesktopStudentWeb(width);
  const [position, setPosition] = useState({ index: 0, restarted: false });
  const { index, restarted } = position;
  const [selection, setSelection] = useState<string>();
  const [tool, setTool] = useState<'audio' | 'ask' | 'hint' | 'menu'>();
  const [questionDraft, setQuestionDraft] = useState('');
  const [historyError, setHistoryError] = useState(false);
  const heading = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const step = example.steps[index];
  const correct = step && selection === step.correct;
  const completed = !step;
  const title = step?.title ?? 'Bài giải';
  const narrationPart: ExampleNarrationPart = completed ? 'solution'
    : index === 0 ? (correct ? 'step-1-checked' : 'step-1') : (correct ? 'step-2-checked' : 'step-2');
  const { lessonId, level } = example;
  const narrationId = `example:${lessonId}:${level}:${narrationPart}`;
  useEffect(() => {
    if (Platform.OS !== 'web' || !owner || !completed) return;
    let active = true;
    void saveCompletedLesson(owner, { id: `example:${lessonId}:${level}`,
      timestamp: Date.now(), problemText: example.problem, workText: '',
      reflection: example.solution.slice(0, 2000), reviewedSteps: example.steps.length, example: { lessonId, level },
    }).then(() => { if (active) setHistoryError(false); }).catch(() => { if (active) setHistoryError(true); });
    return () => { active = false; };
  }, [completed, example, lessonId, level, owner]);
  const loadAudio = useCallback((voice: NarrationVoice, signal: AbortSignal) =>
    downloadExampleNarration(lessonId, level, narrationPart, voice, signal), [lessonId, level, narrationPart]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      scroll.current?.scrollTo({ y: 0, animated: false });
      heading.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [position]);
  const move = (next: number, restarted = false) => {
    setSelection(undefined);
    setTool(undefined);
    setQuestionDraft('');
    setPosition({ index: next, restarted });
  };
  const returnToLesson = () => router.replace({ pathname: '/(tabs)/lessons', params: { lesson: example.lessonId } });
  const dockId = useId();
  const inlineReference = Platform.OS === 'web' && !isCompactStudentWeb(width) && !desktop;
  const reference = <LessonProblem problem={example.problem} sidePanel={desktop} dockId={dockId} />;
  const contentStyle = [styles.content, styles.webContent, spacious && styles.contentWide, desktop && styles.desktopContent];
  const WorkColumn = desktop ? View : React.Fragment;
  return <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
    <View style={[styles.header, spacious && styles.headerWide]}>
      <AppHeader title={example.level === 'easy' ? 'Ví dụ dễ' : 'Ví dụ nâng cao'} showBack backFallback="/(tabs)/lessons" />
    </View>
    <View style={[styles.learningBody, spacious && styles.learningBodyWide]}>
      <View style={styles.flex}>
        {!desktop && !inlineReference && <View style={styles.reference}>{reference}</View>}
        <ScrollView ref={scroll} testID={desktop ? 'lesson-workspace-scroll' : 'lesson-working-area'}
          contentContainerStyle={desktop ? styles.desktopLessonColumns : contentStyle}>
          {desktop && <View testID="guide-source-panel" style={[styles.desktopSource, styles.desktopSourceContent]}>{reference}</View>}
          <WorkColumn {...(desktop ? { testID: 'lesson-working-area', style: [...contentStyle, styles.desktopWorkColumn] } : {})}>
          {inlineReference && reference}
          <View style={styles.progressRow}>
            <View style={styles.rail} accessibilityRole="progressbar" accessibilityLabel="Tiến trình ví dụ"
              accessibilityValue={{ min: 0, max: example.steps.length, now: index + (correct ? 1 : 0) }}>
              {example.steps.map((item, position) => <View key={item.title} style={[styles.railStep, position < index + (correct ? 1 : 0) && styles.railActive]} />)}
            </View>
          </View>
          {index > 0 && <AppButton title="Bước trước" variant="ghost" onPress={() => move(index - 1)} />}
          {restarted && selection === undefined && <Text accessibilityLiveRegion="polite" style={styles.body}>Đã bắt đầu lại ví dụ.</Text>}
          <View style={styles.card} testID={step ? 'prepared-example-step' : 'prepared-example-solution'}>
            {step && <Text style={styles.eyebrow}>{index === 0 ? 'HIỂU ĐỀ' : 'CÙNG GIẢI'} · BƯỚC {index + 1} / {example.steps.length}</Text>}
            <View style={styles.stepPrompt}>
              <View ref={heading} tabIndex={-1} accessibilityRole="header" accessibilityLabel={title}><Text style={styles.heading}>{title}</Text></View>
              {step && <Text style={styles.stepCaption}>{index === 0 ? 'Tìm dữ kiện hoặc cách làm' : 'Dùng bước trước để tìm kết quả'}</Text>}
            </View>
            {step ? <>
              <MathText style={styles.question}>{step.question}</MathText>
              {step.choices.map(choice => <Pressable key={choice} accessibilityRole="button" accessibilityLabel={choice} aria-pressed={selection === choice}
                disabled={!!correct} onPress={() => setSelection(choice)}
                style={({ pressed }) => [styles.choice, pressed && styles.choiceSelected,
                  selection === choice && (correct ? styles.choiceCorrect : styles.choiceIncorrect)]}>
                <MathText style={styles.choiceText}>{choice}</MathText>
              </Pressable>)}
              {correct ? <>
                <CorrectAnswerFeedback message="Đúng rồi!" detail={step.feedback} />
                <AppButton title={index === example.steps.length - 1 ? 'Xem bài giải' : 'Bước tiếp theo'} onPress={() => move(index + 1)} />
              </> : <>
                {selection !== undefined && <Text accessibilityLiveRegion="polite" style={styles.body}>Chưa đúng. Em thử lại hoặc xem gợi ý nhé.</Text>}
                <AppButton title="Gợi ý cách làm bước này" variant="secondary" onPress={() => setTool('hint')} />
              </>}
            </> : <>
              <MathText style={styles.body}>{example.solution}</MathText>
              {historyError && <Text accessibilityLiveRegion="polite" style={styles.body}>Chưa lưu được ví dụ vào Sổ học tập trên thiết bị.</Text>}
              <AppButton title="Về bài học" onPress={returnToLesson} />
            </>}
          </View>
          </WorkColumn>
        </ScrollView>
        <LessonDockPlacement columns={desktop}>
        <View style={[styles.toolsDock, spacious && styles.toolsDockWide]} testID="lesson-fixed-tools" nativeID={dockId}>
          <View style={styles.tools}>
            {([['audio', 'volume-high-outline', 'Nghe giảng'], ['ask', 'mic-outline', 'Hỏi bài'], ['menu', 'ellipsis-horizontal', 'Xem thêm']] as const)
              .map(([value, icon, label]) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={label}
                style={styles.tool} onPress={() => setTool(value)}>
                <Ionicons name={icon} size={22} color={COLORS.primaryDark} accessible={false} />
                <Text style={styles.toolLabel}>{label}</Text>
              </Pressable>)}
          </View>
        </View>
        </LessonDockPlacement>
      </View>
    </View>
    {tool && <LessonSheet compact={tool !== 'ask'} title={{ audio: 'Nghe giảng', ask: 'Hỏi bài', hint: 'Gợi ý cách làm', menu: 'Em cần gì thêm?' }[tool]} onClose={() => setTool(undefined)}>
      {tool === 'audio' && <LessonNarration scope={narrationId} source={{ sessionId: narrationId, revision: 0 }}
        paragraphs={exampleNarrationParagraphs(example, narrationPart)} audioLoader={loadAudio} />}
      {tool === 'ask' && <LessonQuestion scope={narrationId} initialQuestion={questionDraft} onDraftChange={setQuestionDraft}
        onReturn={() => setTool(undefined)} askExample={(question, signal) =>
          TutorService.askExample({ lessonId, level, part: narrationPart, question }, signal)} />}
      {tool === 'hint' && step && <MathText style={styles.body}>{step.hint}</MathText>}
      {tool === 'menu' && <>
        <AppButton title="Học lại ví dụ" onPress={() => move(0, true)} />
        <AppButton title="Về bài học" variant="secondary" onPress={returnToLesson} />
      </>}
    </LessonSheet>}
  </SafeAreaView>;
}

function PublishedExampleGuide({ owner, lessonId, level, publishedExampleId }: {
  owner?: string; lessonId: string; level?: string; publishedExampleId?: string;
}) {
  const router = useRouter();
  const [example, setExample] = useState<PublishedLessonExample | null>();
  useEffect(() => {
    const controller = new AbortController();
    void fetchPublishedStudentLesson(lessonId, controller.signal).then(lesson => {
      if (controller.signal.aborted) return;
      const candidates = lesson.examples.filter(item => item.level === level);
      const previousExample = getPrimaryMathExample(lessonId, level);
      const selected = publishedExampleId === undefined
        ? candidates.find(item => previousExample?.problem === item.prompt && previousExample.solution === item.answer) ?? candidates[0]
        : lesson.examples.find(item => item.id === publishedExampleId);
      setExample(selected ?? null);
    }).catch(() => {
      if (!controller.signal.aborted) setExample(null);
    });
    return () => controller.abort();
  }, [lessonId, level, publishedExampleId]);

  const prepared = getPrimaryMathExample(lessonId, level);
  if (example && prepared && prepared.problem === example.prompt && prepared.solution === example.answer) {
    return <PreparedExampleGuide owner={owner} example={prepared} />;
  }
  return <SafeAreaView style={styles.screen}>
    <AppHeader title="Bài học" showBack backFallback="/(tabs)/lessons" />
    {example ? (
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <MathText>{example.prompt}</MathText>
        {!!example.hint && <MathText>{example.hint}</MathText>}
        <Text accessibilityRole="header">Lời giải</Text>
        <MathText>{example.answer}</MathText>
      </ScrollView>
    ) : example === undefined ? (
      <Text accessibilityRole="status">Đang tải ví dụ…</Text>
    ) : (
      <RecoveryNotice title="Chưa mở được ví dụ" message="Em chọn lại ví dụ trong bài học nhé."
        actions={[{ label: 'Về bài học', onPress: () => router.replace('/(tabs)/lessons') }]} />
    )}
  </SafeAreaView>;
}

export default function MathGuideScreen() {
  const { width } = useWindowDimensions();
  const auth = useContext(AuthContext);
  const router = useRouter();
  const owner = auth?.user?.id || auth?.user?.userId || auth?.user?.email;
  const useTopbarCalculator = isDesktopStudentWeb(width) && !!auth?.isAuthenticated
    && auth.user.role === 'STUDENT' && auth.user.active === true && !!(auth.user.id || auth.user.userId);
  const params = useLocalSearchParams<GuideParams>();
  const isExampleRoute = Platform.OS === 'web' && params.exampleId !== undefined;
  const [draftSource, setDraftSource] = useState(() => ({ owner, draft: isExampleRoute ? null : recognitionDraftStore.getDraft() }));
  const draftOwner = useRef(owner);
  useFocusEffect(useCallback(() => {
    if (isExampleRoute) return;
    if (draftOwner.current !== owner) {
      recognitionDraftStore.clearDraft();
      draftOwner.current = owner;
    }
    setDraftSource({ owner, draft: recognitionDraftStore.getDraft() });
  }, [owner, isExampleRoute]));
  const candidate = !isExampleRoute && draftSource.owner === owner && !params.problemText && !params.workText ? draftSource.draft : null;
  const draft = !params.guidePhotoId || candidate?.imageSessionId === params.guidePhotoId ? candidate : null;
  const imageId = draft?.imageSessionId;
  const checkpointScope = Platform.OS === 'web' && !isExampleRoute ? mathGuideScope(owner) : null;
  const checkpointRoute = JSON.stringify([params.guidePhotoId || imageId, params.guideEntryId, params.lessonId, params.problemText, params.workText]);
  const checkpoint = checkpointScope ? readMathGuideCheckpoint(checkpointScope, checkpointRoute) : null;
  const [photoChoice, setPhotoChoice] = useState<{ owner?: string; imageId: string; edit?: EditableField }>();
  const choice = imageId && photoChoice?.imageId === imageId && photoChoice.owner === owner ? photoChoice : undefined;
  // Remount also aborts pending requests: answers/exploration belong to one source and account.
  const sourceKey = JSON.stringify([owner, params.problemText, params.workText, params.lessonId, params.reflection, params.notebookResume,
    Platform.OS === 'web' ? [imageId, params.guideEntryId] : draft, choice?.edit]);
  if (isExampleRoute) {
    if (typeof params.exampleId === 'string' && auth?.isAuthenticated && auth.user?.role === 'STUDENT') {
      return <PublishedExampleGuide key={JSON.stringify([owner, params.exampleId, params.exampleLevel, params.publishedExampleId])}
        owner={owner} lessonId={params.exampleId} level={params.exampleLevel} publishedExampleId={params.publishedExampleId} />;
    }
    return <SafeAreaView style={styles.screen}><AppHeader title="Bài học" showBack backFallback="/(tabs)/lessons" />
      <RecoveryNotice title="Chưa mở được ví dụ" message="Em chọn lại ví dụ trong bài học nhé."
        actions={[{ label: 'Về bài học', onPress: () => router.replace('/(tabs)/lessons') }]} />
    </SafeAreaView>;
  }
  if (Platform.OS === 'web' && imageId && draft?.mode === 'MATH_TUTOR' && draft.recoveredAfterReload && draft.processingStarted && !choice && !checkpoint) {
    const edit = draft.lessonContext?.purpose === 'ADD_WORK' ? 'work' : 'problem';
    const webWorkspace = !isCompactStudentWeb(width);
    return <SafeAreaView style={webWorkspace && styles.workspaceInsets}>
      <AppHeader title="Bài làm của em" showBack inWebWorkspace={webWorkspace} />
      <RecoveryNotice title="Ảnh của em vẫn được giữ" message="Lần đọc trước chưa có kết quả xác nhận. Em có thể đọc lại ảnh hoặc nhập bằng chữ."
        actions={[
          { label: 'Tiếp tục đọc ảnh', onPress: () => setPhotoChoice({ owner, imageId }) },
          { label: edit === 'work' ? 'Nhập bài làm bằng chữ' : 'Nhập đề bằng chữ', onPress: () => setPhotoChoice({ owner, imageId, edit }) },
        ]} />
    </SafeAreaView>;
  }
  return <NarrationPreparation key={sourceKey} owner={owner}>
    <MathGuideLesson owner={owner} params={params} sourceDraft={draft} initialEdit={choice?.edit} useTopbarCalculator={useTopbarCalculator}
      checkpoint={checkpoint} checkpointScope={checkpointScope} checkpointRoute={checkpointRoute} />
  </NarrationPreparation>;
}

function MathGuideLesson({ owner, params, sourceDraft, initialEdit, useTopbarCalculator, checkpoint, checkpointScope, checkpointRoute }: {
  owner?: string; params: GuideParams; sourceDraft: ImageDraft | null; initialEdit?: EditableField;
  useTopbarCalculator: boolean;
  checkpoint: MathGuideCheckpoint | null; checkpointScope: string | null; checkpointRoute: string;
}) {
  const router = useRouter();
  const dockId = useId();
  const { width, height, fontScale } = useWindowDimensions();
  const spacious = width >= 1100 && fontScale <= 1.3;
  const desktop = spacious && isWideDesktopStudentWeb(width);
  const supplied = typeof params.problemText === 'string' ? params.problemText.slice(0, 4000) : '';
  const suppliedWork = typeof params.workText === 'string' ? params.workText.slice(0, 6000) : '';
  const draft = supplied || suppliedWork ? null : sourceDraft;
  const context = draft?.lessonContext;
  const imageUri = !initialEdit && draft?.mode === 'MATH_TUTOR' ? draft.croppedImageUri ?? '' : '';
  const photoWorkspace = Platform.OS === 'web' && !isCompactStudentWeb(width) && draft?.mode === 'MATH_TUTOR';
  const photoAllowed = !!imageUri && draft?.privacyConfirmed === true && !!draft.privacyImageUri;
  const restoredPhotoRetryAt = photoAllowed ? checkpoint?.photoRetryAt ?? 0 : 0;
  const [reading, setReading] = useState<NotebookRead | null>(checkpoint ? checkpoint.reading : supplied || suppliedWork ? {
    kind: suppliedWork ? 'MIXED' : 'PROBLEM', problemText: supplied,
    lines: savedDivision(suppliedWork) ? [{ text: suppliedWork, box: null, uncertain: true, division: savedDivision(suppliedWork) }] : [], needsProblem: !supplied,
  } : null);
  const [problem, setProblem] = useState(checkpoint?.problem ?? (supplied || context?.problemText || ''));
  const [work, setWork] = useState(checkpoint?.work ?? (suppliedWork || context?.workText || ''));
  const [workImage, setWorkImage] = useState(checkpoint ? (checkpoint.workPhoto && photoAllowed ? imageUri : '') : context?.workImageUri || '');
  const [workImageCurrent, setWorkImageCurrent] = useState(checkpoint?.workImageCurrent ?? (context?.workImageCurrent !== false));
  const [workLines, setWorkLines] = useState<NotebookLine[]>(checkpoint?.workLines ?? (context?.workLines || reading?.lines || []));
  const [problemImage, setProblemImage] = useState(checkpoint ? (checkpoint.problemPhoto && photoAllowed ? imageUri : '') : context?.problemImageUri || '');
  const [uncertainWork, setUncertainWork] = useState(checkpoint?.uncertainWork ?? (context?.uncertainWork || false));
  const [problemConfirmed, setProblemConfirmed] = useState(checkpoint?.problemConfirmed ?? (context?.problemConfirmed === true));
  const [sourceNeedsReview, setSourceNeedsReview] = useState(checkpoint?.sourceNeedsReview ?? (context?.problemNeedsReview === true));
  const [quizPreparationKey, setQuizPreparationKey] = useState(() => checkpoint?.quizPreparationKey || context?.quizPreparationKey || submissionId());
  const sourceIssue = sourceClarification(problem);
  const needsSourceClarification = sourceIssue !== null;
  const worksheetParts = useMemo(() => Platform.OS === 'web' && !work.trim() ? unitWorksheetParts(problem) : [], [problem, work]);
  const [worksheetDraft, setWorksheetDraft] = useState(() => checkpoint?.worksheet
    ? { problem, progress: restoreWorksheet(worksheetParts, checkpoint.worksheet) } : null);
  const worksheet = useMemo(() => worksheetParts.length
    ? worksheetDraft?.problem === problem ? worksheetDraft.progress : restoreWorksheet(worksheetParts)
    : null, [problem, worksheetDraft, worksheetParts]);
  const updateWorksheet = (progress: WorksheetProgress) => setWorksheetDraft({ problem, progress });
  const [workConfirmed, setWorkConfirmed] = useState(checkpoint?.workConfirmed ?? (context?.workConfirmed === true));
  const [lesson, setLesson] = useState<LessonResponse | null>(null);
  const [initialStart, setInitialStart] = useState(checkpoint?.initialStart);
  const initialRecovery = useRef(checkpoint?.initialStart);
  const initialPreparationDeadline = useRef<number | undefined>(checkpoint?.initialStart?.deadline);
  const [preparationDeadline, setPreparationDeadline] = useState<number>();
  const initialPreparing = !!lesson?.preparingMath && lesson.understandingSteps === 0;
  const acceptLesson = (result: LessonResponse) => {
    setLesson(result);
    if (!worksheet || result.status !== 'COMPLETE') return;
    setWorksheetDraft(current => {
      const progress = current?.problem === problem ? current.progress : null;
      if (!progress?.active || progress.completed.includes(progress.active)) return current;
      return { problem, progress: { ...progress, completed: [...progress.completed, progress.active] } };
    });
  };
  const [summaryStage, setSummaryStage] = useState<'summary' | 'solving' | undefined>();
  const [preparationPaused, setPreparationPaused] = useState(false);
  const [preparationCountdown, setPreparationCountdown] = useState<{ lesson: LessonResponse | null; remaining: number }>({ lesson: null, remaining: 0 });
  const [preparationPoll, setPreparationPoll] = useState(0);
  const [attempt, setAttempt] = useState('');
  const [openedChoiceStep, setOpenedChoiceStep] = useState<string>();
  const [questionDraft,setQuestionDraft]=useState('');
  const [answerEdited, setAnswerEdited] = useState(false);
  const [hintPage, setHintPage] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [focusedChoice, setFocusedChoice] = useState<string | null>(null);
  const [reviewedStep, setReviewedStep] = useState<(CompletedLessonStep & { question: string; choices: string[]; studentAnswer: string }) | null>(null);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<string[]>([]);
  const [fractionInput, setFractionInput] = useState(false);
  const [answerModeNotice, setAnswerModeNotice] = useState('');
  const answerModeDrafts = useRef({ number: '', fraction: '', showingFallback: false });
  const restoredAnswerModeDrafts = useRef<MathGuideCheckpoint['answerModeDrafts']>(undefined);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  const [tool, setTool] = useState<'audio' | 'ask' | 'menu' | 'work' | 'summary' | 'hint' | 'parent' | null>(null);
  const [busy, setBusy] = useState<GuideTask | null>(null);
  const [finishing, setFinishing] = useState<{ kind: 'read' | 'lesson'; id: number } | null>(null);
  const [error, setError] = useState(restoredPhotoRetryAt ? PHOTO_BUSY_MESSAGE : '');
  const [problemRejected, setProblemRejected] = useState(false);
  const [failedTask, setFailedTask] = useState<GuideTask | 'save' | null>(restoredPhotoRetryAt ? 'read' : null);
  const [photoNeedsCrop, setPhotoNeedsCrop] = useState(false);
  const [photoRetryAt, setPhotoRetryAt] = useState(restoredPhotoRetryAt);
  const [expired, setExpired] = useState(false);
  const [editing, setEditing] = useState<EditableField | null>(checkpoint ? checkpoint.editing : initialEdit ?? null);
  const [reviewFocused, setReviewFocused] = useState(checkpoint?.reviewFocused ?? false);
  const [reviewStarted, setReviewStarted] = useState(checkpoint?.reviewStarted ?? false);
  const hasWork = !!work.trim() || reading?.kind === 'MIXED' || reading?.kind === 'WORK';
  useQuizPreparation(quizPreparationKey, problem, !worksheet && problemConfirmed && !needsSourceClarification
    && !reviewStarted && (!hasWork || !!initialStart || !!lesson));
  const [workReviewCheckpoint, setWorkReviewCheckpoint] = useState<WorkReviewCheckpoint | null>(checkpoint?.workReview ?? null);
  const [autoStartReview, setAutoStartReview] = useState(!checkpoint?.reviewStarted);
  const [workOptionsOpen, setWorkOptionsOpen] = useState(false);
  const [saved, setSaved] = useState(checkpoint?.savedToHistory ?? false);
  const [saving, setSaving] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [restoring,setRestoring]=useState(true),[progressNotice,setProgressNotice]=useState('');
  const [resumeRetry, setResumeRetry] = useState(0);
  const progressDraft=useRef<LearningProgress|null>(null);
  const [lessonId,setLessonId] = useState(() => checkpoint?.lessonId || context?.lessonId || (typeof params.lessonId === 'string' ? params.lessonId : `lesson_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`));
  const requestId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const running = useRef(false);
  const active = useRef(true);
  const initialized = useRef(!!checkpoint?.reading || !!checkpoint?.editing || !!restoredPhotoRetryAt);
  const resumeProgress = useRef(checkpoint?.progress ?? null);
  const resumeRetryAt = useRef(0);
  const resumeController = useRef<AbortController | null>(null);
  const preparationController = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const answerInput = useRef<TextInputInstance>(null);
  const firstChoice = useRef<ViewInstance>(null);
  const stepHeading = useRef<ViewInstance>(null);
  const previousHistoryIndex = useRef<number | null>(null);
  const finalReadingAction = useRef<ViewInstance>(null);
  useEffect(()=>{
    const control = new AbortController();
    resumeController.current = control;
    const savedProgress = resumeRetry ? Promise.resolve(resumeProgress.current)
      : checkpointScope && !params.lessonId
      ? Promise.resolve(checkpoint?.progress ?? null)
      : checkpoint ? Promise.resolve(checkpoint.progress) : loadLearningProgress(owner);
    void savedProgress.then(async saved=>{
      const fromNotebook = Platform.OS === 'web' && params.notebookResume === '1' && params.lessonId === saved?.lessonId;
      if (control.signal.aborted || editing || (!checkpoint && !fromNotebook && work) || !saved || saved.problemText !== problem || saved.workText !== work
          || saved.lessonId !== (checkpoint?.lessonId ?? params.lessonId ?? saved.lessonId)) return;
      setProblemConfirmed(true);setWorkConfirmed(!!work);
      setLessonId(saved.lessonId);
      try{
        const resume = () => TutorService.resumeLesson(saved.sessionId, problem, control.signal);
        const result = await resume().catch(async (failure: TutorRequestFailure) => {
          const delay = Math.max(1000, retryAfterMs(failure.response?.headers?.['retry-after']));
          if (Platform.OS !== 'web' || control.signal.aborted || !recoverableTutorRequest(failure) || delay > 1500) throw failure;
          await quizWait(delay, control.signal);
          if (control.signal.aborted) throw failure;
          return resume();
        });
        if (control.signal.aborted) return;
        resumeProgress.current = null;
        const sameStep = result.sessionId === saved.sessionId
          && result.revision === saved.revision && result.stepIndex === saved.stepIndex;
        const restored = sameStep ? (checkpoint?.pendingAnswer ?? saved.attempt) : '';
        const asFraction = sameStep && checkpoint ? checkpoint.fractionInput
          : startsWithFraction(result.step) || (!result.step?.answerFormat && restored.includes('/'));
        if (sameStep && checkpoint) {
          restoredAnswerModeDrafts.current = checkpoint.answerModeDrafts;
          setHistoryIndex(checkpoint.historyIndex !== null && checkpoint.historyIndex < result.completed.length ? checkpoint.historyIndex : null);
          setHintOpen(checkpoint.hintOpen);
          setHintPage(Math.min(checkpoint.hintPage, Math.max(0, (result.revealedHints?.length ?? 1) - 1)));
          setAnswerEdited(checkpoint.answerEdited);
        }
        acceptLesson(result);
        if (!result.preparingMath || result.understandingSteps !== 0) setInitialStart(undefined);
        const understanding = result.understandingSteps ?? 0;
        setSummaryStage(sameStep ? saved.summaryStage
          : understanding > 0 && result.stepIndex === understanding ? 'summary' : undefined);
        setFractionInput(asFraction);
        setAttempt(asFraction && restored && !restored.includes('/') ? convertAnswerInput(restored, true) ?? restored : restored);
        setSubmittedAnswers(result.completed.map((item,index)=>checkedStudentAnswer(item,saved.completedAnswers?.[index])));
        setQuestionDraft(result.revision===saved.revision?saved.question||'':'');
        if (saved.reviewing && sameStep && (checkpoint || result.review) && result.completed.length) {
          const completed = result.completed[result.completed.length - 1];
          const review = { ...completed, ...result.review };
          setReviewedStep({ ...review, question: review.question || completed.title, choices: review.choices || [],
            studentAnswer: checkedStudentAnswer(review, saved.attempt) });
        }
        setProgressNotice('Đã khôi phục bước đang học của em.');
      } catch (failure) {
        if (control.signal.aborted) return;
        const error = failure as TutorRequestFailure;
        if (Platform.OS === 'web' && recoverableTutorRequest(error)) {
          resumeProgress.current = saved;
          resumeRetryAt.current = Date.now() + retryAfterMs(error.response?.headers?.['retry-after']);
          setProgressNotice('Chưa kết nối được với bài đang học. Em bấm Bắt đầu từng bước để tiếp tục.');
        } else {
          resumeProgress.current = null;
          setProgressNotice('Đề và bài làm đã được giữ. Em bắt đầu lại để mở phiên học mới nhé.');
        }
      }
    }).finally(() => { if (!control.signal.aborted) setRestoring(false); });
    return () => control.abort();
    // Initial source only; edits create a new lesson rather than restoring the old source.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[owner,resumeRetry]);
  useEffect(()=>{
    if(restoring||!lesson||!owner||editing||worksheet)return;
    const row:LearningProgress={version:1,at:Date.now(),lessonId,sessionId:lesson.sessionId,revision:lesson.revision,stepIndex:lesson.stepIndex,
      problemText:problem,workText:work,attempt:reviewedStep?.studentAnswer||attempt,question:questionDraft,reviewing:!!reviewedStep,completedAnswers:submittedAnswers,summaryStage};
    progressDraft.current=row;
    const timer=setTimeout(()=>{void saveLearningProgress(owner,row).catch(()=>setProgressNotice('Chưa lưu được tiến độ trên thiết bị. Em dùng nút lưu bài nhé.'));},350);
    return()=>clearTimeout(timer);
  },[owner,restoring,lesson,lessonId,problem,work,attempt,reviewedStep,editing,questionDraft,submittedAnswers,summaryStage,worksheet]);
  useEffect(()=>{
    const flush=()=>{const row=progressDraft.current;if(row&&owner)void saveLearningProgress(owner,row).catch(()=>{});};
    const listener=AppState.addEventListener('change',state=>{if(state!=='active')flush();});
    if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('pagehide',flush);
    return()=>{listener.remove();if(typeof window!=='undefined'&&window.removeEventListener)window.removeEventListener('pagehide',flush);flush();};
  },[owner]);
  const lessonSessionId = lesson?.sessionId;
  const lessonStepIndex = lesson?.stepIndex;
  useLayoutEffect(() => {
    answerModeDrafts.current = restoredAnswerModeDrafts.current ?? { number: '', fraction: '', showingFallback: false };
    restoredAnswerModeDrafts.current = undefined;
  }, [lessonSessionId, lessonStepIndex]);
  useLayoutEffect(() => {
    if (restoring || !checkpointScope || mathGuideScope(owner) !== checkpointScope) return;
    if (!reading && !problem && !work && !editing && !photoRetryAt) return;
    const progress: LearningProgress | null = lesson ? {
      version: 1, at: Date.now(), lessonId, sessionId: lesson.sessionId, revision: lesson.revision, stepIndex: lesson.stepIndex,
      problemText: problem, workText: work, attempt: reviewedStep?.studentAnswer || attempt,
      question: questionDraft, reviewing: !!reviewedStep, completedAnswers: submittedAnswers, summaryStage,
    } : resumeProgress.current;
    const savedCheckpoint = saveMathGuideCheckpoint(checkpointScope, checkpointRoute, {
      lessonId, quizPreparationKey, initialStart, photoRetryAt: photoRetryAt || undefined,
      reading, problem, work, workLines, problemConfirmed, sourceNeedsReview,
      workConfirmed, workImageCurrent, uncertainWork, problemPhoto: !!imageUri && problemImage === imageUri,
      workPhoto: !!imageUri && workImage === imageUri, editing, reviewStarted, reviewFocused,
      progress, historyIndex, hintOpen, hintPage, fractionInput, answerEdited, pendingAnswer: attempt, savedToHistory: saved,
      workReview: workReviewCheckpoint, answerModeDrafts: lesson ? answerModeDrafts.current : undefined,
      worksheet: worksheet ?? undefined,
    });
    if (!savedCheckpoint) setProgressNotice('Chưa lưu được tiến độ trên thiết bị. Em dùng nút lưu bài nhé.');
  }, [restoring, checkpointScope, checkpointRoute, owner, lesson, lessonId, quizPreparationKey, initialStart, photoRetryAt, reading, problem, work,
    workLines, problemConfirmed, sourceNeedsReview, workConfirmed, workImageCurrent, uncertainWork,
    imageUri, problemImage, workImage, editing, reviewStarted, reviewFocused, attempt, questionDraft, reviewedStep,
    submittedAnswers, summaryStage, historyIndex, hintOpen, hintPage, fractionInput, answerEdited, saved, workReviewCheckpoint, worksheet]);
  const calculationPosition = useRef(0);
  const lessonPosition = useRef(0);
  const invalidPhoto = reading && ['MULTIPLE', 'UNREADABLE'].includes(reading.kind);
  const transcribedText = reading?.kind === 'UNREADABLE' ? reading.transcribedText?.trim() : undefined;
  const unreadablePhotoTitle = reading?.needsCrop ? 'Ảnh cần chọn vùng nhỏ hơn'
    : reading?.kind === 'MULTIPLE' ? 'Ảnh có nhiều bài toán' : 'Chưa đọc được đề từ ảnh này';
  const unreadablePhotoMessage = reading?.needsCrop ? 'Em chọn từng bài để mình đọc đủ đề và hình vẽ.'
    : 'Em chọn ảnh có trọn đề bài hoặc nhập đề bằng chữ nhé.';
  const preparationWork = workConfirmed && !work.includes('[?]') ? work : '';
  useEffect(() => {
    if (!owner || restoring || lesson || initialStart || editing || busy || invalidPhoto || work || worksheet || needsSourceClarification || (sourceNeedsReview && !problemConfirmed) || problem.trim().length < 3 || problem.includes('[?]')) return;
    const abort = new AbortController();
    // Private preparation starts while the pupil reviews the transcription.
    // It returns no lesson; the normal Start action still requires confirmation.
    void TutorService.prepareLesson(problem.trim(), preparationWork, abort.signal).catch(() => {});
    return () => abort.abort();
  }, [owner, restoring, problem, preparationWork, work, worksheet, editing, invalidPhoto, lesson, initialStart, busy, needsSourceClarification, sourceNeedsReview, problemConfirmed]);
  const divisionLines = workLines.filter(line => line.division);
  const divisionLine = !invalidPhoto && divisionLines.length === 1 ? divisionLines[0] : null;
  const division = divisionLine?.division;
  const publishedStep = lesson?.step;
  const step = publishedStep && publishedStep.kind !== 'UNDERSTAND' && lesson?.revealedHints == null ? {
    ...publishedStep, explanation: 'Em xác định đại lượng cần tìm rồi nhập kết quả của bước này.', guidance: [], workExcerpt: '',
  } : publishedStep;
  const changeAttempt = (value: string) => {
    answerModeDrafts.current.showingFallback = false;
    setAttempt(value); setAnswerEdited(true); setAnswerModeNotice('');
  };
  const changeAnswerMode = (mode: boolean) => {
    if (mode === fractionInput) return;
    const drafts = answerModeDrafts.current;
    drafts[fractionInput ? 'fraction' : 'number'] = attempt;
    const nextDraft = drafts[mode ? 'fraction' : 'number'];
    const converted = drafts.showingFallback ? null : convertAnswerInput(attempt, mode);
    setAttempt(converted ?? nextDraft);
    setAnswerModeNotice(converted === null && attempt.trim()
      ? `Mỗi kiểu nhập giữ bản nháp riêng. ${nextDraft ? 'Đã khôi phục bản nháp' : 'Em có thể nhập'} ${mode ? 'phân số' : 'số'} hoặc chuyển lại để xem câu trả lời vừa nhập.` : '');
    drafts.showingFallback = converted === null && !drafts.showingFallback;
    setFractionInput(mode); setAnswerEdited(true);
  };
  const currentViewIndex = Math.max(0, (lessonStepIndex ?? 0) - (reviewedStep ? 1 : 0));
  const historicalStep = historyIndex === null ? undefined : lesson?.completed[historyIndex];
  const viewingHistory = !!historicalStep;
  const displayedReview = historicalStep ? { ...historicalStep, question: historicalStep.question || historicalStep.title,
    choices: historicalStep.choices || [], studentAnswer: checkedStudentAnswer(historicalStep, submittedAnswers[historyIndex!]) } : reviewedStep;
  const visibleStepIndex = viewingHistory ? historyIndex! : currentViewIndex;
  const hintPages = lesson?.revealedHints ?? [];
  const hintCount = hintPages.length;
  const hintLimit = lesson?.revealedHints == null ? 0 : lesson.hintCount ?? 0;
  const visibleHint = hintOpen ? hintPages[hintPage] || '' : '';
  const showCalculation = !!step?.expression && hintPage >= 1 && hintCount > hintPage;
  const shortCalculationHint = height <= 740 && showCalculation && !displayedReview ? visibleHint : '';
  useEffect(() => {
    if (!shortCalculationHint) return;
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({
      y: Math.max(0, lessonPosition.current + calculationPosition.current - 6), animated: false,
    }));
    return () => cancelAnimationFrame(frame);
  }, [shortCalculationHint]);
  const fractionDenominator = fractionInput ? attempt.split('/')[1] || '' : '';
  const validAttempt = !!attempt.trim() && (!fractionInput || /^-?\d+\/[1-9]\d*$/.test(attempt));
  const understanding = lesson?.understandingSteps ?? 0;
  const problemSummary = useMemo(() => !worksheet && problemConfirmed && !needsSourceClarification
    ? summarizeConfirmedProblem(problem) : undefined, [worksheet, problemConfirmed, needsSourceClarification, problem]);
  const lessonSummary = problemSummary && (lesson?.summary ?? problemSummary);
  const atReadingBoundary = !!lesson && !!lessonSummary && understanding > 0 && lesson.stepIndex === understanding;
  const readyForSummary = !!lesson && !lesson.preparingMath && (
    (understanding === 0 && lesson.stepIndex === 0)
    || (atReadingBoundary && lesson.status === 'READY' && !reviewedStep)
  );
  const summaryVisible = !!lesson && !!lessonSummary && !viewingHistory && !editing
    && (summaryStage === 'summary' || (summaryStage !== 'solving' && readyForSummary));
  const solutionVisible = lesson?.status === 'COMPLETE' && !displayedReview && !step && !editing && !viewingHistory;
  useEffect(() => {
    if (Platform.OS !== 'web' || !owner || restoring || editing || lesson?.status !== 'COMPLETE') return;
    const worksheetPart = worksheetParts.find(part => part.label === worksheet?.active);
    if (worksheet && !worksheetPart) return;
    let current = true;
    const completed = lesson.completed.filter(row => row.kind !== 'UNDERSTAND');
    const conclusion = lesson.conclusion ? '\n' + lesson.conclusion : '';
    const recap = completedNarration(completed).join('\n').slice(0, Math.max(0, 2000 - conclusion.length)) + conclusion.slice(0, 2000);
    void saveCompletedLesson(owner, { id: worksheet ? `part_${lesson.sessionId}` : lessonId,
      timestamp: Date.now(), problemText: worksheetPart ? `Điền số thích hợp vào chỗ trống: ${worksheetPart.text}` : problem, workText: work, reflection: recap.trim(),
      reviewedSteps: lesson.completed.length, ...(worksheet ? { worksheet: true } : { problemSummary: lessonSummary }) })
      .then(() => { if (current) setHistoryError(false); })
      .catch(() => { if (current) setHistoryError(true); });
    return () => { current = false; };
  }, [owner, restoring, editing, lesson, lessonSummary, worksheet, worksheetParts, lessonId, problem, work]);
  const activePartIndex = worksheet?.active ? worksheet.order.indexOf(worksheet.active) : -1;
  const nextPart = worksheet && activePartIndex >= 0
    ? [...worksheet.order.slice(activePartIndex + 1), ...worksheet.order.slice(0, activePartIndex)]
      .find(label => !worksheet.completed.includes(label))
    : undefined;
  const skippedParts = worksheet ? worksheetParts.filter(part =>
    !worksheet.order.includes(part.label) && !worksheet.completed.includes(part.label)).length : 0;
  const choiceStep = lesson && step?.kind === 'MATH' && step.choices.length && step.guidance?.length
    ? `${lesson.sessionId}:${lesson.stepIndex}` : undefined;
  const teachBeforeChoices = choiceStep !== undefined && openedChoiceStep !== choiceStep
    && !lesson?.completed.some(item => item.kind !== 'UNDERSTAND') && lesson?.status !== 'TRY_AGAIN';
  const workedSteps = lesson?.completed.filter(item => item.expression) ?? [];
  const narrationParts = summaryVisible && lessonSummary ? ['Đề bài đã cho.', ...lessonSummary.givens, 'Điều cần tìm.', lessonSummary.question]
    : displayedReview ? completedNarration([displayedReview]) : step ? stepNarration(step, visibleHint)
    : lesson ? completedNarration(lesson.completed.filter(item => item.kind !== 'UNDERSTAND')) : [];
  const preparedCurriculumSpeech = !!getCurriculumProblem(problem);
  useNarrationPreparation(owner && lesson && !(Platform.OS === 'web' && preparedCurriculumSpeech) ? { sessionId: lesson.sessionId, revision: lesson.revision,
    ...(preparedCurriculumSpeech ? { useFallback: true } : {}) } : null, narrationParts,
    { warmBoth: Platform.OS === 'web' && isRiceReviewPrompt(problem) });
  const lastReadingIndex = Math.max(0, understanding - 1);
  const showReadingContinue = atReadingBoundary && !viewingHistory && !summaryVisible;
  useEffect(() => {
    if (!lessonSessionId) return;
    const frame = requestAnimationFrame(() => {
      if (Platform.OS === 'web' && showReadingContinue) {
        // The feedback can push the action below the visible scroll area.
        // Reveal it without moving keyboard focus or covering the tools dock.
        (finalReadingAction.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
      } else {
        scroll.current?.scrollTo({ y: 0, animated: false });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [lessonSessionId, lessonStepIndex, showReadingContinue]);
  useLayoutEffect(() => {
    if (historyIndex === previousHistoryIndex.current) return;
    previousHistoryIndex.current = historyIndex;
    // Focus after the new card mounts, in both directions, before another keypress.
    if (Platform.OS === 'web') stepHeading.current?.focus();
  }, [historyIndex]);
  const showHistory = (index: number | null) => {
    if (busy || (index !== null && (!lesson || index < 0 || index >= lesson.completed.length || index >= currentViewIndex))) return;
    setTool(null); setHistoryIndex(index); Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const returnFromTool = () => {
    setTool(null);
    if (displayedReview) stepHeading.current?.focus();
    else if (step?.choices.length) firstChoice.current?.focus();
    else answerInput.current?.focus();
  };
  const cancel = () => {
    requestId.current += 1; controller.current?.abort(); controller.current = null; running.current = false; setBusy(null); setFinishing(null);
  };
  const failureMessage = useCallback((failure: any, task?: GuideTask) => {
    const status = failure?.response?.status;
    const code = failure?.response?.data?.error?.code ?? failure?.code;
    const timedOut = failure?.code === 'ECONNABORTED' || failure?.code === 'ETIMEDOUT' || code === 'TUTOR_TIMEOUT';
    if (status === 401) {
      setExpired(true); setError('Phiên học đã hết hạn. Em đăng nhập lại để tiếp tục nhé.');
    } else if (task === 'read') {
      if (status === 413 || code === 'IMAGE_TOO_LARGE') {
        setPhotoNeedsCrop(true);
        setError('Ảnh hơi lớn. Em chọn vùng nhỏ hơn hoặc nhập đề bằng chữ nhé.');
      } else if ([400, 415, 422].includes(status)) {
        setPhotoNeedsCrop(true);
        setError('Mình chưa mở được ảnh này. Em chọn lại vùng bài toán hoặc nhập đề bằng chữ nhé.');
      } else if (timedOut || status === 504) {
        setError('Đọc ảnh lâu hơn dự kiến. Ảnh vẫn được giữ để em thử lại hoặc nhập đề bằng chữ.');
      } else if (status === 429 || code === 'TUTOR_RATE_LIMITED' || code === 'TUTOR_BUSY') {
        setError(PHOTO_BUSY_MESSAGE);
      } else {
        setError('Chưa đọc được ảnh lúc này. Ảnh của em vẫn được giữ để em thử lại hoặc nhập đề bằng chữ.');
      }
    } else if ([409, 410].includes(status)) {
      setInitialStart(undefined); setLesson(null); setError('Bài học đã hết phiên. Đề và bài làm vẫn ở đây; em bắt đầu lại nhé.');
    } else if ([400, 422].includes(status)) {
      setProblemRejected(task === 'lesson');
      setError('Đề bài còn thiếu hoặc có chỗ chưa rõ. Em kiểm tra lại lời văn, số và câu hỏi nhé.');
    } else if (timedOut) {
      setError('Phần hướng dẫn chưa kịp chuẩn bị trong thời gian chờ. Đề và bài làm vẫn được giữ; em thử lại nhé.');
    } else if (status === 503 || status === 429) {
      setError(code === 'TUTOR_RATE_LIMITED' || code === 'TUTOR_BUSY' || status === 429
        ? 'Đang có nhiều yêu cầu. Em chờ một chút rồi thử lại; đề và bài làm vẫn được giữ.'
        : code === 'LESSON_VALIDATION_FAILED'
          ? 'Bản hướng dẫn vừa tạo chưa đạt kiểm tra nên mình chưa mở cho em. Đề và bài làm vẫn được giữ; em thử lại nhé.'
          : 'Mình chưa chuẩn bị được hướng dẫn lúc này. Bài của em vẫn ở đây; em thử lại nhé.');
    } else setError('Chưa kết nối được lúc này. Bài của em vẫn ở đây, em thử lại nhé.');
  }, [setExpired, setError]);
  const run = useCallback(async <T,>(kind: GuideTask, task: (signal: AbortSignal) => Promise<T>, apply: (value: T) => void) => {
    if (running.current || expired) return;
    const id = ++requestId.current; const abort = new AbortController();
    controller.current = abort; running.current = true; setBusy(kind); setFinishing(null); setError(''); setFailedTask(null); setPhotoNeedsCrop(false); setProblemRejected(false);
    try {
      const result = await task(abort.signal);
      if (active.current && id === requestId.current) {
        apply(result);
        if (kind === 'read') setFinishing({ kind, id });
      }
    } catch (failure) {
      if (__DEV__ && !abort.signal.aborted) {
        console.warn('[MATH_TUTOR_REQUEST_FAILED]', { stage: kind, status: (failure as any)?.response?.status, code: (failure as any)?.code });
      }
      if (active.current && id === requestId.current && !abort.signal.aborted) { setFailedTask(kind); failureMessage(failure, kind); }
    } finally {
      if (active.current && id === requestId.current) { running.current = false; controller.current = null; setBusy(null); }
    }
  }, [expired, failureMessage, setError]);
  const web = Platform.OS === 'web';
  const preparationStatus = lesson?.status;
  const preparationSession = lesson?.preparingMath && !lesson.step ? lesson.sessionId : undefined;
  const preparationRevision = lesson?.revision;
  const preparationRetryDelay = lesson?.retryAfterSeconds || 0;
  const preparationState = useRef({ status: preparationStatus, retryDelay: preparationRetryDelay });
  useEffect(() => {
    preparationState.current = { status: preparationStatus, retryDelay: preparationRetryDelay };
  }, [preparationStatus, preparationRetryDelay]);
  const preparationRetrySeconds = preparationCountdown.lesson === lesson ? preparationCountdown.remaining : preparationRetryDelay;
  useEffect(() => {
    if (!preparationRetryDelay) return;
    const until = Date.now() + preparationRetryDelay * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setPreparationCountdown({ lesson, remaining });
      if (!remaining) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [preparationRetryDelay, lesson]);
  useEffect(() => {
    if (!preparationSession || preparationRevision === undefined) return;
    const abort = new AbortController();
    preparationController.current = abort;
    let timer: ReturnType<typeof setTimeout>;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let transientFailures = 0;
    const now = Date.now();
    const deadline = (initialPreparing ? initialPreparationDeadline.current : undefined) ?? now + LESSON_WAIT_MS;
    const maxWait = Math.max(0, deadline - now);
    const stopWaiting = () => {
      abort.abort();
      clearTimeout(timer);
      if (active.current) setPreparationPaused(true);
    };
    const nextPollDelay = (retry: boolean, retryAfterSeconds = 0) => retry ? Math.max(1000, retryAfterSeconds * 1000) : 1000;
    const poll = async (retry: boolean) => {
      if (abort.signal.aborted || !active.current) return;
      // Leave enough time for a new job or keep polling the current session only.
      const canRetry = retry && (!web || deadline - Date.now() >= 10000);
      try {
        const result = await TutorService.lessonPreparation({ sessionId: preparationSession, revision: preparationRevision }, canRetry, abort.signal);
        if (abort.signal.aborted || !active.current) return;
        transientFailures = 0;
        setPreparationPaused(false);
        setLesson(current => current?.sessionId === preparationSession && current.revision === preparationRevision ? result : current);
        if (!result.preparingMath) {
          if (initialPreparing) setInitialStart(undefined);
          clearTimeout(timeout);
          setFractionInput(startsWithFraction(result.step));
          return;
        }
        if (web && result.status === 'UNAVAILABLE') {
          stopWaiting();
          clearTimeout(timeout);
          return;
        }
        const shouldRetry = result.status === 'RETRYABLE' || (!web && result.status === 'UNAVAILABLE');
        if (shouldRetry || result.status === 'PREPARING') {
          const delay = nextPollDelay(shouldRetry, result.retryAfterSeconds);
          if (Date.now() + delay < deadline) timer = setTimeout(() => void poll(shouldRetry), delay);
        }
      } catch (failure) {
        if (abort.signal.aborted || !active.current) return;
        const error = failure as TutorRequestFailure;
        const delay = Math.max(retryAfterMs(error.response?.headers?.['retry-after']), Math.min(4000, 1000 * ++transientFailures));
        if (recoverableTutorRequest(error)) {
          if (Date.now() + delay < deadline) timer = setTimeout(() => void poll(retry), delay);
        } else {
          clearTimeout(timeout);
          setPreparationPaused(true);
          setFailedTask('lesson');
          failureMessage(failure, 'lesson');
        }
      }
    };
    const { status, retryDelay } = preparationState.current;
    const retry = status === 'RETRYABLE' || (!web && status === 'UNAVAILABLE');
    const firstDelay = retry ? nextPollDelay(true, retryDelay) : 500;
    setPreparationDeadline(deadline);
    const unavailable = web && status === 'UNAVAILABLE';
    timeout = setTimeout(stopWaiting, unavailable ? 0 : maxWait);
    if (!unavailable && firstDelay < maxWait) timer = setTimeout(() => void poll(retry), firstDelay);
    return () => { abort.abort(); clearTimeout(timer); clearTimeout(timeout); };
  }, [failureMessage, initialPreparing, preparationSession, preparationRevision, preparationPoll, web]);
  const retryPreparation = () => {
    if (!lesson || (preparationRetrySeconds > 0)) return;
    void run('answer', signal => TutorService.lessonPreparation(lesson, true, signal), result => {
      const retryDelay = result.retryAfterSeconds || 0;
      preparationState.current = { status: result.status, retryDelay };
      acceptLesson(result);
      if (web && retryDelay > 0 && result.status === 'UNAVAILABLE') {
        setPreparationPaused(true);
        return;
      }
      if (initialPreparing && result.preparingMath) {
        const deadline = Date.now() + LESSON_WAIT_MS;
        initialPreparationDeadline.current = deadline;
        setPreparationDeadline(deadline);
        setInitialStart(current => current ? { ...current, deadline } : current);
      }
      setPreparationPaused(web && result.status === 'UNAVAILABLE');
      if (!web || result.status !== 'UNAVAILABLE') setPreparationPoll(value => value + 1);
      setFractionInput(startsWithFraction(result.step));
    });
  };
  const inspectPhoto = useCallback(async () => {
    if (!photoAllowed) return;
    await run('read', async signal => {
      const deadline = Date.now() + OCR_WAIT_MS;
      const cooldown = Math.min(photoRetryAt, deadline) - Date.now();
      if (cooldown > 0) {
        await quizWait(cooldown, signal);
        if (Date.now() >= deadline) {
          throw Object.assign(new Error(PHOTO_BUSY_MESSAGE), { code: 'TUTOR_RATE_LIMITED' });
        }
      }
      if (draft) await imageDraftPersistence.beginProcessing(draft);
      if (signal.aborted) throw new Error('Cancelled');
      const identity = await tokenStorage.getSessionId();
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await TutorService.inspect(imageUri, true, signal, identity, Math.max(1, deadline - Date.now()));
        } catch (failure) {
          const { code: networkCode, response } = failure as {
            code?: string;
            response?: { status: number; headers?: Record<string, string>; data?: { error?: { code?: string } } };
          };
          const code = response?.data?.error?.code;
          const retryable = [429, 502, 504].includes(response?.status ?? 0)
            || response?.status === 503 && (!code || ['TUTOR_BUSY', 'TUTOR_TIMEOUT', 'TUTOR_RATE_LIMITED', 'TUTOR_UNAVAILABLE'].includes(code))
            || !response && ['ERR_NETWORK', 'ETIMEDOUT', 'ECONNABORTED'].includes(networkCode ?? '');
          if (signal.aborted || !retryable) throw failure;
          const retryAfter = retryAfterMs(response?.headers?.['retry-after']);
          if (web && retryAfter > 0) setPhotoRetryAt(Date.now() + retryAfter);
          const delay = Math.max(Math.min(8000, 1000 * 2 ** attempt) + Math.random() * 250, retryAfter);
          const remaining = deadline - Date.now();
          if (remaining > 0) await quizWait(Math.min(delay, remaining), signal);
          if (signal.aborted || Date.now() >= deadline) throw failure;
        }
      }
    }, result => {
      setPhotoRetryAt(0);
      recognitionDraftStore.updateDraft({ processingStarted: false, recoveredAfterReload: false });
      // The Web checkpoint stores text only; the existing masked-photo store retains the preview.
      if (Platform.OS !== 'web') void imageDraftPersistence.complete();
      const combined = Platform.OS === 'web' && context?.purpose !== 'ADD_WORK' && result.kind === 'MULTIPLE'
        && result.questions && combineUnitWorksheet(result.questions);
      if (combined) {
        result = { kind: 'PROBLEM', problemText: combined, lines: [], needsProblem: false,
          problemNeedsReview: result.questions?.some(question => question.uncertain) };
      }
      setReading(result); setLesson(null);
      if (['MULTIPLE', 'UNREADABLE'].includes(result.kind)) return;
      const workRead = result.kind === 'WORK' || result.kind === 'MIXED';
      const text = workRead ? result.lines.map(row => row.text).join('\n') : '';
      if (context?.purpose === 'ADD_PROBLEM') {
        // A worked page is not silently treated as an original question.
        if (!result.problemText.trim()) { setFailedTask('read'); setPhotoNeedsCrop(true); setError('Ảnh này chưa có đề bài. Em chụp phần câu hỏi nhé.'); return; }
        setProblem(result.problemText); setProblemImage(imageUri); setProblemConfirmed(false);
        setSourceNeedsReview(result.problemNeedsReview === true);
      } else if (context?.purpose === 'ADD_WORK') {
        if (!workRead) { setFailedTask('read'); setPhotoNeedsCrop(true); setError('Ảnh này chưa có phần em đã làm. Em chụp bài làm nhé.'); return; }
        setWork(text); setWorkImage(imageUri); setWorkImageCurrent(true); setWorkLines(result.lines); setUncertainWork(result.lines.some(row => row.uncertain)); setWorkConfirmed(false);
      } else {
        setProblem(draft?.problemText || result.problemText);
        setSourceNeedsReview(!draft?.problemText && result.problemNeedsReview === true);
        setProblemConfirmed(false); setWorkConfirmed(false);
        setWork(text); setWorkLines(workRead ? result.lines : []); setUncertainWork(workRead && result.lines.some(row => row.uncertain));
        if (workRead) { setWorkImage(imageUri); setWorkImageCurrent(true); }
        if (result.problemText) setProblemImage(imageUri);
      }
    });
  }, [photoAllowed, photoRetryAt, imageUri, context?.purpose, draft, run, setError, setWorkConfirmed, web]);

  useFocusEffect(useCallback(() => {
    active.current = true;
    return () => { active.current = false; requestId.current += 1; controller.current?.abort(); running.current = false; };
  }, []));
  useFocusEffect(useCallback(() => {
    if (!initialized.current && photoAllowed) { initialized.current = true; void inspectPhoto(); }
  }, [photoAllowed, inspectPhoto]));

  const capture = (purpose?: 'ADD_PROBLEM' | 'ADD_WORK') => {
    cancel();
    if (purpose) {
      const pending: ImageDraft = { rawUri: '', uri: '', width: 0, height: 0, mimeType: 'image/jpeg', filename: 'pending.jpg', mode: 'MATH_TUTOR',
        lessonContext: { purpose, problemText: problem, workText: work, workImageUri: workImage, workImageCurrent, workLines, problemImageUri: problemImage,
          lessonId, uncertainWork, problemConfirmed, problemNeedsReview: sourceNeedsReview, workConfirmed, quizPreparationKey } };
      recognitionDraftStore.setDraft(pending);
    } else recognitionDraftStore.clearDraft();
    router.push({ pathname: '/camera' as any, params: { mode: 'MATH_TUTOR' } });
  };
  const start = (part?: string, resumedDeadline?: number) => {
    if (restoring || running.current || needsSourceClarification || problem.trim().length < 3 || problem.includes('[?]') || !problemConfirmed) return;
    const pendingResume = resumeProgress.current;
    if (web && !lesson && !worksheet && pendingResume?.problemText === problem && pendingResume.workText === work) {
      const seconds = Math.ceil((resumeRetryAt.current - Date.now()) / 1000);
      if (seconds > 0) {
        setProgressNotice(`Đề và phần em đã làm vẫn được giữ. Em có thể thử lại sau ${seconds} giây.`);
        return;
      }
      setRestoring(true);
      setResumeRetry(value => value + 1);
      return;
    }
    const selected = worksheetParts.find(item => item.label === (part ?? worksheet?.active));
    if (worksheet && (!selected || !worksheet.order.includes(selected.label))) return;
    resumeProgress.current = null;
    if (worksheet && selected) {
      updateWorksheet({ ...worksheet, active: selected.label, paused: false });
      setLesson(null);
    }
    setTool(null);
    Keyboard.dismiss();
    const confirmedWork = workConfirmed && !work.includes('[?]') ? work : '';
    const operation = {
      id: initialStart?.part === selected?.label ? initialStart?.id ?? submissionId() : submissionId(),
      deadline: resumedDeadline ?? Date.now() + LESSON_WAIT_MS,
      retryAt: initialStart?.part === selected?.label ? initialStart?.retryAt : undefined,
      part: selected?.label,
    };
    setInitialStart(operation);
    void run('lesson', async signal => {
      const confirmation = { problemConfirmed, workConfirmed: !!confirmedWork, guidedUnderstanding: true, startWithReading: true,
        ...(selected ? { worksheetPart: selected.label } : {}), operationId: operation.id };
      const identity = await tokenStorage.getSessionId();
      const timeout = { code: 'ETIMEDOUT' };
      const cooldown = Math.min(operation.deadline, operation.retryAt ?? 0) - Date.now();
      if (cooldown > 0) await quizWait(cooldown, signal);
      for (let delay = 1000; !signal.aborted; delay = Math.min(delay * 2, 5000)) {
        const remaining = operation.deadline - Date.now();
        if (remaining <= 0) throw timeout;
        try {
          return await TutorService.startLesson(problem, confirmedWork, confirmation, signal, Math.min(remaining, 9000), identity);
        } catch (error) {
          const failure = error as TutorRequestFailure;
          if (signal.aborted || !recoverableTutorRequest(failure)) throw error;
          const retryAfter = retryAfterMs(failure.response?.headers?.['retry-after']);
          if (retryAfter > 0) setInitialStart(current => current?.id === operation.id
            ? { ...current, retryAt: Date.now() + retryAfter } : current);
          const wait = Math.min(operation.deadline - Date.now(), Math.max(delay + Math.random() * 250, retryAfter || 0));
          if (wait <= 0) throw error;
          await quizWait(wait, signal);
          if (Date.now() >= operation.deadline) throw error;
        }
      }
      throw timeout;
    }, result => {
      initialPreparationDeadline.current = operation.deadline;
      if (!result.preparingMath || result.understandingSteps !== 0) setInitialStart(undefined);
      setProgressNotice('');
      acceptLesson(result); setSummaryStage(undefined); setReviewedStep(null); setHistoryIndex(null); setSubmittedAnswers([]); setAttempt(''); setAnswerEdited(false); setAnswerModeNotice(''); setSaved(false);
      setFractionInput(startsWithFraction(result.step));
      setHintPage(0); setHintOpen(false); setFocusedChoice(null);
    });
  };
  useEffect(() => {
    if (restoring || !initialRecovery.current || !problemConfirmed || editing) return;
    const pending = initialRecovery.current;
    initialRecovery.current = undefined;
    if (!lesson && !resumeProgress.current) start(pending.part, pending.deadline);
  });
  const leaveWorksheetPart = (paused: boolean) => {
    if (!worksheet) return;
    cancel();
    resumeProgress.current = null;
    setLesson(null); setTool(null); setReviewedStep(null); setAttempt(''); setHistoryIndex(null);
    updateWorksheet({ ...worksheet, active: null, paused });
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
  };
  const onHasSolution = () => {
    if (busy || expired || restoring || unreadReviewProblem(problem) || unreadReviewWorkLines(work).length || sourceClarification(problem)) return;
    if (work && work.trim()) {
      setWorkReviewCheckpoint(null);
      setAutoStartReview(true);
      setProblemConfirmed(true);
      setWorkConfirmed(true);
      setReviewStarted(true);
      setReviewFocused(true);
      setError('');
      requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
    } else if (Platform.OS === 'web') {
      setWorkOptionsOpen(true);
    } else {
      Alert.alert(
        'Bài đã làm',
        'Ảnh hiện tại chưa nhận diện được phần bài giải viết tay của em. Em hãy chụp lại ảnh trọn vẹn cả đề bài và bài giải nhé!',
        [
          { text: 'Chụp lại cả đề và bài giải', onPress: () => capture() },
          { text: 'Nhập bài làm bằng chữ', onPress: () => edit('work') },
          { text: 'Đóng', style: 'cancel' },
        ]
      );
    }
  };
  const answer = (value: string, hint = false) => {
    if (!lesson || viewingHistory || running.current || expired || (hint ? hintCount >= hintLimit
      : !value.trim() || (!step?.choices.length && fractionInput && !/^-?\d+\/[1-9]\d*$/.test(value)))) return;
    void run(hint ? 'hint' : 'answer', signal => TutorService.answerLesson(lesson, value, hint, signal), result => {
      // Retain already displayed questions during a rolling server upgrade too.
      const completed = result.completed.map((item, index) => {
        const previous = index === lesson.stepIndex ? lesson.step : lesson.completed[index];
        return !item.question && previous?.question ? { ...item, question: previous.question, choices: previous.choices || [] } : item;
      });
      acceptLesson({ ...result, completed });
      setAnswerEdited(false);
      if (hint && result.status === 'HINT' && result.revealedHints?.length) {
        setHintPage(result.revealedHints.length - 1);
        setHintOpen(true);
      }
      if (result.stepIndex !== lesson.stepIndex) {
        setHistoryIndex(null);
        setAnswerModeNotice('');
        setSubmittedAnswers(result.completed.map((item, index) => index === lesson.stepIndex ? value : submittedAnswers[index] || item.answer));
        setQuestionDraft('');
        setHintPage(0); setHintOpen(false); setFocusedChoice(null);
        setFractionInput(startsWithFraction(result.step));
        setReviewedStep({ ...result.completed[result.completed.length - 1], question: lesson.step?.question || '',
          choices: [...(lesson.step?.choices || [])], studentAnswer: value });
      }
      setSaved(false);
    });
  };
  const archive = async () => {
    if (saving || (!problem.trim() && !work)) return;
    setSaving(true);
    if (Platform.OS === 'web') { setError(''); setFailedTask(null); }
    try {
      await saveLesson(owner, { id: lessonId, timestamp: Date.now(), problemText: problem, workText: work,
        reflection: lesson?.completed.filter(row => row.expression).map(row => `${row.solutionSentence || row.title}\n${row.expression} = ${row.answer} ${row.unit}`).join('\n').slice(0, 2000) || '',
        reviewedSteps: lesson?.completed.length ?? 0, ...(worksheet ? { worksheet: true } : { problemSummary: lessonSummary }) });
      if (active.current) setSaved(true);
    } catch { if (active.current) { setFailedTask('save'); setError('Chưa lưu được bài. Em thử lại nhé.'); } }
    finally { if (active.current) setSaving(false); }
  };
  const edit = (field: 'problem' | 'work') => {
    if (web) {
      resumeController.current?.abort();
      preparationController.current?.abort();
      initialRecovery.current = undefined;
      initialPreparationDeadline.current = undefined;
      setRestoring(false);
      setProgressNotice('');
      setPreparationPaused(false);
      setPreparationDeadline(undefined);
      setReviewedStep(null);
      setHistoryIndex(null);
      setSubmittedAnswers([]);
      setSummaryStage(undefined);
      setAttempt('');
      setAnswerEdited(false);
      setAnswerModeNotice('');
      setQuestionDraft('');
      setHintOpen(false);
      setHintPage(0);
      setTool(null);
      setFocusedChoice(null);
      setOpenedChoiceStep(undefined);
      restoredAnswerModeDrafts.current = undefined;
      // A new source must not replace a previously archived lesson under its old ID.
      if (lesson || resumeProgress.current || initialStart || saved || params.lessonId || reviewStarted) {
        setLessonId('lesson_' + submissionId());
        setQuizPreparationKey(submissionId());
      }
    }
    resumeProgress.current = null;
    setWorkReviewCheckpoint(null);
    cancel(); setInitialStart(undefined); setError(''); setEditing(field); setLesson(null); setSaved(false); setReviewFocused(false); setReviewStarted(false);
    if (field === 'problem') {
      setProblemConfirmed(false);
      if (web && work) setWorkConfirmed(false);
      setWorksheetDraft(null);
    }
    else { setWorkConfirmed(false); setWorkLines([]); setWorkImageCurrent(false); }
  };
  const editTranscribedText = () => {
    if (!transcribedText) return;
    if (context?.purpose === 'ADD_WORK') {
      edit('work');
      setWork(transcribedText);
      setWorkImage(imageUri);
    } else {
      edit('problem');
      setProblem(transcribedText);
      setProblemImage(imageUri);
    }
  };
  const sourceRows = workReviewLines(work);
  // A changed/flattened transcription cannot reuse physical boxes from an older image reading.
  const boundLines = workLines.length === sourceRows.length && workLines.every((line, index) => trimWorkReviewLine(line.text) === sourceRows[index] && !line.division)
    ? workLines : sourceRows.map(text => ({ text, box: null, uncertain: text.includes('[?]') }));
  // The pupil has explicitly checked these readable symbols; keep the original OCR flags in workLines.
  const evidenceLines = workConfirmed && !work.includes('[?]') ? boundLines.map(line => ({ ...line, uncertain: false })) : boundLines;
  const workReviewMode = !!work && !division && !lesson;
  const showWorkReviewPreparation = workReviewMode && !!problem && !editing && !reviewFocused && !invalidPhoto;

  const openHint = () => {
    if (hintCount) { setHintOpen(true); return; }
    if (lesson?.revealedHints != null) { answer('', true); return; }
    if (!lesson) return;
    void run('hint', signal => TutorService.resumeLesson(lesson.sessionId, problem, signal), result => {
      acceptLesson(result);
      setFractionInput(startsWithFraction(result.step));
      if (result.revealedHints == null || !result.hintCount) {
        setFailedTask('hint');
        setError('Chưa mở được gợi ý cho phiên này. Em thử lại hoặc mở lại bài để tiếp tục nhé.');
      } else if (result.revealedHints.length) {
        setHintPage(0); setHintOpen(true);
      } else {
        setProgressNotice('Đã chuẩn bị gợi ý. Em chạm Gợi ý cách làm để xem nhé.');
      }
    });
  };
  const preparationProgressLabel = 'Đang chuẩn bị các bước giải';
  const preparationProgress = web
    ? <TaskProgress steps={['Đã hiểu đề', preparationProgressLabel, 'Bắt đầu giải']} activeStep={1} compact
        accessibilityLabel={preparationProgressLabel} timeoutSeconds={LESSON_WAIT_SECONDS} deadline={preparationDeadline} />
    : <ActivityIndicator accessibilityLabel={preparationProgressLabel} color={COLORS.primaryDark} />;
  const preparingLesson = initialPreparing && !step && !viewingHistory && !displayedReview && !editing;
  const preparing = busy === 'read' || busy === 'lesson' ? busy : preparingLesson ? 'lesson' : finishing?.kind;
  const stopPreparing = () => {
    cancel();
    if (preparingLesson) {
      setInitialStart(undefined);
      setLesson(null);
      setPreparationPaused(false);
    }
  };
  const preparationIssue = lesson?.preparingMath && preparationPaused;
  const preparationRecoveryMessage = preparationRetrySeconds > 0
    ? `Đề và phần em đã làm vẫn được giữ. Em có thể thử lại sau ${preparationRetrySeconds} giây.`
    : lesson?.status === 'UNAVAILABLE' ? lesson.feedback || 'Chưa mở được bước giải. Đề và phần em đã làm vẫn được giữ.'
    : 'Chưa chuẩn bị xong trong thời gian chờ. Đề bài và phần em đã làm vẫn được giữ.';
  const preparationActions: RecoveryAction[] = [
    { label: 'Thử chuẩn bị lại',
      accessibilityLabel: 'Thử chuẩn bị lại', onPress: retryPreparation, disabled: !!busy || expired || preparationRetrySeconds > 0 },
    { label: 'Xem lại đề', onPress: initialPreparing ? stopPreparing : () => setSummaryStage('summary') },
  ];
  const photoActions: RecoveryAction[] = [
    photoNeedsCrop
      ? { label: 'Chọn lại vùng bài toán', icon: 'crop-outline', onPress: () => web ? router.dismissTo('/crop' as any) : router.push('/crop' as any), disabled: !!busy }
      : { label: 'Đọc lại ảnh', icon: 'refresh-outline', onPress: () => { void inspectPhoto(); }, disabled: !!busy },
    context?.purpose === 'ADD_WORK'
      ? { label: 'Nhập bài làm bằng chữ', icon: 'create-outline', onPress: () => edit('work'), disabled: !!busy }
      : { label: 'Nhập đề bằng chữ', icon: 'create-outline', onPress: () => edit('problem'), disabled: !!busy },
  ];
  const errorTitle = expired ? 'Em cần đăng nhập lại' : !web ? 'Chưa thực hiện được'
    : failedTask === 'read' ? (photoNeedsCrop ? 'Cần chọn lại vùng ảnh' : 'Chưa đọc được ảnh đề')
    : failedTask === 'save' ? 'Chưa lưu được bài học'
    : failedTask === 'hint' ? 'Chưa mở được gợi ý'
    : preparationIssue ? 'Chưa chuẩn bị được bước giải'
    : failedTask === 'lesson' ? (problemRejected ? 'Đề bài cần kiểm tra lại' : 'Chưa mở được bài học')
    : failedTask === 'answer' ? 'Chưa kiểm tra được câu trả lời' : 'Chưa thực hiện được';
  const errorActions: RecoveryAction[] = expired
    ? [{ label: 'Đăng nhập lại', onPress: () => router.push('/login' as any) }]
    : failedTask === 'read' && imageUri && photoAllowed ? photoActions
    : web && failedTask === 'save' ? [{ label: 'Thử lưu lại', onPress: () => void archive(), disabled: saving }]
    : web && failedTask === 'hint' && lesson ? [{ label: 'Thử mở gợi ý', onPress: openHint, disabled: !!busy }]
    : web && preparationIssue ? preparationActions
    : web && failedTask === 'lesson' && problemRejected ? [{ label: 'Chỉnh lại đề', onPress: () => edit('problem') }]
    : problem && !lesson && !workReviewMode ? [
      { label: problemConfirmed && !problem.includes('[?]') ? 'Thử lại' : 'Kiểm tra đề', accessibilityLabel: 'Bắt đầu lại bài học',
        icon: 'refresh-outline', onPress: () => { if (problemConfirmed && !problem.includes('[?]')) start(); else edit('problem'); }, disabled: !!busy },
      ...(web && failedTask === 'lesson' && problemConfirmed ? [{ label: 'Chỉnh lại đề', onPress: () => edit('problem'), disabled: !!busy }] : []),
    ]
    : imageUri && photoAllowed && !lesson ? [{ label: 'Thử lại', accessibilityLabel: 'Đọc lại ảnh bài làm', icon: 'refresh-outline', onPress: () => { void inspectPhoto(); }, disabled: !!busy }]
    : web && failedTask === 'answer' ? [{ label: 'Xem lại câu trả lời', onPress: returnFromTool }]
    : [];
  const workReviewSaveAction = !(isDesktopStudentWeb(width) && reviewFocused)
    && problem && work && reviewStarted && !lesson && !editing && !division && !invalidPhoto ?
    <AppButton title={saved ? 'Đã lưu bài của em' : 'Lưu bài để học tiếp'} loadingTitle="Đang lưu bài…" variant="secondary" disabled={saved || saving} loading={saving} onPress={() => void archive()} /> : null;
  const desktopSourcePhoto = desktop && [
    styles.desktopPhoto,
    workReviewMode && { height: Math.max(300, Math.min(380, height * 0.52)) },
  ];
  const sourcePhotos = !!(workImage || problemImage) && !lesson && !division && !reviewFocused && (!reviewStarted || (desktop && workReviewMode)) && <View testID="guide-source-photos" style={[styles.photos, desktop && styles.desktopPhotos]}>
          {problemImage ? <View style={[styles.photoCard, desktop && styles.desktopPhotoCard]}><Image source={{ uri: problemImage }} style={[styles.photo, desktopSourcePhoto]} resizeMode="contain" accessibilityLabel="Ảnh đề bài đã che thông tin" /><Text style={styles.caption}>Đề bài</Text></View> : null}
          {workImage && workImage !== problemImage ? <View style={[styles.photoCard, desktop && styles.desktopPhotoCard]}><Image source={{ uri: workImage }} style={[styles.photo, desktopSourcePhoto]} resizeMode="contain" accessibilityLabel={workImageCurrent ? 'Ảnh bài em đã làm' : 'Ảnh bài làm trước khi sửa bằng chữ'} /><Text style={styles.caption}>{workImageCurrent ? 'Bài em làm' : 'Ảnh trước khi sửa'}</Text></View> : null}
        </View>;
  const problemReference = lesson && !editing && problem ? <LessonProblem key={lesson.sessionId} problem={problem} imageUri={problemImage}
    sidePanel={desktop} dockId={!keyboardVisible ? dockId : undefined} onEdit={() => { setTool(null); edit('problem'); }} /> : null;
  const problemColumns = desktop && !!problemReference;
  const inlineReference = web && !isCompactStudentWeb(width) && !desktop;
  const guideContentStyle = [styles.content, web && styles.webContent, spacious && styles.contentWide,
    desktop && styles.desktopContent, photoWorkspace && styles.workspaceContent];
  const WorkColumn = problemColumns ? View : React.Fragment;
  const revealAnswerInput = problemColumns ? undefined : () => scroll.current?.scrollToEnd({ animated: true });
  const raisedReading = desktop && photoWorkspace && preparing === 'read';
  const reviewBackAction = reviewFocused && !lesson ? {
    accessibilityLabel: 'Xem lại đề và bài làm', onPress: () => setReviewFocused(false),
  } : undefined;
  const nativeWorkReviewBack = !web && reviewBackAction ? <Pressable accessibilityRole="button"
    accessibilityLabel={reviewBackAction.accessibilityLabel} style={styles.reviewBack} onPress={reviewBackAction.onPress}>
    <Ionicons name="chevron-back" size={18} color={COLORS.primaryDark} accessible={false} /><Text style={styles.link}>Xem lại đề và bài làm</Text>
  </Pressable> : null;
  if (preparing) return <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
    <View style={[styles.preparing, photoWorkspace && styles.workspaceInsets, raisedReading && styles.desktopReading]}
      testID={preparing === 'read' ? 'lesson-reading-screen' : 'lesson-preparation-screen'} accessibilityLiveRegion="polite">
      {error ? <RecoveryNotice dialog title={errorTitle} message={error} actions={errorActions} /> : null}
      {web && preparingLesson && preparationIssue && !error && !busy ? (
        <RecoveryNotice dialog dialogKey={lesson?.sessionId} title="Chưa chuẩn bị được bước giải"
          message={preparationRecoveryMessage}
          actions={preparationActions} />
      ) : null}
      {raisedReading && <View style={styles.readingSpaceAbove} />}
      <RecognitionProgress
        desktop={desktop}
        fillWidth={photoWorkspace}
        title={preparing === 'read' ? 'Mình đang đọc bài của em' : 'Chuẩn bị các bước học'}
        description={preparing === 'read' ? 'Giữ cả đề và phần bài làm để cùng học nhé.' : 'Mỗi bước sẽ có một việc rõ ràng để em thử.'}
        steps={preparing === 'read' ? ['Ảnh đã chọn', 'Đọc đề và bài làm', 'Mở phần kiểm tra'] : ['Đề đã xác nhận', 'Chuẩn bị các bước học', 'Mở bài học']}
        activeStep={1}
        timeoutSeconds={LESSON_WAIT_SECONDS}
        deadline={preparing === 'lesson'
          ? (busy === 'lesson' ? initialStart?.deadline : preparationDeadline ?? initialStart?.deadline)
          : undefined}
        complete={!!finishing}
        onComplete={() => setFinishing(previous => previous?.id === finishing?.id ? null : previous)}
        imageUri={preparing === 'read' ? imageUri : undefined}
        onCancel={stopPreparing}
        cancelLabel={preparing === 'read' ? 'Dừng chờ, giữ ảnh' : 'Dừng chờ'}
        cancelHint={preparing === 'read' ? 'Ảnh của em vẫn được giữ.' : 'Đề bài của em vẫn được giữ.'} />
      {!web && preparingLesson && preparationIssue ? <View style={styles.card}>
        <AppButton title="Thử chuẩn bị lại" loadingTitle="Đang chuẩn bị lại bài…" onPress={retryPreparation} loading={busy === 'answer'} disabled={!!busy || expired || preparationRetrySeconds > 0} />
        {preparationRetrySeconds > 0 ? <Text style={styles.caption}>Em có thể thử chuẩn bị lại sau {preparationRetrySeconds} giây.</Text> : null}
      </View> : null}
      {raisedReading && <View style={styles.readingSpaceBelow} />}
    </View>
  </SafeAreaView>;

  return <SafeAreaView style={[styles.screen, photoWorkspace && styles.workspaceInsets]} edges={['top', 'bottom']}>
    <View style={[styles.header, spacious && styles.headerWide, photoWorkspace && styles.workspaceHeader]}><AppHeader title={reviewFocused ? 'Bài làm của em' : lesson ? 'Bài học' : division ? 'Kiểm tra phép chia' : work ? 'Cùng xem bài làm' : 'Cùng em tìm cách giải'} showBack={!nativeWorkReviewBack} inWebWorkspace={photoWorkspace}
      backAction={web ? reviewBackAction : undefined}
      backFallback={Platform.OS === 'web' && supplied ? '/(tabs)/lessons' : undefined}
      rightIcon={useTopbarCalculator ? undefined : 'calculator-outline'}
      rightAccessibilityLabel="Mở máy tính bỏ túi" onRightPress={() => setCalculatorOpen(true)} />
    </View>
    {!useTopbarCalculator && <PocketCalculator visible={calculatorOpen} onClose={() => setCalculatorOpen(false)} />}
    <View style={[styles.learningBody, spacious && styles.learningBodyWide, photoWorkspace && styles.workspaceBody]}>
    {desktop && !problemColumns && sourcePhotos ? <ScrollView testID="guide-source-panel" style={styles.desktopSource}
      contentContainerStyle={styles.desktopSourceContent} keyboardShouldPersistTaps="handled">
      {sourcePhotos}
    </ScrollView> : null}
    {!desktop && spacious && lesson ? <ScrollView style={styles.lessonSidebar} contentContainerStyle={styles.lessonSidebarContent} showsVerticalScrollIndicator={web}>
      <Text style={styles.sidebarEyebrow}>HÀNH TRÌNH CỦA EM</Text><Text style={styles.sidebarTitle}>Hiểu từng bước</Text>
      {lesson.outline.map((title, index) => <View key={`${index}:${title}`} style={[styles.outlineRow, index === visibleStepIndex && styles.outlineCurrent]} accessible
        accessibilityLabel={`Bước ${index + 1}: ${title}. ${viewingHistory && index === visibleStepIndex ? 'Đang xem lại' : index < lesson.stepIndex ? 'Đã hoàn thành' : index === lesson.stepIndex ? 'Đang học' : 'Sắp tới'}`}>
        <View style={[styles.outlineNumber, index <= lesson.stepIndex && styles.outlineNumberActive]}>{index < lesson.stepIndex ? <Ionicons name="checkmark" size={16} color="#FFF" /> : <Text style={[styles.outlineNumberText, index === visibleStepIndex && { color: '#FFF' }]}>{index + 1}</Text>}</View>
        <Text style={[styles.outlineText, index === visibleStepIndex && { color: COLORS.primaryDark }]}>{title}</Text>
      </View>)}
      <AppIllustration source={MASCOT} style={styles.sidebarMascot} accessible={false} /><Text style={styles.sidebarCaption}>Cứ thử từng ý nhỏ. Robot luôn ở đây cùng em.</Text>
    </ScrollView> : null}
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {!desktop && !inlineReference && problemReference ? <View style={[styles.reference, spacious && styles.referenceWide]}>{problemReference}</View> : null}
      <ScrollView ref={scroll} testID={problemColumns ? 'lesson-workspace-scroll' : 'lesson-working-area'}
        contentContainerStyle={problemColumns ? [styles.desktopLessonColumns, photoWorkspace && styles.desktopPhotoColumns] : guideContentStyle}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={web || problemColumns}>
        {problemColumns ? <View testID="guide-source-panel" style={[styles.desktopSource, styles.desktopSourceContent]}>{problemReference}</View> : null}
        <WorkColumn {...(problemColumns ? { testID: 'lesson-working-area', style: [...guideContentStyle, styles.desktopWorkColumn] } : {})}>
        {inlineReference && problemReference}
        {restoring?<Text accessibilityLiveRegion="polite" style={styles.caption}>Đang kiểm tra bài đang học…</Text>:progressNotice?<Text accessibilityLiveRegion="polite" style={styles.caption}>{progressNotice}</Text>:null}
        {nativeWorkReviewBack}
        {!lesson && !reviewFocused && !reviewStarted && !(web && problem && work && !division) ? <LinearGradient colors={['#EEE7FF', '#F5F0FF']} style={[styles.hero, desktop && styles.desktopHero]}>
          <View style={styles.flex}><Text style={styles.eyebrow}>HỌC CÙNG MATHVISIONKID</Text>
            <Text style={styles.title}>{division ? 'Cùng kiểm tra phép chia' : !problem && work ? 'Thêm đề, hiểu trọn bài' : work ? 'Cùng nhìn lại bài em làm' : 'Hiểu cách làm, tự tìm lời giải'}</Text>
            <Text style={styles.body}>{division ? 'Đối chiếu với ảnh → kiểm tra → tự sửa chỗ chưa đúng.' : !problem && work ? 'Mình giữ bài em đã viết. Có đề gốc, mình mới đối chiếu được cách làm.' : work ? 'Đọc đúng đề và bài làm → nhận xét từng dòng → em tự sửa và kiểm tra lại.' : 'Hiểu đề → chọn cách làm → tự tính → kiểm tra lại.'}</Text></View>
          <AppIllustration source={MASCOT} style={[styles.mascot, desktop && styles.desktopMascot]} accessible={false} />
        </LinearGradient> : null}

        {error ? <RecoveryNotice dialog title={errorTitle} message={error} actions={errorActions} /> : null}
        {web && preparationIssue && !error && !busy && !viewingHistory && (summaryVisible || !displayedReview) && (
          <RecoveryNotice dialog dialogKey={lesson?.sessionId} title="Chưa chuẩn bị được bước giải"
            message={preparationRecoveryMessage}
            actions={preparationActions} />
        )}
        {!!imageUri && !photoAllowed ? <View style={styles.card}><Text style={styles.body}>Em kiểm tra thông tin cá nhân trên ảnh trước nhé.</Text>
          <AppButton title="Kiểm tra thông tin cá nhân trên ảnh" onPress={() => router.replace('/privacy' as any)} /></View> : null}
        {photoAllowed && !reading && !error && !editing && !expired ? <AppButton title="Đọc lại ảnh" variant="secondary" onPress={() => void inspectPhoto()} /> : null}

        {reading?.kind === 'MULTIPLE' && reading.questions?.length && context?.purpose !== 'ADD_WORK' ? <View style={styles.card}>
          <QuestionPicker questions={reading.questions} onCrop={() => router.push('/crop' as any)} onChoose={question => {
            cancel(); setError(''); setLesson(null); setReviewedStep(null);
            setProblem(question.problemText); setProblemImage(imageUri); setProblemConfirmed(false);
            setSourceNeedsReview(question.uncertain);
            if (context?.purpose !== 'ADD_PROBLEM') { setWork(''); setWorkLines([]); setWorkImage(''); setUncertainWork(false); setWorkConfirmed(false); }
            setReading({ kind: 'PROBLEM', problemText: question.problemText, lines: [], needsProblem: false });
            scroll.current?.scrollTo({ y: 0, animated: false });
          }}/>
        </View> : transcribedText ? !editing && !error && <View style={styles.card} testID="photo-transcription">
          <Text accessibilityRole="header" style={styles.heading}>Chữ đọc được từ ảnh</Text>
          <Text selectable style={styles.body}>{transcribedText}</Text>
          <Text style={styles.caption}>{reading?.needsCrop ? 'Em có thể cắt riêng từng bài để đọc đủ chữ.'
            : 'Em đối chiếu với ảnh và sửa những chỗ chưa rõ trước khi dùng.'}</Text>
          <AppButton title="Kiểm tra và sửa chữ" onPress={editTranscribedText} />
          <AppButton title="Chọn lại vùng bài toán" variant="secondary"
            onPress={() => web ? router.dismissTo('/crop' as any) : router.push('/crop' as any)} />
        </View> : invalidPhoto ? web ? !editing && !error && <RecoveryNotice dialog
          title={unreadablePhotoTitle} message={unreadablePhotoMessage}
          actions={[
            { label: 'Chọn lại vùng bài toán', onPress: () => router.dismissTo('/crop' as any) },
            { label: 'Nhập đề bằng chữ', onPress: () => edit('problem') },
          ]} /> : <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{unreadablePhotoTitle}</Text>
          <Text style={styles.body}>{unreadablePhotoMessage}</Text>
          <AppButton title="Chọn lại vùng bài toán" onPress={() => router.push('/crop' as any)} />
          <Pressable style={styles.linkButton} accessibilityRole="button" accessibilityLabel="Nhập đề bằng chữ" onPress={() => edit('problem')}><Text style={styles.link}>Nhập đề bằng chữ</Text></Pressable>
        </View> : null}

        {!desktop && !(web && showWorkReviewPreparation) ? sourcePhotos : null}

        {division && !editing && !lesson ? <DivisionReview division={division} imageUri={workImage || imageUri}
          uncertain={divisionLine?.uncertain ?? false} onChange={value => {
            const text = divisionText(value);
            const lines = workLines.map(line => line === divisionLine ? { ...line, division: value, text, box: null } : line);
            setWorkLines(lines); setWorkImageCurrent(false);
            setWork(lines.map(line => line.text).join('\n')); setWorkConfirmed(false); setSaved(false);
          }} /> : null}
        {division && workLines.some(line => !line.division) ? <View style={styles.card}>
          <Text style={styles.heading}>Nội dung đi kèm</Text>
          <MathText style={styles.body}>{workLines.filter(line => !line.division).map(line => line.text).join('\n')}</MathText>
        </View> : null}

        {!problem && work && !invalidPhoto && !division && editing !== 'problem' ? <View style={styles.card}>
          <Text style={styles.heading}>Cần thêm đề bài</Text>
          <Text style={styles.body}>Bài làm chưa cho biết đầy đủ câu hỏi và dữ kiện. Em chụp thêm đề để mình cùng kiểm tra nhé.</Text>
          <AppButton title="Chụp thêm đề bài" onPress={() => capture('ADD_PROBLEM')} icon={<Ionicons name="camera" size={20} color="white" />} />
          <Pressable style={styles.linkButton} accessibilityRole="button" accessibilityLabel="Nhập đề bài" onPress={() => edit('problem')}><Text style={styles.link}>Hoặc nhập đề bằng chữ</Text></Pressable>
        </View> : null}

        {editing || (!problem && !work && !imageUri) ? <View style={styles.card}>
          <Text style={styles.heading}>{editing === 'work' ? 'Chỗ em đã viết' : 'Đề bài của em'}</Text>
          <TextInput accessibilityLabel={editing === 'work' ? 'Nội dung bài làm' : 'Nội dung đề bài'} value={editing === 'work' ? work : problem}
            onChangeText={editing === 'work' ? setWork : setProblem} maxLength={editing === 'work' ? 6000 : 4000} multiline style={styles.input} placeholder="Nhập nội dung ở đây nhé…" />
          <AppButton title="Dùng nội dung này" disabled={(editing === 'work' ? work : problem).trim().length < 3} onPress={() => {
            if (editing === 'work') { setWorkLines([]); setUncertainWork(work.includes('[?]')); setWorkConfirmed(!transcribedText && !work.includes('[?]')); }
            else { setProblemConfirmed(!transcribedText && !problem.includes('[?]')); setSourceNeedsReview(!!transcribedText); }
            setReading({ kind: work ? 'MIXED' : 'PROBLEM', problemText: problem, lines: [], needsProblem: !problem });
            setEditing(null);
          }} />
        </View> : null}

        {showWorkReviewPreparation ? <WorkReviewPreparation
          problem={problem} work={work} problemImage={problemImage} workImage={workImage} photoCurrent={workImageCurrent}
          desktopWeb={isDesktopStudentWeb(width)}
          showPhoto={!desktop || !sourcePhotos}
          problemNeedsReview={sourceNeedsReview && !problemConfirmed}
          workReviewLineNumbers={!workConfirmed ? boundLines.flatMap((line, index) => line.uncertain ? [index + 1] : []) : []}
          confirmLabel="Bài đã làm" disabled={!!busy || expired || restoring || !!sourceIssue}
          onEdit={edit} onConfirm={onHasSolution} /> : null}

        {!!problem && !editing && !lesson && !reviewFocused && !reviewStarted && !workReviewMode ? <View style={styles.card}>
          <View style={styles.problemHeader}>
            <View style={styles.problemToggle}>
              <View style={styles.problemIcon}><Ionicons name="document-text-outline" size={21} color={COLORS.primaryDark} /></View>
              <Text style={[styles.problemTitle, styles.flex]}>Đề bài của em</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Chỉnh đề bài" onPress={() => edit('problem')}
              style={({ pressed }) => [styles.problemEdit, pressed && styles.problemPressed]}><Ionicons name="create-outline" size={20} color={COLORS.primaryDark} /><Text style={styles.link}>Chỉnh sửa</Text></Pressable>
          </View>
          <View style={styles.problemContent} nativeID="confirmed-problem-body">
            <MathText style={[styles.body, styles.confirmedProblemText]}>{problemPresentation(problem)}</MathText>
          </View>
          {!lesson ? <>
            {sourceIssue ? <View style={styles.hintCard} accessibilityLiveRegion="polite">
              <Text style={styles.question}>Cần làm rõ một chỗ trong đề</Text>
              <Text style={styles.body}>{sourceIssue.message}</Text>
              {sourceIssue.mixedPreview ? <>
                <MathText style={styles.body}>{problemPresentation(sourceIssue.mixedPreview)}</MathText>
                <AppButton title="Đúng, đây là các hỗn số" variant="secondary" onPress={() => {
                  setProblem(sourceIssue.mixedPreview!); setProblemConfirmed(false); setSaved(false); setError('');
                }} />
              </> : null}
              <AppButton title="Chỉnh chỗ chưa rõ trong đề" variant="ghost" onPress={() => edit('problem')} />
            </View> : null}
            {sourceNeedsReview && !problemConfirmed ? <Text style={styles.error} accessibilityRole="alert">Có chỗ cần kiểm tra lại với ảnh. Em đối chiếu số, đơn vị và hình; chỉnh lại nếu cần rồi xác nhận nhé.</Text> : null}
            {Platform.OS === 'web' && problem.includes('[?]') ? <Text style={styles.error} accessibilityRole="alert">Có chỗ chưa chắc trong đề. Em chọn chỉnh đề, đối chiếu với ảnh và bỏ dấu [?] sau khi sửa nhé.</Text> : null}
            <Text style={styles.body}>{Platform.OS === 'web'
              ? 'Bố mẹ và con có thể cùng đọc đề, đối chiếu các số và đơn vị rồi chỉnh chỗ chưa đúng. Khi đề đã đúng, để con tự trả lời từng bước nhé.'
              : 'Em kiểm tra lời văn, các số và đơn vị. Nếu chưa giống ảnh, chọn chỉnh đề trước nhé.'}</Text>
            <Pressable accessibilityRole="checkbox" accessibilityLabel="Em đã kiểm tra đề bài và các số"
              aria-checked={problemConfirmed} accessibilityState={{ checked: problemConfirmed, disabled: !!busy || problem.includes('[?]') }}
              disabled={!!busy || problem.includes('[?]')} style={styles.confirm}
              onPress={() => setProblemConfirmed(value => !value)}>
              <Ionicons name={problemConfirmed ? 'checkbox' : 'square-outline'} size={26} color={COLORS.primaryDark} />
              <Text style={[styles.body, styles.flex]}>Em đã kiểm tra đề bài và các số</Text>
            </Pressable>
          </> : null}
          {worksheet && problemConfirmed && !needsSourceClarification ? (
            worksheet.paused ? <View style={styles.hintCard}>
              <Text style={styles.question}>Em đã dừng ở đây</Text>
              <Text style={styles.body}>Đã làm {worksheet.completed.length}/{worksheetParts.length} ý.
                {skippedParts ? ' Bỏ qua ' + skippedParts + ' ý.' : ''}</Text>
              <AppButton title="Học tiếp" variant="secondary" onPress={() => updateWorksheet({ ...worksheet, paused: false })} />
              <AppButton title="Về trang chủ" variant="ghost" onPress={() => router.replace('/(tabs)')} />
            </View> : <>
              <WorksheetCards parts={worksheetParts} progress={worksheet} disabled={!!busy || restoring || expired}
                onChange={updateWorksheet} onChoose={start} />
              {!worksheet.order.length ? <AppButton title="Dừng tại đây" variant="secondary" onPress={() => leaveWorksheetPart(true)} /> : null}
              <AppButton title="Bài đã làm" variant="ghost" onPress={onHasSolution} disabled={restoring || expired || !!busy} />
            </>
          ) : problem.includes('[?]') ? <Text style={styles.error}>Có dữ kiện chưa rõ. Em chỉnh lại chỗ đánh dấu trước nhé.</Text> : !lesson && !busy ? (
            <View style={styles.actionButtons}>
              <AppButton
                title="Bắt đầu từng bước"
                onPress={() => start()}
                disabled={!!sourceIssue || restoring || expired || !!invalidPhoto || !problemConfirmed}
              />
              <AppButton
                title="Bài đã làm"
                variant="secondary"
                style={styles.reviewAction}
                onPress={onHasSolution}
                disabled={restoring || expired || !!invalidPhoto}
                accessibilityLabel="Bài đã làm"
              />
            </View>
          ) : null}
        </View> : null}

        {problem && work && !editing && !division && !invalidPhoto && !lesson && reviewStarted ? <View style={!reviewFocused ? styles.hidden : undefined}>
          {problemSummary ? <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.heading}>Tóm tắt bài toán</Text>
            <ProblemSummary content={problemSummary} compact />
          </View> : null}
          <StudentWorkReview
          problemText={problem} workText={work} imageUri={workImage} problemImageUri={problemImage} photoCurrent={workImageCurrent} lines={evidenceLines}
          enabled={problemConfirmed && workConfirmed && !unreadReviewProblem(problem) && !unreadReviewWorkLines(work).length}
          autoStart={autoStartReview} desktop={desktop}
          checkpoint={workReviewCheckpoint} onCheckpoint={checkpointScope ? setWorkReviewCheckpoint : undefined}
          disabled={!!busy || expired} onCaptureWork={() => capture('ADD_WORK')}
          onSessionExpired={() => { setExpired(true); setError('Phiên học đã hết hạn. Em đăng nhập lại để tiếp tục nhé.'); }}
          onReviseWork={text => {
            setWorkReviewCheckpoint(null);
            cancel(); Keyboard.dismiss(); setWork(text); setWorkLines([]); setWorkImageCurrent(false);
            setWorkConfirmed(true); setUncertainWork(false); setSaved(false);
            requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
          }} /></View> : null}
        {workReviewSaveAction}

        {lesson && !editing ? <>
          <View style={styles.progressRow}><View style={styles.rail} accessible accessibilityRole="progressbar" accessibilityLabel="Tiến trình bài học"
            accessibilityValue={{ min: 0, max: lesson.outline.length, now: lesson.stepIndex, text: `Đã hoàn thành ${lesson.stepIndex} trên ${lesson.outline.length} bước` }}>
            {lesson.outline.map((_, index) => <View key={index} style={[styles.railStep, index < lesson.stepIndex && styles.railActive]} />)}
          </View><Text style={styles.progressCount}>Đã xong {lesson.stepIndex}/{lesson.outline.length} bước</Text></View>
          {currentViewIndex > 0 ? <View style={styles.stepNavigation}>
            <Pressable accessibilityRole="button" accessibilityLabel="Bước trước" disabled={!!busy || visibleStepIndex === 0}
              accessibilityState={{ disabled: !!busy || visibleStepIndex === 0 }} onPress={() => {
                if (atReadingBoundary && !viewingHistory && !summaryVisible && !displayedReview) {
                  setSummaryStage('summary'); scroll.current?.scrollTo({ y: 0, animated: false });
                } else if (summaryVisible) {
                  setHistoryIndex(lastReadingIndex); scroll.current?.scrollTo({ y: 0, animated: false });
                } else showHistory(visibleStepIndex - 1);
              }}
              style={({ pressed }) => [styles.historyButton, pressed && styles.problemPressed, (!!busy || visibleStepIndex === 0) && styles.historyDisabled]}>
              <Ionicons name="arrow-back" size={18} color={COLORS.primaryDark} accessible={false} /><Text style={styles.historyLabel}>Bước trước</Text>
            </Pressable>
            {viewingHistory ? <Pressable accessibilityRole="button" accessibilityLabel={step || reviewedStep ? 'Về bước đang học' : 'Về bài giải'}
              onPress={() => showHistory(null)} disabled={!!busy} accessibilityState={{ disabled: !!busy }}
              style={({ pressed }) => [styles.historyButton, pressed && styles.problemPressed]}>
              <Text style={styles.historyLabel}>{step || reviewedStep ? 'Về bước đang học' : 'Về bài giải'}</Text><Ionicons name="arrow-forward" size={18} color={COLORS.primaryDark} accessible={false} />
            </Pressable> : null}
          </View> : null}
          {summaryVisible ? <View testID="lesson-summary-screen" style={styles.card}>
            <Text accessibilityRole="header" style={styles.heading}>Tóm tắt bài toán</Text>
            <Text style={styles.body}>Trước khi giải, mình cùng xem lại những điều đề bài đã cho và điều cần tìm nhé!</Text>
            <ProblemSummary lesson={lesson} content={lessonSummary} compact />
            {lesson.preparingMath ? <>
              {!(web && preparationIssue) && <Text style={styles.caption}>Phần hiểu đề đã được giữ. Mình đang chuẩn bị các bước giải cho em.</Text>}
              {preparationIssue
                ? !web && <AppButton title="Thử chuẩn bị lại" onPress={retryPreparation} loading={busy === 'answer'} disabled={!!busy || expired || preparationRetrySeconds > 0} />
                : preparationProgress}
              {!web && preparationRetrySeconds > 0 ? <Text style={styles.caption}>Em có thể thử chuẩn bị lại sau {preparationRetrySeconds} giây.</Text> : null}
            </> : null}
            <AppButton title="Bắt đầu giải" disabled={!!busy || expired || !step || lesson.preparingMath} onPress={() => {
              if (reviewedStep) { setAttempt(''); setAnswerEdited(false); }
              setSummaryStage('solving'); setReviewedStep(null); setHistoryIndex(null);
              scroll.current?.scrollTo({ y: 0, animated: false });
            }} />
          </View> : <>
          {lesson.preparingMath && step ? <Text style={styles.caption}>Em đọc đề trước nhé, phần hướng dẫn đang được chuẩn bị.</Text> : null}
          {lesson.preparingMath && !step && !viewingHistory && !displayedReview ? <View style={styles.card} accessibilityLiveRegion="polite">
            <View ref={stepHeading} tabIndex={-1} accessible accessibilityRole="header" accessibilityLabel={initialPreparing ? 'Đang chuẩn bị bài học' : 'Em đã hiểu đề'}><Text style={styles.heading}>{initialPreparing ? 'Đang chuẩn bị bài học' : 'Em đã hiểu đề'}</Text></View>
            {!(web && preparationIssue) && <>
              <MathText style={styles.body}>{lesson.feedback}</MathText>
              {!initialPreparing && <View ref={finalReadingAction}>
                <AppButton title="Tiếp tục" onPress={() => setSummaryStage('summary')} />
              </View>}
            </>}
            {preparationIssue && !web ? <AppButton title="Thử chuẩn bị lại" loadingTitle="Đang chuẩn bị lại bài…" onPress={retryPreparation} loading={busy === 'answer'} disabled={!!busy || expired || preparationRetrySeconds > 0} /> : null}
            {!web && preparationRetrySeconds > 0 ? <Text style={styles.caption}>Em có thể thử chuẩn bị lại sau {preparationRetrySeconds} giây.</Text> : null}
            {(web || lesson.status === 'PREPARING') && !preparationPaused ? preparationProgress : null}
          </View> : displayedReview ? <View style={styles.card} accessibilityLiveRegion="polite" onLayout={e => { lessonPosition.current = e.nativeEvent.layout.y; }}>
            <Text style={styles.eyebrow}>{viewingHistory ? `XEM LẠI · BƯỚC ${visibleStepIndex + 1}` : displayedReview.kind === 'UNDERSTAND' ? 'CÙNG HIỂU ĐỀ' : `ĐÃ KIỂM TRA BƯỚC ${lesson.stepIndex - (lesson.understandingSteps || 0)}`}</Text>
            <View ref={stepHeading} tabIndex={-1} accessible accessibilityRole="header" accessibilityLabel={displayedReview.title}>
              <Text style={styles.heading}>{displayedReview.title}</Text>
            </View>
            <MathText style={styles.question}>{displayedReview.question}</MathText>
            {displayedReview.choices.length ? displayedReview.choices.map(choice => {
              const selected = choice === displayedReview.studentAnswer;
              return <Pressable key={choice} accessibilityRole="button" accessibilityLabel={choice} disabled
                accessibilityHint={selected ? 'Em đã chọn đáp án này và đã được kiểm tra đúng.' : undefined}
                aria-pressed={selected} accessibilityState={{ selected, disabled: true }} style={[styles.choice, selected && styles.choiceCorrect]}>
                <View style={[styles.flex, { marginRight: 8 }]}><MathText style={styles.choiceText}>{choice}</MathText>
                  {selected ? <Text style={styles.chosenCorrect}>Em đã chọn · Đúng</Text> : null}</View>
                <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={selected ? '#24794E' : '#B6A9CD'} accessible={false} />
              </Pressable>;
            }) : <View testID="checked-student-answer" style={styles.checkedAnswer}><Text style={styles.caption}>{viewingHistory ? 'EM ĐÃ NHẬP' : 'EM VỪA NHẬP'}</Text>
              <MathText style={styles.body}>{displayedReview.studentAnswer + (displayedReview.unit ? ` ${displayedReview.unit}` : '')}</MathText></View>}
            {viewingHistory && displayedReview.explanation ? <MathText style={styles.body}>{displayedReview.explanation}</MathText> : null}
            {viewingHistory ? <View style={styles.historyChecked}><Ionicons name="checkmark-circle" size={20} color="#24794E" accessible={false} />
              <Text style={styles.chosenCorrect}>Bước này đã được kiểm tra đúng</Text></View> : <CorrectAnswerFeedback key={`feedback:${lesson.sessionId}:${lesson.stepIndex}`} message="Đúng rồi!" detail={displayedReview.kind === 'UNDERSTAND' ? lesson.feedback || displayedReview.explanation : displayedReview.explanation || lesson.feedback} />}
            {displayedReview.expression ? <><Text style={styles.heading}>{lesson.outline.length === 1 ? 'Đối chiếu kết quả' : 'Viết vào bài giải'}</Text><SolutionLine item={displayedReview} /></> : null}
            {!viewingHistory&&displayedReview.kind!=='UNDERSTAND'&&lesson.completed.filter(item=>item.kind!=='UNDERSTAND').length%2===0?<ComprehensionCheck key={`check:${lesson.sessionId}:${lesson.revision}`} sessionId={lesson.sessionId} revision={lesson.revision}/>:null}
            <View ref={showReadingContinue && displayedReview.kind === 'UNDERSTAND' && visibleStepIndex === lastReadingIndex ? finalReadingAction : undefined}>
              <AppButton title={atReadingBoundary && displayedReview.kind === 'UNDERSTAND' && visibleStepIndex === lastReadingIndex ? 'Tiếp tục' : viewingHistory ? 'Bước tiếp theo' : !step ? 'Xem bài giải' : 'Tiếp tục bước tiếp theo'} disabled={!!busy || (!viewingHistory && expired)} onPress={() => {
                if (atReadingBoundary && displayedReview.kind === 'UNDERSTAND' && visibleStepIndex === lastReadingIndex) {
                  setSummaryStage('summary'); setHistoryIndex(null); return;
                }
                if (viewingHistory) { showHistory(visibleStepIndex + 1 < currentViewIndex ? visibleStepIndex + 1 : null); return; }
                setReviewedStep(null); setAttempt(''); setAnswerEdited(false); scroll.current?.scrollTo({ y: 0, animated: false });
              }} />
            </View>
          </View> : step ? <View style={[styles.card, styles.activeStep]} accessibilityLiveRegion="polite" onLayout={e => { lessonPosition.current = e.nativeEvent.layout.y; }}>
            <Text style={styles.eyebrow}>{step.kind === 'UNDERSTAND' ? 'HIỂU ĐỀ' : 'CÙNG GIẢI'} · BƯỚC {step.kind === 'UNDERSTAND' ? lesson.stepIndex + 1 : lesson.stepIndex + 1 - (lesson.understandingSteps || 0)} / {step.kind === 'UNDERSTAND' ? lesson.understandingSteps : lesson.outline.length - (lesson.understandingSteps || 0)}</Text>
            <View style={styles.stepPrompt}><View ref={stepHeading} tabIndex={-1} accessible accessibilityRole="header" accessibilityLabel={step.title}><Text style={styles.heading}>{step.title}</Text></View>
            {step.kind === 'UNDERSTAND' ? <Text style={styles.stepCaption}>Hiểu đề trước khi tính</Text>
              : lesson.outline.length === 1 ? <Text style={styles.stepCaption}>Làm xong, em kiểm tra lại kết quả nhé!</Text> : null}</View>
            {step.kind === 'UNDERSTAND' && !visibleHint ? <MathText style={styles.body}>{step.explanation}</MathText> : null}
            <MathText style={styles.question}>{step.question}</MathText>
            {showCalculation ? <View onLayout={event => { calculationPosition.current = event.nativeEvent.layout.y; }}>
              <LessonCalculation expression={step.expression} />
            </View> : null}
            {visibleHint ? <LessonHint text={visibleHint} level={hintPage + 1} count={hintLimit} busy={!!busy || expired}
              onPrevious={hintPage > 0 ? () => setHintPage(value => value - 1) : undefined}
              onNext={hintPage < hintCount - 1 || hintCount < hintLimit
                ? () => hintPage < hintPages.length - 1 ? setHintPage(value => value + 1) : answer('', true) : undefined}
              onClose={() => setHintOpen(false)}
              onExplain={step.kind === 'UNDERSTAND' || showCalculation ? () => setTool('hint') : undefined} /> : null}
            {!visibleHint && step.kind !== 'UNDERSTAND' && (step.choices.length && step.guidance?.length
              ? step.guidance.map((part, index) => <MathText key={index} style={styles.stepNoteText}>{part}</MathText>)
              : step.explanation ? <MathText style={styles.stepNoteText}>{step.explanation}</MathText> : null)}
            {teachBeforeChoices ? <AppButton title="Đối chiếu với các phương án" style={styles.stepButton}
              disabled={!!busy || expired} onPress={() => {
                setOpenedChoiceStep(choiceStep);
                if (Platform.OS === 'web') requestAnimationFrame(() => firstChoice.current?.focus());
              }} /> : step.choices.length ? step.choices.map((choice, index) => <Pressable key={choice} ref={index === 0 ? firstChoice : undefined} accessibilityRole="button" accessibilityLabel={choice} disabled={!!busy || expired}
              aria-pressed={attempt === choice} accessibilityState={Platform.OS === 'web' ? { disabled: !!busy || expired } : { selected: attempt === choice, disabled: !!busy || expired }}
              accessibilityHint={attempt === choice && lesson.status === 'TRY_AGAIN' && !answerEdited ? 'Em vừa chọn đáp án này. Chưa đúng, em có thể chọn lại.' : undefined}
              onFocus={() => setFocusedChoice(choice)} onBlur={() => setFocusedChoice(null)}
              style={[styles.choice, attempt === choice && styles.choiceSelected,
                attempt === choice && lesson.status === 'TRY_AGAIN' && !answerEdited && styles.choiceIncorrect,
                focusedChoice === choice && styles.choiceFocused]} onPress={() => {
                if (running.current || expired) return;
                setAttempt(choice); setAnswerEdited(true);
                // Every choice is checked by the authority that also explains it.
                answer(choice);
              }}>
              <View style={[styles.flex, { marginRight: 8 }]}><MathText style={styles.choiceText}>{choice}</MathText>
                {attempt === choice ? <Text accessibilityLiveRegion="polite" style={styles.caption}>{busy === 'answer' ? 'Đang kiểm tra đáp án này…' : `Em vừa chọn${lesson.status === 'TRY_AGAIN' && !answerEdited ? ' · Chưa đúng' : ''}`}</Text> : null}</View>
              {attempt === choice && busy === 'answer' ? <ActivityIndicator size="small" color={COLORS.primaryDark} accessibilityLabel="Đang kiểm tra đáp án đã chọn" />
                : attempt === choice ? <Ionicons name={lesson.status === 'TRY_AGAIN' && !answerEdited ? 'close-circle' : 'radio-button-on'} size={18} color={lesson.status === 'TRY_AGAIN' && !answerEdited ? '#AC4936' : COLORS.primaryDark} accessible={false} /> : null}
            </Pressable>) : <>
              {step.answerFormat == null ? <Pressable style={styles.answerMode} accessibilityRole="button"
                accessibilityLabel={fractionInput ? 'Nhập số thường' : 'Nhập kết quả phân số'} disabled={!!busy || expired}
                onPress={() => changeAnswerMode(!fractionInput)}>
                <Text style={styles.answerModeLabel}>{fractionInput ? 'Nhập số thường' : 'Nhập phân số'}</Text>
              </Pressable> : null}
              <View style={styles.answerRow}>
              {fractionInput ? <View style={styles.fractionAnswer}>
                <TextInput ref={answerInput} style={styles.fractionNumber} accessibilityLabel="Tử số câu trả lời" value={attempt.split('/')[0]} keyboardType="numeric" maxLength={13}
                  placeholder="Tử số" editable={!busy && !expired} onFocus={revealAnswerInput} onChangeText={value => changeAttempt(`${value}/${attempt.split('/')[1] || ''}`)} />
                <View style={styles.fractionBar} />
                <TextInput style={styles.fractionNumber} accessibilityLabel="Mẫu số câu trả lời" value={attempt.split('/')[1] || ''} keyboardType="number-pad" maxLength={12}
                  placeholder="Mẫu số" editable={!busy && !expired} aria-invalid={fractionDenominator === '0'} onFocus={revealAnswerInput}
                  onChangeText={value => changeAttempt(`${attempt.split('/')[0]}/${value}`)} onSubmitEditing={() => answer(attempt)} />
              </View> : <TextInput ref={answerInput} style={styles.numberInput} accessibilityLabel="Câu trả lời của em" value={attempt} onChangeText={changeAttempt} keyboardType={step.answerFormat === 'INTEGER' ? 'numeric' : 'decimal-pad'}
                maxLength={30} placeholder="Em tính được…" placeholderTextColor={COLORS.textMuted} editable={!busy && !expired} onFocus={revealAnswerInput} onSubmitEditing={() => answer(attempt)} />
              }
              {step.unit && !(fractionInput && step.unit === 'phần') ? <Text style={styles.unit}>{step.unit}</Text> : null}
              </View>
              {fractionInput ? <Text style={styles.caption}>Em nhập tử và mẫu; không làm tròn số thập phân.</Text> : null}
              {fractionInput && fractionDenominator === '0' ? <Text accessibilityRole="alert" style={styles.error}>Mẫu số phải khác 0. Em kiểm tra lại mẫu số nhé.</Text> : null}
              {answerModeNotice ? <Text style={styles.caption} accessibilityLiveRegion="polite">{answerModeNotice}</Text> : null}
              <AppButton title="Kiểm tra bước này" loadingTitle="Đang kiểm tra đáp án…" style={styles.stepButton} onPress={() => answer(attempt)} disabled={!validAttempt || !!busy || expired} loading={busy === 'answer'} /></>}
            {busy === 'answer' || busy === 'hint' ? <View style={styles.checking} accessibilityLiveRegion="polite" accessibilityState={{ busy: true }}>
              <ActivityIndicator size="small" color={COLORS.primaryDark} /><Text style={styles.checkingText}>{busy === 'hint' ? 'Đang mở gợi ý…' : 'Đang kiểm tra câu trả lời…'}</Text>
            </View> : null}
            {!visibleHint && (hintLimit > 0 || lesson.revealedHints == null) ? <AppButton title="Gợi ý cách làm bước này" icon={<Ionicons name="bulb-outline" size={18} color={COLORS.primaryDark} accessible={false} />} loading={busy === 'hint'} loadingTitle="Đang mở gợi ý…" style={styles.stepButton} variant="secondary" onPress={openHint} disabled={!!busy || expired} /> : null}
            {lesson.status === 'TRY_AGAIN' && !answerEdited && lesson.feedback ? <View accessibilityRole="alert" style={styles.incorrectFeedback} testID="incorrect-answer-feedback">
              <View style={styles.row}><Ionicons name="refresh-circle-outline" size={24} color="#975A24" accessible={false} /><Text style={styles.question}>Em thử xem lại nhé!</Text></View>
              <MathText style={styles.body}>{lesson.feedback}</MathText>
              <AppButton title="Thử lại" variant="ghost" onPress={() => { setAnswerEdited(true); if (step.choices.length) { setAttempt(''); firstChoice.current?.focus(); } else answerInput.current?.focus(); }} />
            </View> : null}
          </View> : <View style={styles.card} onLayout={e => { lessonPosition.current = e.nativeEvent.layout.y; }}>
            <View ref={stepHeading} tabIndex={-1} accessible accessibilityRole="header" accessibilityLabel="Bài giải"><Text style={styles.heading}>Bài giải</Text></View><Text style={styles.body}>{workedSteps.length ? 'Đây là các bước em đã tự tính và kiểm tra. Em có thể viết lại vào vở.' : 'Xem lại cách tìm đáp án của bài này.'}</Text>
            {workedSteps.map((item, index) => <SolutionLine key={index} item={item} />)}
            {!workedSteps.length ? lesson.completed.filter(item => item.kind !== 'UNDERSTAND').map((item, index) => (
              <View key={index} style={styles.solutionDetails}>
                <MathText style={styles.body}>{item.explanation}</MathText>
                {item.guidance?.filter(part => part !== item.explanation).map((part, partIndex) => (
                  <MathText key={partIndex} style={styles.body}>{part}</MathText>
                ))}
              </View>
            )) : null}
            {lesson.conclusion ? <MathText style={styles.question}>{lesson.conclusion}</MathText> : null}
            {historyError && <Text accessibilityLiveRegion="polite" style={styles.body}>Chưa lưu được bài vào Sổ học tập trên thiết bị.</Text>}
            {work ? <Text style={styles.body}>Em đối chiếu những bước vừa học với bài trong ảnh. Các phép tính vừa nhập đã được kiểm tra; nét chữ và hình vẽ vẫn cần nhìn lại.</Text> : null}
          </View>}
          </>}
        </> : null}
        {solutionVisible && worksheet?.active ? <View style={styles.actionButtons}>
          {nextPart ? <AppButton title="Làm ý tiếp theo" onPress={() => start(nextPart)} /> : null}
          <AppButton title="Chọn ý khác" variant="secondary" onPress={() => leaveWorksheetPart(false)} />
          <AppButton title="Dừng tại đây" variant="ghost" onPress={() => leaveWorksheetPart(true)} />
        </View> : solutionVisible ? <>
          {!worksheet && lesson ? <QuizAfterLearningButton sourceType="LESSON" sourceId={lesson.sessionId} /> : null}
          <AppButton title="Về trang chủ" variant="outlined" onPress={() => router.replace('/(tabs)')} />
        </> : null}
        </WorkColumn>
      </ScrollView>
      {lesson && !editing && !keyboardVisible ? <LessonDockPlacement columns={problemColumns} photo={photoWorkspace}>
      <View style={[styles.toolsDock, spacious && styles.toolsDockWide]} testID="lesson-fixed-tools" nativeID={dockId}>
        <View style={styles.tools}>
          {([['audio', 'volume-high-outline', 'Nghe giảng'], ['ask', 'mic-outline', 'Hỏi bài'], ['menu', 'ellipsis-horizontal', 'Xem thêm']] as const).map(([value, icon, label]) => <Pressable
            key={value} accessibilityRole="button" accessibilityLabel={label} disabled={expired} accessibilityState={{ disabled: expired }} style={({ pressed }) => [styles.tool, pressed && { backgroundColor: '#F0E8FF' }, expired && { opacity: .5 }]} onPress={() => setTool(value)}>
            <Ionicons name={icon} size={22} color={COLORS.primaryDark} accessible={false} /><Text style={styles.toolLabel}>{label}</Text>
          </Pressable>)}
        </View>
      </View>
      </LessonDockPlacement> : null}
    </KeyboardAvoidingView></View>
    {workOptionsOpen ? <LessonSheet title="Thêm bài em đã làm" compact onClose={() => setWorkOptionsOpen(false)}>
      <Text style={styles.body}>Mình chưa có phần bài làm của em. Em chụp thêm hoặc nhập những bước đã viết nhé.</Text>
      <AppButton title="Chụp thêm bài làm" onPress={() => { setWorkOptionsOpen(false); capture('ADD_WORK'); }} />
      <AppButton title="Nhập bài làm bằng chữ" variant="secondary" onPress={() => { setWorkOptionsOpen(false); edit('work'); }} />
    </LessonSheet> : null}
    {lesson && tool && !expired && !editing ? <LessonSheet compact={tool === 'parent'} appearance={tool === 'hint' ? 'hint' : undefined} title={{ audio: 'Nghe giảng', ask: 'Hỏi bài', menu: 'Em cần gì thêm?', work: 'Bài em đã viết', summary: 'Tóm tắt đề', hint: 'Cùng hiểu gợi ý', parent: 'Gợi ý cho bố mẹ' }[tool]} onClose={() => setTool(null)}>
      {tool === 'hint' && step ? <HintSheetContent key={`${owner}:${lesson.sessionId}:${lesson.stepIndex}:${hintPage}`}
        hint={visibleHint} visual={problemConfirmed && showCalculation && step.kind !== 'UNDERSTAND' && !displayedReview
          ? buildHintVisual(problem, step.expression) : null}>
        <HintCheckIn expression={showCalculation ? step.expression : ''} reading={step.kind === 'UNDERSTAND'} depth={hintPage + 1}
          hint={visibleHint} stepTitle={step.title} stepQuestion={step.question} unit={step.unit}
          onReady={() => { setTool(null); if (step.choices.length) firstChoice.current?.focus(); else answerInput.current?.focus(); }} />
      </HintSheetContent> : null}
      {tool === 'audio' ? <LessonListening scope={JSON.stringify([owner, lesson.sessionId, visibleStepIndex, lesson.revision, hintCount, !!displayedReview])}
        sessionId={lesson.sessionId} revision={lesson.revision} stepIndex={summaryVisible ? lastReadingIndex : Math.min(visibleStepIndex, Math.max(0, lesson.outline.length - 1))}
        step={summaryVisible ? { kind: 'UNDERSTAND', title: 'Tóm tắt bài toán', expression: '' } : displayedReview || step}
        onReturn={returnFromTool}
        paragraphs={narrationParts} preparedFallback={preparedCurriculumSpeech} /> : null}
      {tool === 'ask' ? <LessonQuestion initialQuestion={viewingHistory ? '' : questionDraft} onDraftChange={viewingHistory ? undefined : setQuestionDraft} onReturn={returnFromTool} key={`${owner}:${lesson.sessionId}:${lesson.revision}:${visibleStepIndex}:${!!displayedReview}`} scope={`${owner}:${lesson.sessionId}:${lesson.revision}:${visibleStepIndex}:${!!displayedReview}`}
        sessionId={lesson.sessionId} revision={lesson.revision} stepIndex={summaryVisible ? lastReadingIndex : Math.min(visibleStepIndex, Math.max(0, lesson.outline.length - 1))} /> : null}
      {tool === 'summary' ? <ProblemSummary lesson={lesson} content={lessonSummary} compact /> : null}
      {tool === 'parent' && step && !displayedReview && !summaryVisible ? <>
        <Text accessibilityRole="header" style={styles.heading}>Bước {visibleStepIndex + 1}/{lesson.outline.length} · {step.title}</Text>
        <MathText style={styles.body}>{step.question}</MathText>
        <Text style={styles.body}>{step.kind === 'UNDERSTAND'
          ? 'Hỏi con: “Đề cho biết gì? Đề hỏi gì?” Mời con chỉ vào câu trong đề và kể lại bằng lời của mình.'
          : 'Hỏi con: “Con định làm thế nào?” Cho con giải thích cách nghĩ và thử lại. Nếu còn bí, mời con mở một gợi ý.'}</Text>
      </> : null}
      {tool === 'work' ? <>{workImage ? <Image source={{ uri: workImage }} style={[styles.photo, { height: 220 }]} resizeMode="contain" accessibilityLabel={workImageCurrent ? 'Ảnh bài em đã làm' : 'Ảnh bài làm trước khi sửa bằng chữ'} /> : null}
        {!workConfirmed ? <Text style={styles.error}>Bài làm chưa được xác nhận; mình đang hướng dẫn từ đề đã kiểm tra. Có chỗ chưa đọc rõ, em đối chiếu lại với ảnh nhé.</Text> : null}
        <MathText style={styles.body}>{work}</MathText>
        <AppButton title="Chỉnh chỗ chưa đọc đúng" variant="secondary" onPress={() => { setTool(null); edit('work'); }} /></> : null}
      {tool === 'menu' ? <>
        {Platform.OS === 'web' && step && !displayedReview && !summaryVisible
          ? <AppButton title="Gợi ý cho bố mẹ" variant="secondary" onPress={() => setTool('parent')} /> : null}
        {work ? <AppButton title="Xem bài em đã viết" variant="secondary" onPress={() => setTool('work')} /> : null}
        {lessonSummary && lesson.stepIndex >= lastReadingIndex ? <AppButton title="Xem lại tóm tắt đề" variant="secondary" onPress={() => setTool('summary')} /> : null}
        <AppButton title={saved ? 'Đã lưu bài của em' : 'Lưu bài để học tiếp'} loadingTitle="Đang lưu bài…" variant="secondary" disabled={saved || saving} loading={saving} onPress={() => void archive()} />
        <AppButton title="Chụp bài em đã làm để nhận xét" variant="secondary" onPress={() => { setTool(null); capture('ADD_WORK'); }} />
        <AppButton title="Chụp bài khác" variant="ghost" onPress={() => { setTool(null); capture(); }} /></> : null}
    </LessonSheet> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  preparing: { flex: 1, justifyContent: 'center', padding: 20 },
  desktopReading: { justifyContent: 'flex-start', paddingTop: 0, paddingBottom: 60 },
  readingSpaceAbove: { flexGrow: 1 },
  readingSpaceBelow: { flexGrow: 3 },
  header: { width: '100%', maxWidth: 740, alignSelf: 'center' }, headerWide: { maxWidth: 1180 },
  learningBody: { flex: 1, width: '100%', alignSelf: 'center' }, learningBodyWide: { maxWidth: 1180, flexDirection: 'row', gap: 10, paddingHorizontal: 18 },
  workspaceInsets: { paddingHorizontal: STUDENT_WEB.pageGutter },
  workspaceHeader: { maxWidth: '100%' },
  workspaceBody: { maxWidth: '100%', paddingHorizontal: 0, gap: 18 },
  workspaceContent: { maxWidth: '100%', paddingHorizontal: 0 },
  desktopSource: { flexBasis: '39%', flexGrow: 0, flexShrink: 0, minWidth: 0 },
  desktopSourceContent: { paddingTop: 16, paddingBottom: 20 },
  desktopLessonColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  desktopPhotoColumns: { gap: 18 },
  desktopWorkColumn: { flex: 1, width: 'auto', alignSelf: 'flex-start', minWidth: 0 },
  desktopContent: { maxWidth: 940, paddingHorizontal: 12, paddingBottom: 24 },
  desktopHero: { minHeight: 0, padding: 16 }, desktopMascot: { width: 62, height: 70 },
  desktopPhotos: { flexDirection: 'column' }, desktopPhotoCard: { flex: undefined },
  desktopPhoto: { height: 260, backgroundColor: COLORS.surface },
  lessonSidebar: { width: 244, flexGrow: 0, flexShrink: 0, marginVertical: 18, borderRadius: 24, backgroundColor: '#F0EAFB', borderWidth: 1, borderColor: '#E4D9F8' },
  lessonSidebarContent: { padding: 22 }, sidebarEyebrow: { fontFamily: FONTS.extraBold, fontSize: 10, letterSpacing: 1.2, color: '#9581B4' }, sidebarTitle: { fontFamily: FONTS.extraBold, fontSize: 22, color: COLORS.textPrimary, marginTop: 9, marginBottom: 25 },
  outlineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 15, paddingHorizontal: 8, borderRadius: 13, marginBottom: 7 }, outlineCurrent: { backgroundColor: '#FFF' },
  outlineNumber: { width: 29, height: 29, borderRadius: 15, backgroundColor: '#E2D7F4', alignItems: 'center', justifyContent: 'center' }, outlineNumberActive: { backgroundColor: '#8A60E9' }, outlineNumberText: { fontFamily: FONTS.extraBold, color: '#8C72B0', fontSize: 13 }, outlineText: { flex: 1, fontFamily: FONTS.bold, fontSize: 13, lineHeight: 20, color: '#8B7B9E' },
  sidebarMascot: { height: 142, width: '100%', marginTop: 24 }, sidebarCaption: { fontFamily: FONTS.regular, color: '#847399', fontSize: 13, lineHeight: 21, textAlign: 'center', marginTop: 15 },
  screen: { flex: 1, backgroundColor: COLORS.background }, flex: { flex: 1 },
  content: { flexGrow: 1, padding: 16, paddingBottom: 24, gap: 12, width: '100%', maxWidth: 680, alignSelf: 'center' }, contentWide: { maxWidth: 820, paddingHorizontal: 24 },
  webContent: { paddingBottom: 104 },
  reference: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 0 }, referenceWide: { maxWidth: 820, paddingHorizontal: 24 },
  toolsDock: { flexShrink: 0, width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, backgroundColor: COLORS.background, borderTopWidth: 1, borderTopColor: '#EAE2F7' },
  toolsDockWide: { maxWidth: 820, paddingHorizontal: 24 },
  tools: { flexDirection: 'row', gap: 8, padding: 6, borderRadius: 20, backgroundColor: '#F1EAFB' },
  tool: { flex: 1, minHeight: 52, justifyContent: 'center', alignItems: 'center', gap: 4, borderRadius: 14, backgroundColor: '#FFFFFF' },
  toolLabel: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  checking: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  checkingText: { flex: 1, fontFamily: FONTS.semiBold, fontSize: 13, color: COLORS.primaryDark },
  hero: { padding: 22, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#E8DEF7', minHeight: 181 },
  mascot: { width: 94, height: 112 }, eyebrow: { color: COLORS.primaryDark, fontFamily: FONTS.extraBold, fontSize: 11, letterSpacing: 1 },
  title: { fontSize: 23, lineHeight: 29, fontFamily: FONTS.extraBold, color: COLORS.textPrimary, marginVertical: 8 },
  heading: { fontSize: 17, lineHeight: 23, color: COLORS.textPrimary, fontFamily: FONTS.extraBold },
  stepPrompt: { borderRadius: 12, padding: 12, gap: 3, backgroundColor: '#F1EAFF' }, stepCaption: { fontFamily: FONTS.semiBold, fontSize: 12, lineHeight: 18, color: COLORS.textSecondary },
  body: { fontSize: 14, lineHeight: 21, color: COLORS.textSecondary, fontFamily: FONTS.regular },
  confirmedProblemText: { fontFamily: FONTS.bold, color: COLORS.textPrimary, fontSize: 16, lineHeight: 24 },
  reviewAction: { backgroundColor: '#EAF2FF', borderColor: '#C9DDF7', borderWidth: 1 },
  actionButtons: { gap: 10 },
  card: { backgroundColor: COLORS.surface, borderRadius: 18, padding: 14, gap: 12, borderWidth: 1, borderColor: '#EAE2F7', ...SHADOWS.small },
  activeStep: { gap: 10 }, stepNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 13, backgroundColor: '#FFF9ED', padding: 10 },
  reviewBack: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  stepNoteText: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 20, color: '#79698C' }, stepButton: { minHeight: 48, paddingVertical: 11, borderRadius: 16 },
  error: { color: '#963E22', fontSize: 15, lineHeight: 22, fontFamily: FONTS.semiBold },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  problemHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  problemToggle: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14 },
  problemIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: COLORS.surfaceSubdued, alignItems: 'center', justifyContent: 'center' },
  problemTitle: { fontSize: 17, lineHeight: 23, color: COLORS.textPrimary, fontFamily: FONTS.extraBold },
  problemEdit: { minHeight: 48, paddingHorizontal: 8, borderRadius: 15, borderWidth: 1, borderColor: '#E8E1F4', flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  problemPressed: { backgroundColor: COLORS.surfaceSubdued },
  problemContent: { borderTopWidth: 1, borderColor: '#EEE8F7', paddingTop: 14 },
  photos: { flexDirection: 'row', gap: 12 }, photoCard: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 18, padding: 8, gap: 5 },
  photo: { width: '100%', height: 120, borderRadius: 12, backgroundColor: '#F1EEF8' },
  caption: { fontSize: 12, color: COLORS.textSecondary, fontFamily: FONTS.bold },
  link: { fontSize: 15, lineHeight: 22, color: COLORS.primaryDark, fontFamily: FONTS.bold },
  linkButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  input: { minHeight: 130, borderRadius: 16, padding: 16, backgroundColor: '#F8F5FF', borderWidth: 1, borderColor: '#D7CDF2', fontFamily: FONTS.regular, fontSize: 16, lineHeight: 23, color: COLORS.textPrimary, textAlignVertical: 'top' },
  workCard: { backgroundColor: '#F0EBFC', padding: 16, borderRadius: 18, gap: 10 },
  confirm: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 }, progressCount: { color: '#9D8EB4', fontFamily: FONTS.bold, fontSize: 13 },
  stepNavigation: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  historyButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12 },
  historyLabel: { color: COLORS.primaryDark, fontFamily: FONTS.bold, fontSize: 13 }, historyDisabled: { opacity: .4 },
  historyChecked: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#ECF8F0' },
  rail: { flex: 1, flexDirection: 'row', gap: 3, padding: 4, borderRadius: 10, backgroundColor: '#E9F6EF' }, railStep: { flex: 1, height: 7, borderRadius: 4, backgroundColor: '#DCEEE5' },
  railActive: { backgroundColor: '#6CCF99' },
  question: { color: COLORS.textPrimary, fontFamily: FONTS.extraBold, fontSize: 16, lineHeight: 23 },
  expression: { backgroundColor: '#F1EBFF', borderRadius: 18, padding: 18 },
  expressionText: { fontSize: 24, lineHeight: 34, color: COLORS.primaryDark, fontFamily: FONTS.extraBold },
  choice: { minHeight: 48, borderRadius: 13, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderColor: '#DDD4F5', backgroundColor: '#FAF8FF' },
  choiceSelected: { backgroundColor: '#E8DEFF', borderColor: COLORS.primary }, choiceText: { color: COLORS.primaryDark, fontFamily: FONTS.bold, fontSize: 15, lineHeight: 21 },
  choiceCorrect: { backgroundColor: '#ECF8F0', borderColor: '#7CBA96' }, chosenCorrect: { fontFamily: FONTS.semiBold, fontSize: 12, lineHeight: 18, color: '#24794E', marginTop: 4 },
  choiceIncorrect: { backgroundColor: '#FFF4F0', borderColor: '#DBA396' }, checkedAnswer: { padding: 12, borderRadius: 13, borderWidth: 1.5, borderColor: '#7CBA96', backgroundColor: '#ECF8F0', gap: 5 },
  choiceFocused: { borderColor: COLORS.textPrimary, borderStyle: 'dashed', borderWidth: 2 },
  answerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' }, numberInput: { flex: 1, minWidth: 120, minHeight: 58, borderWidth: 1.5, borderColor: '#D7CDF2', backgroundColor: '#FAF8FF', borderRadius: 16, padding: 16, fontFamily: FONTS.bold, fontSize: 18, color: COLORS.textPrimary },
  fractionAnswer: { flex: 1, minWidth: 120, maxWidth: 300, borderWidth: 1.5, borderColor: '#D7CDF2', backgroundColor: '#FAF8FF', borderRadius: 16, padding: 12, gap: 4 },
  fractionNumber: { minHeight: 48, textAlign: 'center', fontFamily: FONTS.bold, fontSize: 20, color: COLORS.textPrimary },
  fractionBar: { height: 2, backgroundColor: COLORS.primaryDark, marginHorizontal: 16 },
  answerMode: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 12, backgroundColor: '#F0EBF8' },
  answerModeLabel: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  unit: { flexShrink: 1, maxWidth: '100%', color: COLORS.primaryDark, fontFamily: FONTS.bold, fontSize: 19 },
  explanation: { backgroundColor: '#E9F5EF', padding: 16, borderRadius: 16 }, feedback: { color: '#226A51', fontFamily: FONTS.bold, fontSize: 15, lineHeight: 23 },
  hintCard: { backgroundColor: '#F4EEFF', borderWidth: 1, borderColor: '#D7CDF2', padding: 16, borderRadius: 16, gap: 10 },
  hintBody: { fontFamily: FONTS.semiBold, fontSize: 14, lineHeight: 23, color: COLORS.textPrimary },
  hintNavigation: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  hintNavButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, borderRadius: 10 },
  incorrectFeedback: { gap: 5, padding: 12, borderRadius: 14, backgroundColor: '#FFF4F0', borderWidth: 1, borderColor: '#DBA396' },
  solutionToggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 6, borderRadius: 10 },
  solutionDetails: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: '#F5F1FC' },
  guidanceCard: { backgroundColor: '#F8F6FF', borderWidth: 1, borderColor: '#E0D8FA', padding: 16, borderRadius: 16, gap: 14 },
  guidanceItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  guidanceNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#EAE2FF', color: COLORS.primaryDark, textAlign: 'center', lineHeight: 28, fontFamily: FONTS.bold },
  completedStep: { gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#ECE6F5' },
});
