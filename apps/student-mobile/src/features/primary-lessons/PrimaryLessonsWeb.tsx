import React, { useCallback, useContext, useId, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '../../components/ui/AppButton';
import { MathText } from '../../components/domain/MathText';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { StudentPageHeader } from '../../components/ui/StudentPageHeader';
import { useIsCompactStudentWeb } from '../../components/ui/useIsCompactStudentWeb';
import { useWebPageScrollReset } from '../../components/ui/useWebPageScrollReset';
import { COLORS, FONTS, MATHVISION_COLORS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { AuthContext } from '../../context/AuthContext';
import { foldLessonSearch, matchesPrimaryLesson, primaryGrade } from '../../data/primaryMathLessons';
import type { PrimaryGrade, PrimaryLesson } from '../../data/primaryMathLessons';
import { getLessonArtwork } from '../lesson-artwork/lessonArtwork';
import { logFlowDomain, recognitionDraftStore } from '../recognition/state/recognitionDraftStore';
import { useStudentProfile } from '../student-profile/useStudentProfile';
import { getCurriculumProblem } from '../../data/primaryMathCurriculum';
import { getPrimaryMathExample } from '../../data/primaryMathExampleSteps';
import { loadLessons } from '../tutoring/learningHistory';
import { readLessonStorage, writeLessonStorage } from '../tutoring/lessonStorage';
import { CorrectAnswerFeedback } from '../tutoring/CorrectAnswerFeedback';

import { PRIMARY_CATALOG_ARTWORK } from './primaryCatalogArtwork';
import { checkPracticeAnswer, practiceHint } from './practiceAnswer';
import { LearningGradePicker } from './LearningGradePicker';
import { fetchPublishedStudentLessons, type DynamicPracticeMeta, type PublishedLessonExample, type ResolvedStudentCatalog } from './studentLessonsApi';

export function PrimaryLessonsWeb() {
  const pageScroll = useWebPageScrollReset();
  const auth = useContext(AuthContext);
  const owner = auth?.isAuthenticated ? auth.user?.id || auth.user?.userId : undefined;
  const { value, failed, retry } = useStudentProfile(owner);
  const currentGrade = primaryGrade(value?.gradeLevel);
  const [review, setReview] = useState<{ owner: string; current: PrimaryGrade; selected: PrimaryGrade }>();
  const grade = review && review.owner === owner && review.current === currentGrade ? review.selected : currentGrade;
  const compact = useIsCompactStudentWeb();
  const router = useRouter();
  const { q, lesson, section } = useLocalSearchParams<{ q?: string; lesson?: string; section?: string }>();
  const query = typeof q === 'string' ? q : '';
  const requestedLesson = typeof lesson === 'string' ? lesson : '';

  return <ScrollView ref={pageScroll} testID="student-page-scroll" keyboardShouldPersistTaps="handled" style={compact ? styles.compactBackground : styles.desktopBackground}
    contentContainerStyle={[styles.screen, compact ? styles.compactContent : styles.desktopContent]}>
    {compact && <StudentPageHeader compact title="Bài học" onBack={() => router.replace('/(tabs)')} onAvatar={() => router.push('/account')} />}
    {owner && currentGrade && grade && <LearningGradePicker current={currentGrade} selected={grade}
      onChange={selected => setReview({ owner, current: currentGrade, selected })} />}
    {owner && grade ? <LessonCatalog key={JSON.stringify([owner, grade, query, requestedLesson, section])}
      owner={owner} grade={grade} initialQuery={query} requestedLesson={requestedLesson}
      requestedSection={typeof section === 'string' ? section : ''} /> :
      owner && !failed && !value ? <Text accessibilityRole="status" style={styles.copy}>Đang mở chương trình học của em…</Text> :
        <RecoveryNotice title="Chưa tải được lớp của em" message="Em tải lại hồ sơ để mở đúng chương trình học nhé."
          actions={[{ label: 'Tải lại hồ sơ', onPress: retry }]} />}
  </ScrollView>;
}

type CatalogProps = {
  owner: string; grade: PrimaryGrade; initialQuery: string; requestedLesson: string; requestedSection: string;
};

function LessonCatalog(props: CatalogProps) {
  const { grade } = props;
  const [catalog, setCatalog] = useState<ResolvedStudentCatalog>();
  const [failed, setFailed] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const loadCatalog = useCallback(() => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setFailed(false);
    void fetchPublishedStudentLessons(grade, controller.signal)
      .then((resolved) => {
        if (!controller.signal.aborted) setCatalog(resolved);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCatalog(undefined);
          setFailed(true);
        }
      });
  }, [grade]);

  useFocusEffect(useCallback(() => {
    loadCatalog();
    return () => activeRequest.current?.abort();
  }, [loadCatalog]));
  if (failed) return <RecoveryNotice title="Chưa tải được bài học" message="Em thử tải lại danh mục bài học nhé."
    actions={[{ label: 'Tải lại bài học', onPress: loadCatalog }]} />;
  if (!catalog) return <Text accessibilityRole="status" style={styles.copy}>Đang tải bài học…</Text>;
  return <PublishedLessonCatalog {...props} catalog={catalog} />;
}

