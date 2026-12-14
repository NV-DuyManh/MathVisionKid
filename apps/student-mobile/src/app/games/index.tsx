import React, { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isCompactStudentWeb } from '../../components/ui/useIsCompactStudentWeb';
import { useWebPageScrollReset } from '../../components/ui/useWebPageScrollReset';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { AppButton } from '../../components/ui/AppButton';
import { AuthContext } from '../../context/AuthContext';
import { COLORS, FONTS, IS_STUDENT_WEB, SIZES } from '../../constants/theme';
import { STAR_QUEST, TRAINING_CATALOG, supportsTrainingGrade } from '../../features/training-games/catalog';
import { GAME_COVERS, GameCover } from '../../features/training-games/GameCover';
import { trainingAccess } from '../../features/training-games/identity';
import { trainingTrace } from '../../features/training-games/diagnostics';
import { trainingResults } from '../../features/training-games/resultStore';
import { cancelGameDisplay, enterGameDisplay } from '../../features/training-games/GameDisplay';
import type { TrainingGameId, TrainingSessionResult } from '@mathvisionkid/training-games';
import { useStudentProfile } from '../../features/student-profile/useStudentProfile';
import { StudentLeaderboard } from '../../features/student-profile/StudentLeaderboard';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { readGameTimeStatus } from '../../features/student-profile/studentUsage';
import { StudentPauseScreen } from '../../features/student-profile/StudentPauseScreen';
import { primaryGrade } from '../../data/primaryMathLessons';
import { StudentTabBar } from '../(tabs)/_layout';

const lobbyDestinations = {
  index: '/(tabs)',
  lessons: '/(tabs)/lessons',
  achievements: '/(tabs)/achievements',
  profile: '/(tabs)/profile',
} as const;
const lobbyTabs = Object.keys(lobbyDestinations).map(name => ({ key: name, name }));

const gameFilters = [
  { label: 'Tất cả', ids: [] },
  { label: 'Quãng đường', ids: ['terrain-racing'] },
  { label: 'Phân số', ids: ['energy-defense', 'planet-rescue'] },
  { label: 'Hình học', ids: ['block-island'] },
  { label: 'Tư duy', ids: ['race-to-finish'] },
] as const;

