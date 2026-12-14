import React, { useCallback, useContext, useRef, useState } from 'react';
import { isWideDesktopStudentWeb, useIsCompactStudentWeb } from '../../components/ui/useIsCompactStudentWeb';
import { useWebPageScrollReset } from '../../components/ui/useWebPageScrollReset';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import type { ViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../../context/AuthContext';
import { StudentPageHeader } from '../../components/ui/StudentPageHeader';
import { AppButton } from '../../components/ui/AppButton';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { MathText } from '../../components/domain/MathText';
import { COLORS, FONTS, SHADOWS, IS_STUDENT_WEB, MATHVISION_COLORS } from '../../constants/theme';
import { loadCompletedLessons, loadLessonNotes, loadLessons, type SavedLesson } from '../../features/tutoring/learningHistory';
import { loadLearningProgress, type LearningProgress } from '../../features/tutoring/learningProgress';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { LessonSheet } from '../../features/tutoring/LessonSheet';
import { recognitionDraftStore } from '../../features/recognition/state/recognitionDraftStore';

import { PersonalPageHeader, PersonalPanel, personalWebStyles as web } from '../../features/student-profile/PersonalWeb';
import { NotebookAside, ProfileIdentity, type NotebookTab, type NotebookCounts } from '../../features/student-profile/ProfileWeb';
import { NotebookEntrySheet } from '../../features/student-profile/NotebookEntrySheet';

type Notebook = { saved: SavedLesson[]; completed: SavedLesson[]; notes: SavedLesson[]; progress: LearningProgress | null };
const emptyNotebook: Notebook = { saved: [], completed: [], notes: [], progress: null };
const notebookIcons = {
  saved: { icon: 'bookmark', background: '#ECE5FF', color: '#4D33B4' },
  work: { icon: 'book', background: '#E1F1FC', color: '#195582' },
  notes: { icon: 'pencil', background: '#FFF0CD', color: '#804C09' },
} as const;

export default function ProfileScreen() {
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const accountId = user?.id || user?.userId;
  const owner = accountId || user?.email;
  const canOpenParentMode = Boolean(accountId && auth?.isAuthenticated && user?.role === 'STUDENT' && user.active === true);
  return <ProfileContent key={owner ?? 'signed-out'} owner={owner} canOpenParentMode={canOpenParentMode} />;
}

export function ProfileContent({ owner, savedOnly = false, initialTab = 'saved', canOpenParentMode = false }: {
  owner?: string; savedOnly?: boolean; initialTab?: NotebookTab; canOpenParentMode?: boolean;
}) {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const compactWeb = useIsCompactStudentWeb();
  const pageScroll = useWebPageScrollReset(compactWeb && !savedOnly && section === 'saved');
  const desktopWeb = IS_STUDENT_WEB && !compactWeb;
  const [pageWidth, setPageWidth] = useState(0), [tab, setTab] = useState<NotebookTab>(initialTab);
  const [history, setHistory] = useState(emptyNotebook), [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0), [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState<SavedLesson | null>(null);
  const [oldestFirst, setOldestFirst] = useState(false);
  const notebookTabs = useRef<ViewInstance>(null);
  useFocusEffect(useCallback(() => {
    if (!compactWeb || savedOnly || section !== 'saved') return;
    setTab('saved');
    const frame = requestAnimationFrame(() => {
      if (notebookTabs.current instanceof HTMLElement) {
        notebookTabs.current.scrollIntoView({ block: 'start', behavior: 'instant' });
        router.setParams({ section: undefined });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [compactWeb, router, savedOnly, section]));
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!IS_STUDENT_WEB) { setHistory(emptyNotebook); setLoading(true); }
    setError(false); setMenu(null);
    const request = IS_STUDENT_WEB
      ? Promise.all([loadLessons(owner), loadCompletedLessons(owner), loadLessonNotes(owner), loadLearningProgress(owner)])
          .then(([saved, completed, notes, progress]) => ({ saved, completed, notes, progress }))
      : loadLessons(owner).then(saved => ({ ...emptyNotebook, saved }));
    request.then(items => { if (active) setHistory(items); }).catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  // The retry key intentionally reruns this focused-screen request and cancels the previous one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, attempt]));
  const capture = () => { recognitionDraftStore.clearDraft(); router.push({ pathname: '/camera', params: { mode: 'MATH_TUTOR' } }); };
  const open = (lesson: SavedLesson) => router.push({ pathname: '/learning/math-guide', params: lesson.example
    ? { exampleId: lesson.example.lessonId, exampleLevel: lesson.example.level }
    : { problemText: lesson.problemText, workText: lesson.workText, lessonId: lesson.id, reflection: lesson.reflection } });
  const completedIds = new Set(history.completed.map(item => item.id));
  const inProgress = history.progress && !completedIds.has(history.progress.lessonId) ? history.progress : null;
  const resume = (progress: LearningProgress) => router.push({ pathname: '/learning/math-guide', params: {
    problemText: progress.problemText, workText: progress.workText, lessonId: progress.lessonId, notebookResume: '1',
  } });
  const work = history.saved.filter(item => item.workText.trim() && !completedIds.has(item.id) && item.id !== inProgress?.lessonId);
  const learned = IS_STUDENT_WEB ? history.completed : work;
  const notes = IS_STUDENT_WEB ? history.notes : history.saved.filter(item => item.reflection.trim());
  const matching = tab === 'work' ? learned : tab === 'notes' ? notes : history.saved;
  const items = IS_STUDENT_WEB ? [...matching].sort((a, b) => oldestFirst ? a.timestamp - b.timestamp : b.timestamp - a.timestamp) : matching;
  const hasResume = tab === 'work' && !!inProgress;
  const counts: NotebookCounts | undefined = error || loading ? undefined : {
    saved: history.saved.length, work: learned.length + Number(!!inProgress), notes: notes.length,
  };
  const webWide = desktopWeb && pageWidth >= 840;
  const notebookGrid = webWide && pageWidth >= 1100 && savedOnly;
  const games = <Pressable accessibilityRole="button" accessibilityLabel="Trò chơi rèn luyện cho em"
    onPress={() => router.push('/games')}
    style={({ pressed }) => [styles.games, pressed && styles.pressed]}>
    <Ionicons name="game-controller-outline" size={26} color={COLORS.primaryDark} accessible={false} />
    <Text style={styles.gamesTitle}>Trò chơi rèn luyện cho em</Text>
    <Ionicons name="chevron-forward" size={22} color={COLORS.primaryDark} accessible={false} />
  </Pressable>;
  const notebook = <>
      <View ref={notebookTabs} style={[styles.tabs, (desktopWeb || savedOnly) && styles.webTabs, compactWeb && !savedOnly && styles.compactTabs]}>{([['saved', 'Bài đã lưu'], ['work', IS_STUDENT_WEB ? 'Bài đã học' : 'Bài làm'], ['notes', 'Ghi chú']] as const).map(([value, label]) => <Pressable
        key={value} accessibilityRole={IS_STUDENT_WEB ? 'button' : 'tab'} accessibilityLabel={label}
        accessibilityState={IS_STUDENT_WEB ? undefined : { selected: tab === value }} aria-pressed={IS_STUDENT_WEB ? tab === value : undefined}
        onPress={() => setTab(value)} style={[styles.tab, IS_STUDENT_WEB && styles.webTab, tab === value && (desktopWeb || savedOnly ? styles.webSelected : compactWeb ? styles.compactSelected : styles.tabSelected)]}>
        {IS_STUDENT_WEB && <Ionicons name={notebookIcons[value].icon} size={14} color={tab === value ? '#FFF' : notebookIcons[value].color} accessible={false} />}
        <Text style={[styles.tabText, IS_STUDENT_WEB && styles.webSecondary, tab === value && styles.white]}>{label}</Text>
      </Pressable>)}</View>
      <View style={styles.listHeading}>
        <Text accessibilityRole={IS_STUDENT_WEB ? 'header' : undefined} style={styles.heading}>{tab === 'saved' ? 'Những bài học của em' : tab === 'work' ? IS_STUDENT_WEB ? 'Hành trình học từng bước' : 'Bài em đã viết' : 'Điều em ghi nhớ'}</Text>
        {(!IS_STUDENT_WEB || (!error && !loading)) && <Text style={[styles.count, IS_STUDENT_WEB && styles.webSecondary]}>{items.length + Number(hasResume)} bài</Text>}
      </View>
      {(desktopWeb || savedOnly) && items.length > 1 && <Pressable accessibilityRole="button"
        accessibilityLabel={oldestFirst ? 'Sắp xếp bài mới nhất trước' : 'Sắp xếp bài cũ nhất trước'}
        onPress={() => setOldestFirst(value => !value)} style={styles.sortButton}>
        <Ionicons name="swap-vertical-outline" size={18} color={STUDENT_WEB.primary} accessible={false} />
        <Text style={styles.sortLabel}>{oldestFirst ? 'Cũ nhất trước' : 'Mới nhất trước'}</Text>
      </Pressable>}
      {tab === 'work' && !IS_STUDENT_WEB && <Text style={styles.caption}>
        Nội dung em đã lưu bằng chữ. Ảnh riêng tư không lưu trong góc học tập.
      </Text>}
      {hasResume && !error && !loading && <Pressable accessibilityRole="button"
        accessibilityLabel={'Học tiếp: ' + inProgress.problemText.slice(0, 60)} onPress={() => resume(inProgress)}
        style={({ pressed }) => [styles.resumeCard, pressed && styles.pressed]}>
        <Ionicons name="play-circle-outline" size={25} color={STUDENT_WEB.primary} accessible={false} />
        <View style={styles.copy}>
          <Text style={styles.heading}>Học tiếp bài đang dở</Text>
          <Text style={styles.lessonTitle} numberOfLines={2}>{inProgress.problemText}</Text>
        </View>
      </Pressable>}
      {error ? <RecoveryNotice dialog title="Chưa mở được bài đã lưu" message="Em thử lại nhé." actions={[
        { label: 'Thử lại', accessibilityLabel: 'Tải lại bài đã lưu', icon: 'refresh-outline', onPress: () => setAttempt(value => value + 1) },
      ]} /> : loading ? <ActivityIndicator accessibilityLabel="Đang mở bài đã lưu" color={COLORS.primary} />
        : items.length ? <View testID="notebook-list" style={[styles.list, notebookGrid && styles.notebookGrid]}>{items.map((lesson, index) => <View key={lesson.id} testID="notebook-tile" style={[styles.lesson, (desktopWeb || savedOnly) && styles.webLesson, compactWeb && !savedOnly && styles.compactLesson, notebookGrid && (isWideDesktopStudentWeb(pageWidth) && index === items.length - 1 && items.length % 2 === 1 ? styles.notebookLastTile : styles.notebookTile)]}>
          <Pressable accessibilityRole="button"
            accessibilityLabel={((IS_STUDENT_WEB && tab !== 'saved') ? 'Xem lại: ' : 'Học tiếp: ') + (lesson.problemText || lesson.workText).slice(0, 60)}
            onPress={() => { if (IS_STUDENT_WEB && tab !== 'saved') setMenu(lesson); else open(lesson); }} style={({ pressed }) => [styles.lessonOpen, pressed && styles.pressed]}>
            <View style={[styles.thumbnail, IS_STUDENT_WEB && styles.webThumbnail,
              { backgroundColor: IS_STUDENT_WEB ? notebookIcons[tab].background : ['#F0EBF9', '#FFF3DF', '#EAF3FD'][index % 3] }]}
              accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden>
              {IS_STUDENT_WEB ? <>
                <View style={styles.iconHighlight} />
                <Ionicons name={notebookIcons[tab].icon} size={22} color={notebookIcons[tab].color} accessible={false} />
              </> : <>
                <View style={styles.paperLines}>{[0, 1, 2, 3, 4].map(line => <View key={line} style={styles.paperLine} />)}</View>
                <MathText style={styles.thumbnailText}>{(tab === 'notes' ? lesson.reflection : lesson.workText || lesson.problemText).slice(0, 65)}</MathText>
              </>}
            </View>
            <View style={styles.copy}><MathText style={styles.lessonTitle}>{lesson.problemText || lesson.workText}</MathText>
              <Text style={[styles.date, IS_STUDENT_WEB && styles.webSecondary]}>{new Date(lesson.timestamp).toLocaleDateString('vi-VN')}
                {tab === 'notes' && IS_STUDENT_WEB ? '' : completedIds.has(lesson.id) ? ' · Đã hoàn thành' : ` · ${lesson.reviewedSteps} bước đã xem`}</Text>
              {tab === 'notes' ? IS_STUDENT_WEB ? <Text style={styles.note} numberOfLines={3}>{lesson.reflection}</Text>
                : <MathText style={styles.note}>{lesson.reflection}</MathText> : null}</View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Tùy chọn bài ' + (index + 1)} onPress={() => setMenu(lesson)} style={styles.more}>
            <Ionicons name="ellipsis-horizontal" size={19} color={STUDENT_WEB.primary} accessible={false} />
          </Pressable>
        </View>)}</View> : hasResume ? null : <View style={[styles.empty, IS_STUDENT_WEB && styles.webEmpty, compactWeb && !savedOnly && styles.compactEmpty]}>
          <Image source={require('../../../assets/illustrations/approved/saved.webp')} style={styles.art} resizeMode="contain" accessible={false} />
          <Text style={styles.emptyTitle}>{tab === 'notes' ? IS_STUDENT_WEB ? 'Chưa có ghi chú' : 'Ghi lại cách nghĩ của em'
            : tab === 'work' ? IS_STUDENT_WEB ? 'Chưa có bài đã học' : 'Chưa có bài làm đã lưu' : 'Bài học hay, mình giữ lại nhé!'}</Text>
          <Text style={[styles.emptyText, IS_STUDENT_WEB && styles.webSecondary]}>{tab === 'notes'
            ? IS_STUDENT_WEB ? 'Mở một bài đã học hoặc đã lưu để viết điều em muốn nhớ.' : 'Khi lưu bài, em viết một điều vừa hiểu. Ghi chú sẽ xuất hiện ở đây.'
            : IS_STUDENT_WEB && tab === 'work' ? 'Hoàn thành một bài trong luồng học từng bước để xem lại tại đây.'
              : 'Chụp bài toán, cùng học từng bước rồi lưu lại để lần sau học tiếp.'}</Text>
          {IS_STUDENT_WEB && tab === 'notes' ? <AppButton title={history.completed.length ? 'Xem bài đã học' : 'Xem bài đã lưu'} onPress={() => setTab(history.completed.length ? 'work' : 'saved')} />
            : IS_STUDENT_WEB && tab === 'work' ? <AppButton title="Mở Bài học" onPress={() => router.push('/(tabs)/lessons')} />
            : <AppButton title="Chụp bài toán" onPress={capture} />}
        </View>}
  </>;
  return <SafeAreaView style={[styles.screen, desktopWeb && styles.webScreen, compactWeb && styles.compactScreen]} onLayout={event => setPageWidth(event.nativeEvent.layout.width)} edges={['top']}>
    <ScrollView ref={pageScroll} testID="student-page-scroll" contentContainerStyle={[styles.content, pageWidth >= 768 && styles.contentWide, desktopWeb && styles.webContent]} showsVerticalScrollIndicator={IS_STUDENT_WEB}>
      {(desktopWeb || savedOnly) ? <PersonalPageHeader title={savedOnly ? 'Bài đã lưu' : 'Của em'}
        onBack={() => savedOnly ? router.replace('/(tabs)/profile') : router.replace('/(tabs)')}
        backLabel={savedOnly ? 'Về trang của em' : 'Về trang chủ'} onAccount={() => router.push('/account')} />
        : <StudentPageHeader compact title="Của em" onBack={() => router.replace('/(tabs)')} />}
      {IS_STUDENT_WEB && (desktopWeb || savedOnly) ? (savedOnly ? (
        <View style={[web.columns, webWide && web.wide]}>
          <View style={[web.stack, webWide && web.mainGrow]}>
            <PersonalPanel title="Sổ học tập" icon="bookmark-outline">{notebook}</PersonalPanel>
          </View>
          <View style={[web.stack, webWide && web.sideGrow]}>
            <NotebookAside counts={counts} onCapture={capture} />
          </View>
        </View>
      ) : <ProfileIdentity owner={owner} counts={counts} wide={webWide} desktopWeb canOpenParentMode={canOpenParentMode} />) : <>
        {!savedOnly && owner && <ProfileIdentity owner={owner} counts={counts} wide={false} canOpenParentMode={canOpenParentMode} />}
        {!IS_STUDENT_WEB && games}{notebook}
      </>}
    </ScrollView>
    {menu && IS_STUDENT_WEB ? <NotebookEntrySheet owner={owner} lesson={menu} tab={tab}
      existingNote={notes.find(note => note.id === menu.id)?.reflection} onClose={() => setMenu(null)}
      onChanged={() => { setMenu(null); setAttempt(value => value + 1); }} onOpen={() => {
        setMenu(null);
        open(tab === 'notes' ? history.completed.find(item => item.id === menu.id) ?? history.saved.find(item => item.id === menu.id) ?? { ...menu, reflection: '' } : menu);
      }} /> : menu ? <LessonSheet title="Bài học của em" onClose={() => setMenu(null)}>
      <MathText style={styles.emptyText}>{menu.problemText || menu.workText}</MathText>
      <AppButton title="Mở bài học" onPress={() => { const selected = menu; setMenu(null); open(selected); }} />
      {!IS_STUDENT_WEB && menu.reflection ? <><Text style={styles.heading}>Ghi chú của em</Text><MathText style={styles.emptyText}>{menu.reflection}</MathText></> : null}
      <AppButton title="Đóng" variant="secondary" onPress={() => setMenu(null)} />
    </LessonSheet> : null}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF9FF' },
  content: { flexGrow: 1, padding: 20, paddingTop: 12, paddingBottom: 108, width: '100%', maxWidth: 960, alignSelf: 'center', gap: 16 }, contentWide: { paddingBottom: 32 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: '#F0EBFA', borderRadius: 15 },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12 }, tabSelected: { backgroundColor: '#8951FF', boxShadow: '0 3px 7px #8B52FF25' },
  tabText: { fontFamily: FONTS.extraBold, fontSize: 13, color: '#7C6B9C' }, white: { color: '#FFF' },
  listHeading: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginTop: 7 },
  heading: { fontFamily: FONTS.extraBold, fontSize: 17, color: COLORS.textPrimary }, count: { fontFamily: FONTS.bold, color: '#8E7DA8', fontSize: 12 },
  list: { gap: 12 }, lesson: { flexDirection: 'row', alignItems: 'center', borderRadius: 19, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EEE8F7', padding: 9, boxShadow: '0 3px 12px #47307505' },
  lessonOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 90 }, copy: { flex: 1, minWidth: 0 },
  thumbnail: { width: 74, height: 78, borderRadius: 13, padding: 8, overflow: 'hidden', justifyContent: 'center', borderWidth: 1, borderColor: '#E3DCED' },
  thumbnailText: { fontFamily: FONTS.regular, fontSize: 10, lineHeight: 17, color: '#786B8F', transform: [{ rotate: '-3deg' }] },
  paperLines: { ...StyleSheet.absoluteFill, paddingTop: 12, gap: 12 }, paperLine: { height: 1, backgroundColor: '#B4A7CC40' },
  lessonTitle: { fontFamily: FONTS.extraBold, fontSize: 14, lineHeight: 21, color: '#40335D' }, date: { fontFamily: FONTS.regular, fontSize: 11, lineHeight: 18, color: '#8C7E9E', marginTop: 5 },
  note: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 21, color: STUDENT_WEB.ink, marginTop: 5 }, more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', padding: 24, borderRadius: 24, backgroundColor: '#F3EEFD', gap: 17 }, art: { width: 136, height: 132 },
  emptyTitle: { fontFamily: FONTS.extraBold, fontSize: 20, color: '#4F3973', textAlign: 'center' }, emptyText: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 23, color: '#7A6B92' },
  caption: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 19, color: '#8B7DA1' },
  resumeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1,
    borderColor: STUDENT_WEB.border, borderRadius: 14, backgroundColor: STUDENT_WEB.soft },
  games: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, padding: 20, borderRadius: 25, backgroundColor: COLORS.surface, ...SHADOWS.small },
  gamesTitle: { flex: 1, minWidth: 0, fontFamily: FONTS.bold, fontSize: 17, lineHeight: 26, color: COLORS.textPrimary },
  error: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.errorText }, pressed: { opacity: .7 },
  compactScreen: { backgroundColor: MATHVISION_COLORS.background },
  compactTabs: { backgroundColor: MATHVISION_COLORS.surfaceSubdued, borderRadius: 14 },
  compactSelected: { backgroundColor: MATHVISION_COLORS.primaryDark },
  compactEmpty: { backgroundColor: MATHVISION_COLORS.surface },
  compactLesson: { borderColor: MATHVISION_COLORS.border, boxShadow: 'none' },
  webScreen: { backgroundColor: STUDENT_WEB.background },
  webContent: { maxWidth: '100%', paddingTop: 18, paddingHorizontal: STUDENT_WEB.pageGutter },
  webTabs: { backgroundColor: STUDENT_WEB.soft, borderRadius: 14 },
  webTab: { flexDirection: 'row', gap: 4 },
  sortButton: { minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: STUDENT_WEB.border, paddingHorizontal: 10, gap: 7, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end' },
  sortLabel: { color: STUDENT_WEB.primary, fontFamily: FONTS.bold, fontSize: 13 },
  notebookGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  notebookTile: { width: '48.5%', flexGrow: 1, maxWidth: '50%' },
  notebookLastTile: { width: '100%' },
  webSelected: { backgroundColor: '#713CF7', boxShadow: '0 3px 9px #6631DC4D' },
  webSecondary: { color: STUDENT_WEB.muted },
  webThumbnail: { width: 46, height: 46, alignItems: 'center', borderColor: 'transparent' },
  iconHighlight: { position: 'absolute', top: 4, left: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF8C' },
  webLesson: { borderColor: STUDENT_WEB.border, backgroundColor: STUDENT_WEB.surface, boxShadow: 'none' },
  webEmpty: { borderWidth: 1, borderColor: STUDENT_WEB.border, backgroundColor: STUDENT_WEB.background },
});