function PublishedLessonCatalog({ owner, grade, initialQuery, requestedLesson, requestedSection, catalog }:
  CatalogProps & { catalog: ResolvedStudentCatalog }) {
  const { chapters, examplesByLesson, practiceMetaByLesson } = catalog;
  const section = chapters.some(chapter => chapter.lessons.some(lesson =>
    lesson.practice.some(problem => problem.section === requestedSection))) ? requestedSection : '';
  const target = requestedLesson ? chapters.find(chapter => chapter.lessons.some(lesson => lesson.id === requestedLesson)) : undefined;
  const [query, setQuery] = useState(initialQuery);
  const [openedChapter, setOpenedChapter] = useState<string | null | undefined>(target?.id);
  const [openedLesson, setOpenedLesson] = useState(target ? requestedLesson : undefined);
  const [completed, setCompleted] = useState<string[]>([]);
  const [saved, setSaved] = useState<Set<string>>();
  const [savedUnavailable, setSavedUnavailable] = useState(false);
  const progressKey = `mathvision_practice_${Array.from(owner, character => character.codePointAt(0)!.toString(16)).join('_')}_${grade}`;
  const router = useRouter();
  useFocusEffect(useCallback(() => {
    let active = true;
    void readLessonStorage(progressKey).then(raw => {
      const entries: unknown = JSON.parse(raw ?? '[]');
      if (active && Array.isArray(entries)) {
        setCompleted(previous => [...new Set([...previous, ...entries.filter((entry): entry is string => typeof entry === 'string')])]);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [progressKey]));
  useFocusEffect(useCallback(() => {
    let active = true;
    setSavedUnavailable(false);
    void loadLessons(owner).then(lessons => {
      if (active) setSaved(new Set(lessons.flatMap(lesson => {
        const problem = getCurriculumProblem(lesson.problemText);
        return problem ? [problem.id] : [];
      })));
    }).catch(() => {
      if (active) {
        setSaved(undefined);
        setSavedUnavailable(true);
      }
    });
    return () => { active = false; };
  }, [owner]));
  const keyword = foldLessonSearch(query);
  const visible = useMemo(() => chapters.map(chapter => ({
    chapter,
    lessons: chapter.lessons.filter(lesson => (!section || lesson.practice.some(problem => problem.section === section))
      && matchesPrimaryLesson(chapter, lesson, keyword)),
  })).filter(group => group.lessons.length), [chapters, section, keyword]);
  const total = visible.reduce((sum, group) => sum + group.lessons.length, 0);
  const quickPractice = visible.flatMap(group => group.lessons).find(lesson => lesson.practice.length)?.practice[0];
  const changeQuery = (value: string) => {
    setQuery(value);
    setOpenedChapter(undefined);
    setOpenedLesson(undefined);
  };
  const markComplete = (id: string) => {
    const next = [...new Set([...completed, id])];
    setCompleted(next);
    // Keep only completion markers. Answers stay in the open exercise.
    void readLessonStorage(progressKey).then(raw => {
      const stored: unknown = JSON.parse(raw ?? '[]');
      const markers = Array.isArray(stored) ? stored.filter(entry => typeof entry === 'string') : [];
      return writeLessonStorage(progressKey, JSON.stringify([...new Set([...markers, ...next])]));
    }).catch(() => {});
  };

  return <>
    <style>{`
      [data-testid="catalog-lesson-search"] input:focus, [data-testid="catalog-practice-answer"]:focus { outline: none; }
      [data-testid="catalog-lesson-search"]:focus-within, [data-testid="catalog-practice-answer"]:focus { border-color: ${COLORS.primaryDark}; }
    `}</style>
    <LinearGradient colors={STUDENT_WEB.bannerGradient} start={{ x: 0, y: .3 }} end={{ x: 1, y: .8 }} style={styles.banner}>
      <Text accessibilityRole="header" style={styles.title}>Toán lớp {grade}</Text>
      <Text style={styles.bannerCopy}>{chapters.length} chương · {chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0)} bài học</Text>
      {saved && <Text style={styles.bannerCopy}>{chapters.flatMap(chapter => chapter.lessons)
        .filter(lesson => lesson.practice.some(problem => saved.has(problem.id))).length} bài học có bài làm đã lưu</Text>}
      {savedUnavailable && <Text role="status" style={styles.bannerCopy}>Chưa tải được bài đã lưu. Em mở lại trang để thử nhé.</Text>}
    </LinearGradient>
    <View testID="catalog-lesson-search" style={styles.search}>
      <Ionicons name="search-outline" size={21} color={COLORS.primaryDark} accessible={false} />
      <TextInput accessibilityLabel="Tìm bài học trong lớp" placeholder="Tìm chương hoặc bài học…" placeholderTextColor={COLORS.textMuted}
        maxLength={120} value={query} style={[styles.input, styles.searchInput]} onChangeText={changeQuery} />
      {query.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm bài học"
        style={styles.clear} onPress={() => changeQuery('')}>
        <Ionicons name="close" size={18} color={COLORS.primaryDark} accessible={false} />
      </Pressable>}
    </View>
    {requestedLesson && !target && <Text accessibilityRole="status" style={styles.copy}>Bài em mở không có trong chương trình lớp {grade}.</Text>}
    {section && <AppButton title={`Bỏ lọc: ${section}`} variant="secondary" onPress={() => router.replace('/(tabs)/lessons')} />}
    {keyword && <Text accessibilityLiveRegion="polite" style={styles.copy}>{total} bài học phù hợp</Text>}
    {quickPractice && <AppButton title="Bắt đầu học ngay" onPress={() => router.push({
      pathname: '/learning/math-guide', params: { problemText: quickPractice.problemText },
    })} />}
    {visible.map(({ chapter, lessons }) => {
      const isExpanded = openedChapter === undefined ? Boolean(keyword || section) : openedChapter === chapter.id;
      const chapterContent = `content-${chapter.id}`;
      return <View key={chapter.id} style={styles.chapter}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Chương ${chapters.indexOf(chapter) + 1}: ${chapter.title}`}
          aria-expanded={isExpanded} aria-controls={isExpanded ? chapterContent : undefined}
          onPress={() => {
            setOpenedChapter(isExpanded ? null : chapter.id);
            setOpenedLesson(undefined);
          }} style={styles.chapterButton}>
          <LessonPicture id={chapter.id} />
          <View style={styles.flex}>
            <Text style={styles.chapterTitle}>{chapters.indexOf(chapter) + 1}. {chapter.title}</Text>
            <Text style={styles.copy}>{lessons.length} bài học</Text>
          </View>
          <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={22} color={COLORS.primaryDark} accessible={false} />
        </Pressable>
        {isExpanded && <View nativeID={chapterContent} style={styles.lessons}>
          {lessons.map(lesson => {
            const open = openedLesson === lesson.id;
            const lessonNumber = chapter.lessons.indexOf(lesson) + 1;
            return <View key={lesson.id} style={styles.lesson}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Mở bài: ${lesson.title}`} aria-expanded={open}
                aria-controls={open ? `content-${lesson.id}` : undefined} style={styles.lessonButton}
                onPress={() => setOpenedLesson(open ? undefined : lesson.id)}>
                <LessonPicture id={lesson.id} />
                <Text style={[styles.lessonTitle, styles.flex]}>{lessonNumber}. {lesson.title}</Text>
                <Ionicons name={open ? 'chevron-up' : 'chevron-forward'} size={19} color={COLORS.primaryDark} accessible={false} />
              </Pressable>
              {open && <LessonDetails key={lesson.id} lesson={lesson} lessonNumber={lessonNumber} saved={saved} completed={completed} examples={examplesByLesson[lesson.id]} practice={practiceMetaByLesson[lesson.id]} onComplete={markComplete} />}
            </View>;
          })}
        </View>}
      </View>;
    })}
    {total === 0 && <Text style={styles.copy}>Chưa tìm thấy bài phù hợp. Em thử tìm bằng từ khác nhé.</Text>}
  </>;
}