export default function GamesScreen() {
  const auth = useContext(AuthContext);
  const router = useRouter();
  const pageScroll = useWebPageScrollReset();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromBottomBar = IS_STUDENT_WEB && from === 'student-tabs';
  const opening = useRef(false);
  const gameCheck = useRef<AbortController | null>(null);
  const { width } = useWindowDimensions();
  const compactWeb = isCompactStudentWeb(width);
  const desktopWeb = IS_STUDENT_WEB && !compactWeb;
  const access = trainingAccess(auth?.user, !!auth?.isAuthenticated);
  const studentId = access.kind === 'student' ? access.studentId : null;
  const [notice, setNotice] = useState<{ owner: string; reason: 'game-limit' | 'connection' }>();
  const dialog = notice?.owner === studentId ? notice : undefined;
  const closeNotice = () => setNotice(undefined);
  const webProfile = useStudentProfile(IS_STUDENT_WEB ? studentId ?? undefined : undefined);
  const usesProfileGrade = IS_STUDENT_WEB && access.kind === 'student';
  const grade = access.kind === 'trial' ? 5 : primaryGrade(webProfile.failed ? undefined : webProfile.value?.gradeLevel);
  const [filter, setFilter] = useState<number>(0);
  const availableGames = usesProfileGrade
    ? TRAINING_CATALOG.filter(game => supportsTrainingGrade(game.grades, grade)) : TRAINING_CATALOG;
  const pageGames = availableGames.filter(game =>
    !desktopWeb || !filter || gameFilters[filter].ids.some(id => id === game.id));
  const Layout = IS_STUDENT_WEB ? View : React.Fragment;
  useEffect(() => {
    trainingTrace('catalog-access', { mode: access.kind, loading: !!auth?.isLoading, authenticated: !!auth?.isAuthenticated });
  }, [access.kind, auth?.isLoading, auth?.isAuthenticated]);
  const [recent, setRecent] = useState<{ owner: string; rows: Record<string, TrainingSessionResult | undefined>; failed: boolean }>({ owner: '', rows: {}, failed: false });
  const saveError = useSyncExternalStore(trainingResults.subscribe, () => studentId ? trainingResults.error(studentId) : null, () => null);
  useFocusEffect(useCallback(() => {
    opening.current = false;
    if (!studentId) return;
    let active = true;
    const read = async () => {
      try {
        const rows = await Promise.all(TRAINING_CATALOG.map(async game => [game.id, (await trainingResults.history(studentId, game.id))[0]] as const));
        if (active) setRecent({ owner: studentId, rows: Object.fromEntries(rows), failed: false });
      } catch { if (active) setRecent({ owner: studentId, rows: {}, failed: true }); }
    };
    void read(); const unsubscribe = trainingResults.subscribe(() => { void read(); });
    return () => {
      active = false;
      gameCheck.current?.abort();
      gameCheck.current = null;
      unsubscribe();
    };
  }, [studentId]));

  async function openGame(gameId: TrainingGameId | undefined, navigate: () => void) {
    if (opening.current || dialog || access.kind === 'blocked') return;
    opening.current = true;
    if (access.kind === 'trial') { navigate(); return; }
    if (gameId) enterGameDisplay(gameId);
    const request = new AbortController();
    gameCheck.current = request;
    try {
      const reached = await readGameTimeStatus(request.signal);
      if (request.signal.aborted) { cancelGameDisplay(); return; }
      if (!reached) { navigate(); return; }
      cancelGameDisplay();
      setNotice({ owner: access.studentId, reason: 'game-limit' });
      opening.current = false;
    } catch {
      if (request.signal.aborted) { cancelGameDisplay(); return; }
      cancelGameDisplay();
      setNotice({ owner: access.studentId, reason: 'connection' });
      opening.current = false;
    } finally {
      if (gameCheck.current === request) gameCheck.current = null;
    }
  }

  if (auth?.isLoading) return null;
  if (!auth?.isAuthenticated) return <Redirect href="/login" />;

  const leaderboard = IS_STUDENT_WEB && access.kind === 'student' && <View
    style={styles.webAside} {...{ dataSet: compactWeb ? { studentGameMobileRanking: 'true' } : { studentGameAside: 'true' } }}>
    <StudentLeaderboard key={studentId} owner={studentId ?? undefined} profile={webProfile.value} surface="games" />
  </View>;

  return <SafeAreaView style={styles.screen} edges={compactWeb ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}
    {...(IS_STUDENT_WEB ? { dataSet: { studentGameCatalog: 'true' } } : {})}>
    <ScrollView ref={pageScroll} testID="student-page-scroll" aria-hidden={!!dialog || undefined} accessibilityElementsHidden={!!dialog}
      importantForAccessibility={dialog ? 'no-hide-descendants' : 'auto'}
      contentContainerStyle={[styles.content, desktopWeb && styles.webContent, compactWeb && styles.mobileContent]}>
    <View style={[styles.header, desktopWeb && styles.webHeader]}>
      {!desktopWeb && <Pressable accessibilityRole="button" accessibilityLabel={fromBottomBar ? 'Quay lại' : 'Quay lại tab Của em'}
        onPress={() => {
          if (fromBottomBar && router.canGoBack()) router.back();
          else router.dismissTo(fromBottomBar ? '/(tabs)' : '/(tabs)/profile');
        }}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
        <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} accessible={false} />
      </Pressable>}
      {desktopWeb ? <View style={styles.webHeadingCopy}>
        <Text accessibilityRole="header" style={[styles.title, styles.webTitle]}>Khu trò chơi toán học</Text>
        <Text style={styles.copy}>Chọn một trò để luyện tính nhẩm, phân số và tư duy toán học.</Text>
      </View> : <><Text accessibilityRole="header" style={styles.title}>Khu trò chơi</Text><View style={styles.placeholder} /></>}
    </View>
    {access.kind === 'blocked' && <Text accessibilityRole="alert" style={styles.notice}>{access.message}</Text>}
    {access.kind === 'trial' && <Text accessibilityRole="alert" style={styles.notice}>Chơi thử không lưu thành tích. Tài khoản dùng thử chưa có hồ sơ học sinh thật; dữ liệu lượt thử chỉ giữ tạm và được bỏ khi thoát trò chơi.</Text>}
    {saveError && (IS_STUDENT_WEB && !dialog && studentId ? <RecoveryNotice dialog title="Chưa lưu được kết quả chơi"
      message={saveError} actions={[{ label: 'Thử lưu lại', accessibilityLabel: 'Thử lưu kết quả', onPress: () => { void trainingResults.retry(studentId).catch(() => {}); } }]} />
      : <View accessibilityRole="alert" style={styles.noticeBox}><Text style={styles.notice}>{saveError}</Text><Pressable accessibilityRole="button" accessibilityLabel="Thử lưu kết quả" onPress={() => { if (studentId) void trainingResults.retry(studentId).catch(() => {}); }} style={styles.retry}><Text style={styles.playText}>Thử lưu lại</Text></Pressable></View>)}
    {recent.owner === studentId && recent.failed && <Text accessibilityRole="alert" style={styles.notice}>Chưa đọc được kết quả gần đây. Dữ liệu cũ vẫn được giữ nguyên.</Text>}
    {compactWeb && leaderboard}
    <Layout {...(IS_STUDENT_WEB ? { style: styles.webLayout, dataSet: { studentGameOverview: 'true' } } : {})}>
    <Layout {...(IS_STUDENT_WEB ? { style: styles.webMain } : {})}>
    {access.kind === 'student' && <Pressable testID="game-star-quest" accessibilityRole="button"
      accessibilityLabel={STAR_QUEST.title} accessibilityHint={STAR_QUEST.description}
      onPress={() => { void openGame(undefined, () => router.push('/games/arithmetic-quest')); }}
      {...(desktopWeb ? { dataSet: { featuredGame: 'true' } } : {})}
      style={({ pressed }) => [styles.card, desktopWeb && styles.featured, pressed && styles.pressed]}>
      {desktopWeb ? <>
        <View style={styles.featuredArt} {...{ dataSet: { featuredArt: 'true' } }}>
          <Image source={GAME_COVERS['star-quest']} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" accessible={false} />
          <View style={styles.featuredLabel}><Ionicons name="star" size={12} color="#A56B14" accessible={false} /><Text style={styles.featuredLabelText}>TRÒ CHƠI NỔI BẬT</Text></View>
          <View style={styles.featuredTags}>
            <View style={styles.featuredTag}><Ionicons name="flag-outline" size={13} color="#FFFFFF" accessible={false} /><Text style={styles.featuredTagText}>5 chặng</Text></View>
            <View style={styles.featuredTag}><Ionicons name="bulb-outline" size={13} color="#FFFFFF" accessible={false} /><Text style={styles.featuredTagText}>Tính nhẩm</Text></View>
          </View>
        </View>
        <View style={styles.featuredFooter} {...{ dataSet: { featuredFooter: 'true' } }}>
          <View style={styles.featuredCopy} {...{ dataSet: { featuredCopy: 'true' } }}>
            <Text accessibilityRole="header" style={styles.featuredTitle}>{STAR_QUEST.title}</Text>
            <Text style={styles.featuredDescription}>{STAR_QUEST.description}</Text>
          </View>
          <View style={styles.featuredCta} {...{ dataSet: { featuredCta: 'true' } }}><Ionicons name="play" size={15} color="#24104C" accessible={false} /><Text style={styles.featuredAction}>Chơi ngay</Text></View>
        </View>
      </> : <>
        <GameCover id="star-quest" title={STAR_QUEST.title} />
        <View style={styles.cardBody}><Text style={styles.copy}>{STAR_QUEST.description}</Text></View>
      </>}
    </Pressable>}
    </Layout>
    {!compactWeb && leaderboard}
    </Layout>
    {desktopWeb && <View style={styles.skillSection}>
      <Text accessibilityRole="header" style={styles.heading}>Chọn trò chơi theo kỹ năng</Text>
      <View style={styles.filters}>{gameFilters.map((item, index) => <Pressable key={item.label} accessibilityRole="button"
        aria-pressed={index === filter} onPress={() => setFilter(index)}
        style={[styles.filter, index === filter && styles.selectedFilter]}>
        <Text style={[styles.filterLabel, index === filter && styles.selectedFilterLabel]}>{item.label}</Text>
      </Pressable>)}</View>
    </View>}
    {!compactWeb && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Chọn trò luyện toán</Text>
      {access.kind === 'student' && <Text style={styles.copy}>Kết quả chơi thông thường lưu trên thiết bị. Các thử thách tính sao ghi kết quả vào hồ sơ.</Text>}
    </View>}
    {usesProfileGrade && grade === undefined && (webProfile.failed || webProfile.value
      ? <RecoveryNotice title="Chưa đọc được khối lớp" message="Em có thể kiểm tra khối lớp trong Của em."
          actions={[{ label: 'Thử lại', onPress: webProfile.retry }, { label: 'Về Của em', onPress: () => router.dismissTo('/(tabs)/profile') }]} />
      : <Text accessibilityLiveRegion="polite" style={styles.copy}>Đang tải trò chơi theo khối lớp…</Text>)}
    {usesProfileGrade && grade !== undefined && pageGames.length === 0 &&
      <Text accessibilityLiveRegion="polite" style={styles.copy}>Chưa có trò chơi lớp {grade} trong nhóm này.</Text>}
    <Layout {...(desktopWeb ? { style: styles.webLibrary, dataSet: { studentGameLibrary: access.kind === 'student' ? 'true' : undefined } } : {})}>
    <View style={styles.grid}
      {...(desktopWeb ? { dataSet: { studentGameGrid: 'true' } } : {})}>{pageGames.map(game => {
      const result = recent.owner === studentId ? recent.rows[game.id] : undefined;
      const playable = game.ready && access.kind !== 'blocked';
      return <View key={game.id} testID={`training-card-${game.id}`} style={[styles.card, !desktopWeb && width >= 720 && styles.wideCard]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${access.kind === 'trial' ? 'Chơi thử' : 'Chơi'} ${game.title}`}
          accessibilityState={{ disabled: !playable }} disabled={!playable} testID={`training-play-${game.id}`} onPress={() => {
            if (!playable) return;
            void openGame(game.id, () => {
              trainingTrace('play-press', { gameId: game.id, mode: access.kind });
              router.push({ pathname: '/games/[gameId]', params: access.kind === 'trial' ? { gameId: game.id, playMode: 'trial' } : { gameId: game.id } });
            });
          }} style={({ pressed }) => [styles.playTarget, !playable && styles.disabled, pressed && styles.pressed]}>
          <GameCover id={game.id} title={game.title} />
          <View style={[styles.cardBody, desktopWeb && styles.webGameBody]}>
            {!IS_STUDENT_WEB && <Text testID={`training-grades-${game.id}`} style={styles.math}>Khuyến nghị: lớp {game.grades[0]}–{game.grades[1]}</Text>}
            <Text style={styles.copy}>{game.description}</Text>
            {!IS_STUDENT_WEB && <Text style={styles.math}>{game.math}</Text>}
            {game.note && <Text style={styles.note}>{game.note}</Text>}
            {result && <Text testID={`training-recent-${game.id}`} style={styles.recent}>Gần đây: {({ won: 'Hoàn thành', lost: 'Đã thử sức', abandoned: 'Dừng giữa chừng', restarted: 'Chơi lại' } as const)[result.status]}{result.score !== undefined ? ` · ${result.score}${result.maxScore !== undefined ? '/' + result.maxScore : ''} điểm` : ''}</Text>}
            {!playable && <Text style={styles.note}>{!game.ready ? 'Chưa sẵn sàng' : 'Đăng nhập để chơi'}</Text>}
          </View>
        </Pressable>
        {!IS_STUDENT_WEB && playable && access.kind === 'student' && <View style={styles.challenge}>
          <AppButton title="Mở thử thách tính sao" accessibilityLabel={`Mở thử thách tính sao · ${game.title}`} variant="secondary"
            onPress={() => { void openGame(undefined, () => router.push({ pathname: '/games/arithmetic-quest', params: { mode: game.id } })); }} />
          <Text style={styles.note}>Giải 5 câu để có cơ hội nhận sao vào hồ sơ.</Text>
        </View>}
      </View>;
    })}</View>
    </Layout>
    </ScrollView>
    {compactWeb && !dialog && <StudentTabBar
      state={{ index: -1, routes: lobbyTabs }} gamesSelected
      navigateToTab={key => router.dismissTo(lobbyDestinations[key as keyof typeof lobbyDestinations])}
    />}
    {dialog && <Modal visible transparent animationType="none" onRequestClose={closeNotice} aria-labelledby="student-game-catalog-heading">
      <StudentPauseScreen catalogDialog reason={dialog.reason} onContinue={closeNotice} onLeave={closeNotice} />
    </Modal>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { flexGrow: 1, width: '100%', maxWidth: 1060, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 32 },
  mobileContent: { paddingBottom: 108, gap: 16 },
  webContent: { maxWidth: '100%', paddingHorizontal: STUDENT_WEB.pageGutter, paddingTop: 12, paddingBottom: 40 },
  webHeadingCopy: { flex: 1, minWidth: 0, gap: 3 },
  webHeader: { alignSelf: 'stretch', maxWidth: '100%', minHeight: 0, paddingHorizontal: 0, paddingVertical: 7, gap: 12 },
  webTitle: { flex: 0, paddingHorizontal: 0, textAlign: 'left', fontFamily: FONTS.black, fontSize: 29, lineHeight: 35 },
  featured: { overflow: 'hidden', minHeight: 0, flexGrow: 1, boxShadow: '0 6px 22px #2D175407' },
  featuredArt: { height: 218, overflow: 'hidden', backgroundColor: '#452180' },
  featuredCopy: { minWidth: 0, gap: 5 },
  featuredFooter: { padding: 18, gap: 16, backgroundColor: '#FFFFFF' },
  featuredLabel: { position: 'absolute', top: 18, left: 18, flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 7, paddingHorizontal: 10, backgroundColor: '#FFF5DDED', borderRadius: 9 },
  featuredLabelText: { color: '#714714', fontFamily: FONTS.extraBold, fontSize: 11, letterSpacing: .6 },
  featuredTags: { position: 'absolute', right: 18, bottom: 16, flexDirection: 'row', gap: 7 },
  featuredTag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 9, backgroundColor: '#231047BA', borderRadius: 8, borderWidth: 1, borderColor: '#FFFFFF50' },
  featuredTagText: { color: '#FFFFFF', fontFamily: FONTS.bold, fontSize: 11 },
  featuredTitle: { color: COLORS.textPrimary, fontFamily: FONTS.black, fontSize: 28, lineHeight: 35, letterSpacing: -.6 },
  featuredDescription: { color: COLORS.textSecondary, fontFamily: FONTS.regular, fontSize: 13, lineHeight: 20 },
  featuredCta: { minHeight: 46, paddingHorizontal: 19, borderRadius: 13, backgroundColor: '#FFE162', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, boxShadow: '0 3px 0 #E8C94C' },
  featuredAction: { color: '#24104C', fontFamily: FONTS.extraBold, fontSize: 14 },
  section: { paddingVertical: 16, gap: 4 },
  heading: { fontFamily: FONTS.extraBold, color: COLORS.textPrimary, fontSize: 20, lineHeight: 28 },
  copy: { fontFamily: FONTS.regular, color: COLORS.textSecondary, fontSize: 14, lineHeight: 22 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: { width: '100%', borderRadius: 24, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: '#E8E3F4' },
  wideCard: { flexBasis: '48%', flexGrow: 1, maxWidth: '50%' },
  webLayout: { gap: 24 },
  webLibrary: { gap: 18, minWidth: 0 },
  webMain: { minWidth: 0 },
  webAside: { minWidth: 0 },
  skillSection: { gap: 7, paddingTop: 15 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { minHeight: 44, justifyContent: 'center', borderRadius: 13, paddingHorizontal: 13, backgroundColor: STUDENT_WEB.soft },
  selectedFilter: { backgroundColor: STUDENT_WEB.primary },
  filterLabel: { color: STUDENT_WEB.primary, fontFamily: FONTS.bold, fontSize: 13 },
  selectedFilterLabel: { color: '#FFFFFF' },
  playTarget: { minHeight: 48 },
  cardBody: { padding: 16, gap: 8 }, challenge: { paddingHorizontal: 16, paddingBottom: 16, gap: 8 },
  webGameBody: { padding: 13, gap: 6 },
  math: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 19, color: COLORS.primaryDark }, note: { fontFamily: FONTS.semiBold, fontSize: 11, color: COLORS.textMuted },
  playText: { fontFamily: FONTS.extraBold, color: '#FFFFFF', fontSize: 15 }, disabled: { opacity: .45 },
  recent: { fontFamily: FONTS.semiBold, fontSize: 12, color: COLORS.textSecondary }, notice: { fontFamily: FONTS.semiBold, color: '#7C4315', fontSize: 13, lineHeight: 21, paddingVertical: 8 }, noticeBox: { backgroundColor: COLORS.warningLight, padding: 12, borderRadius: 14, marginBottom: 16 }, retry: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: 14, backgroundColor: COLORS.primary },
  header: {
    minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SIZES.medium,
    paddingVertical: SIZES.base, width: '100%', maxWidth: 620, alignSelf: 'center',
  },
  back: {
    width: SIZES.minTouchTarget, height: SIZES.minTouchTarget, borderRadius: SIZES.minTouchTarget / 2,
    justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.primaryLight,
  },
  title: {
    flex: 1, minWidth: 0, paddingHorizontal: SIZES.small, fontFamily: FONTS.extraBold,
    fontSize: 20, lineHeight: 28, textAlign: 'center', color: COLORS.textPrimary,
  },
  placeholder: { width: SIZES.minTouchTarget },
  pressed: { opacity: .7 },
});