function LessonPicture({ id }: { id: string }) {
  const source = PRIMARY_CATALOG_ARTWORK[id] ?? PRIMARY_CATALOG_ARTWORK['grade-3-review'];
  return <Image source={source} style={styles.picture} resizeMode="cover" accessible={false} />;
}

function LessonSection({ id, title, open, onPress, children }: {
  id: string; title: string; open: boolean; onPress: () => void; children: React.ReactNode;
}) {
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={title} aria-expanded={open} aria-controls={id}
      style={[styles.lessonButton, styles.sectionButton]} onPress={onPress}>
      <Text style={[styles.lessonTitle, styles.flex]}>{title}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={19} color={COLORS.primaryDark} aria-hidden />
    </Pressable>
    <View nativeID={id} style={open ? styles.sectionContent : undefined}>
      {open ? children : null}
    </View>
  </View>;
}

function LessonDetails({ lesson, lessonNumber, saved, completed, examples, practice, onComplete }: {
  lesson: PrimaryLesson; lessonNumber: number; saved?: Set<string>; completed: string[]; examples: PublishedLessonExample[]; practice: DynamicPracticeMeta[]; onComplete: (id: string) => void;
}) {
  const router = useRouter();
  const [openSection, setOpenSection] = useState<'examples' | 'practice'>();
  const [openItem, setOpenItem] = useState<string | number>();
  const [exampleHint, setExampleHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const toggleSection = (section: 'examples' | 'practice') => {
    setOpenSection(current => current === section ? undefined : section);
    setOpenItem(undefined);
    setExampleHint(false);
    setShowSolution(false);
  };
  return <View nativeID={`content-${lesson.id}`} style={styles.detail}>
    <MathText style={styles.copy}>{lesson.explanation}</MathText>
    <AreaDiagram lessonId={lesson.id} />
    <LessonSection id={`examples-${lesson.id}`} title={`${lessonNumber}.1 Ví dụ`} open={openSection === 'examples'} onPress={() => toggleSection('examples')}>
      {examples.map((example, index) => {
        const level = example.level;
        const title = examples.filter(item => item.level === level).length > 1
          ? `Ví dụ ${index + 1}` : level === 'easy' ? 'Ví dụ dễ' : 'Ví dụ nâng cao';
        const open = openItem === example.id;
        const detailId = `example-${lesson.id}-${example.id}`;
        const hintId = `${detailId}-hint`;
        const prepared = getPrimaryMathExample(lesson.id, level);
        const canOpenGuide = prepared?.problem === example.prompt && prepared.solution === example.answer;
        return <View key={example.id} style={styles.example}>
          <Pressable accessibilityRole="button" accessibilityLabel={title} aria-expanded={open}
            aria-controls={open ? detailId : undefined} style={[styles.lessonButton, styles.exampleButton]}
            onPress={() => { setOpenItem(open ? undefined : example.id); setExampleHint(false); setShowSolution(false); }}>
            <Text style={[styles.lessonTitle, styles.flex]}>{title}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={19} color={COLORS.primaryDark} accessible={false} />
          </Pressable>
          {open && <View nativeID={detailId} style={styles.detail}>
            <MathText style={styles.copy}>{example.prompt}</MathText>
            <Pressable accessibilityRole="button" aria-expanded={exampleHint}
              aria-controls={exampleHint ? hintId : undefined} onPress={() => setExampleHint(value => !value)} style={styles.action}>
              <Text style={styles.link}>{exampleHint ? 'Ẩn gợi ý cách giải' : 'Xem gợi ý cách giải'}</Text>
            </Pressable>
            {exampleHint && <View nativeID={hintId}><MathText style={styles.copy}>
              {example.hint || (canOpenGuide ? prepared.steps[0].hint : lesson.explanation)}
            </MathText></View>}
            {canOpenGuide ? <AppButton title="Học từng bước" accessibilityLabel={`Học từng bước: ${title}`}
              onPress={() => router.push({ pathname: '/learning/math-guide',
                params: { exampleId: lesson.id, exampleLevel: level, publishedExampleId: example.id } })} /> :
              <>
                <AppButton title={showSolution ? 'Ẩn lời giải' : 'Xem lời giải'} onPress={() => setShowSolution(value => !value)} />
                {showSolution && <MathText style={styles.copy}>{example.answer}</MathText>}
              </>}
          </View>}
        </View>;
      })}
    </LessonSection>
    <LessonSection id={`practice-${lesson.id}`} title={`${lessonNumber}.2 Luyện tập (${practice.length} bài)`}
      open={openSection === 'practice'} onPress={() => toggleSection('practice')}>
      {practice.map(({ problem, prompt: question, id, completionKey, legacyCompletionKey, answer: answerKey, hint }, position) => {
        const title = `Bài ${position + 1}`;
        const hintText = hint ?? problem?.guidance ?? practiceHint(lesson.id, position, lesson.explanation);
        const done = completed.includes(completionKey) || (!!legacyCompletionKey && completed.includes(legacyCompletionKey));
        const hasSaved = problem && saved?.has(problem.id);
        const open = openItem === position;
        const label = problem ? `${title} · ${problem.title}` : title;
        return <View key={id} style={styles.practice}>
          <Pressable accessibilityRole="button" accessibilityLabel={done ? `${label}, đã làm đúng` : label}
            aria-describedby={hasSaved ? `${id}-saved` : undefined}
            aria-expanded={open} aria-controls={open ? id : undefined} style={styles.lessonButton}
            onPress={() => setOpenItem(open ? undefined : position)}>
            {problem && <Image source={getLessonArtwork(problem.id).source} style={styles.image} resizeMode="contain" accessible={false} />}
            <View style={styles.flex}>
              <Text style={styles.lessonTitle}>{label}</Text>
              {hasSaved && <Text nativeID={`${id}-saved`} style={styles.copy}>Đã lưu bài làm</Text>}
            </View>
            {done && <Ionicons name="checkmark-circle" size={23} color="#24794E" accessible={false} />}
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={19} color={COLORS.primaryDark} accessible={false} />
          </Pressable>
          {open && <View nativeID={id} style={styles.detail}>
            <MathText style={styles.copy}>{question}</MathText>
            <PracticeResponse key={completionKey} title={title} question={question} answerKey={answerKey}
              hint={hintText} completed={done}
              onComplete={() => onComplete(completionKey)} />
            {problem && <View style={styles.actions}>
              <AppButton title="Học từng bước" accessibilityLabel={`Học từng bước: ${problem.title}`}
                onPress={() => router.push({ pathname: '/learning/math-guide', params: { problemText: problem.problemText } })} />
              <AppButton title="Chụp bài làm của em" variant="secondary" accessibilityLabel={`Chụp bài làm: ${problem.title}`} onPress={() => {
                recognitionDraftStore.clearDraft();
                logFlowDomain('ACQUIRE', 'MATH_TUTOR');
                router.push({ pathname: '/camera', params: { mode: 'MATH_TUTOR', problemText: problem.problemText } });
              }} />
            </View>}
          </View>}
        </View>;
      })}
    </LessonSection>
  </View>;
}

function PracticeResponse({ title, question, answerKey, hint, completed, onComplete }: {
  title: string; question: string; answerKey: string; hint: string; completed: boolean; onComplete: () => void;
}) {
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<'correct' | 'incorrect'>();
  const [hintVisible, setHintVisible] = useState(false);
  const responseId = useId();
  const correct = result === 'correct';
  const disabled = !answer.trim() || completed;
  const check = () => {
    if (disabled) return;
    const matches = checkPracticeAnswer(answer, answerKey, question);
    setResult(matches ? 'correct' : 'incorrect');
    setHintVisible(!matches);
    if (matches) onComplete();
  };
  if (completed) return correct ? <CorrectAnswerFeedback message="Em làm đúng rồi!" />
    : <Text style={styles.completed}>Em đã làm đúng bài này.</Text>;
  return <View style={styles.practiceResponse}>
    <TextInput accessibilityLabel={`Đáp án: ${title}`} aria-invalid={result === 'incorrect'}
      aria-describedby={hintVisible ? responseId : undefined}
      placeholder="Nhập đáp án" placeholderTextColor={COLORS.textSecondary}
      autoCapitalize="none" autoCorrect={false} maxLength={160} testID="catalog-practice-answer"
      style={[styles.input, styles.practiceInput]} value={answer}
      onChangeText={value => { setAnswer(value); setResult(undefined); }} onSubmitEditing={check} />
    <AppButton title="Kiểm tra đáp án" accessibilityLabel={`Kiểm tra đáp án: ${title}`} disabled={disabled} onPress={check} />
    {hintVisible && <View
      accessibilityLiveRegion={result === 'incorrect' ? 'polite' : undefined} style={styles.practiceHint}>
      {result === 'incorrect' && <Text style={styles.lessonTitle}>Chưa đúng. Em thử lại nhé!</Text>}
      <Text style={styles.lessonTitle}>Gợi ý cách giải</Text>
      <View nativeID={responseId}><MathText style={styles.copy}>{hint}</MathText></View>
    </View>}
  </View>;
}

const areaDimensions: Record<string, [columns: number, rows: number] | undefined> = {
  'grade-3-area-square-unit': [3, 3],
  'grade-3-area-rectangle': [6, 3],
  'grade-3-area-square': [4, 4],
};

function AreaDiagram({ lessonId }: { lessonId: string }) {
  const sides = areaDimensions[lessonId];
  if (!sides) return null;
  const [columns, rows] = sides;
  const caption = `${rows} hàng, mỗi hàng ${columns} ô vuông cạnh 1 cm`;
  return <View accessible accessibilityRole="image" accessibilityLabel={caption} style={styles.areaDiagram}>
    {Array.from({ length: rows }, (_, row) => <View key={row} style={styles.areaRow}>
      {Array.from({ length: columns }, (_, column) => <View key={column} style={styles.areaCell} />)}
    </View>)}
    <Text style={styles.copy}>{caption}</Text>
  </View>;
}

const styles = StyleSheet.create({
  screen: { width: '100%', alignSelf: 'center', gap: 14 },
  compactBackground: { backgroundColor: MATHVISION_COLORS.background },
  desktopBackground: { backgroundColor: STUDENT_WEB.background },
  compactContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 108 },
  desktopContent: { paddingHorizontal: STUDENT_WEB.pageGutter, paddingTop: 18, paddingBottom: 32 },
  banner: { borderRadius: STUDENT_WEB.radius, borderWidth: 1, borderColor: STUDENT_WEB.bannerBorder, gap: 4, padding: 18 },
  title: { fontFamily: FONTS.bold, fontSize: 30, color: STUDENT_WEB.surface },
  bannerCopy: { fontFamily: FONTS.regular, color: STUDENT_WEB.onBannerMuted, fontSize: 16, lineHeight: 24 },
  copy: { fontFamily: FONTS.regular, color: COLORS.textSecondary, fontSize: 16, lineHeight: 24 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderColor: '#DED1FF', borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  input: { flex: 1, minWidth: 0, minHeight: 48, color: COLORS.textPrimary, fontFamily: FONTS.regular, fontSize: 16 },
  searchInput: { paddingHorizontal: 8 },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chapter: { backgroundColor: '#FFFFFF', borderColor: '#DED1FF', borderWidth: 1, borderRadius: 18 },
  chapterButton: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12, minHeight: 70 },
  chapterTitle: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.textPrimary },
  flex: { flex: 1, minWidth: 0 },
  picture: { width: 48, height: 48, backgroundColor: '#EEE7FF', borderRadius: 12 },
  image: { width: 44, height: 44 },
  lessons: { padding: 10, gap: 8 },
  lesson: { backgroundColor: '#F7F3FF', borderRadius: 14 },
  lessonButton: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 64 },
  lessonTitle: { fontFamily: FONTS.bold, color: COLORS.textPrimary, fontSize: 17 },
  detail: { padding: 14, paddingTop: 4, gap: 12 },
  sectionButton: { minHeight: 52, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#EEE7FF' },
  sectionContent: { gap: 8, marginTop: 8, marginLeft: 12 },
  example: { borderRadius: 12, backgroundColor: '#FFFFFF' },
  exampleButton: { minHeight: 48, paddingVertical: 8, paddingHorizontal: 14 },
  practice: { borderRadius: 12, backgroundColor: '#FFFFFF' },
  completed: { color: '#216B45', fontFamily: FONTS.bold, fontSize: 16 },
  practiceResponse: { gap: 8, marginVertical: 6 },
  practiceInput: { flex: 0, borderWidth: 1, borderColor: '#B6A6DD', borderRadius: 12, paddingHorizontal: 12 },
  practiceHint: { gap: 4, backgroundColor: '#F3EDFF', padding: 12, borderRadius: 12 },
  action: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  link: { fontFamily: FONTS.bold, color: COLORS.primaryDark, fontSize: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  areaDiagram: { alignSelf: 'flex-start', gap: 2 },
  areaRow: { flexDirection: 'row', gap: 2 },
  areaCell: { width: 24, height: 24, borderWidth: 1, borderColor: '#7653BC', backgroundColor: '#DED1FF', borderRadius: 3 },
});
