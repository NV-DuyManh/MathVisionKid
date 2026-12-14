import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { useRouter } from 'expo-router';
import SplashScreen from '../app/index';
import LessonsScreen from '../app/(tabs)/lessons';
import AchievementsScreen from '../app/(tabs)/achievements';
import ProfileScreen from '../app/(tabs)/profile';
import GamesScreen from '../app/games';
import { AuthContext } from '../context/AuthContext';
import { recognitionDraftStore } from '../features/recognition/state/recognitionDraftStore';
import { recognitionAnalyticsStore } from '../features/recognition/analytics/recognitionAnalyticsStore';
import { getProblemsByGrade } from '../data/primaryMathCurriculum';
import { profileApi, type StudentProfile } from '../features/student-profile/profileApi';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: jest.fn(),
  useLocalSearchParams: () => ({}),
  Redirect: ({ href }: { href: string }) => require('react').createElement('Redirect', { href }),
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 0, bottom: 20 }),
}));
jest.mock('../features/onboarding/onboardingStorage', () => ({
  hasCompletedOnboarding: jest.fn(async () => false),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../context/AuthContext', () => ({ AuthContext: require('react').createContext(undefined) }));
jest.mock('../features/recognition/analytics/recognitionAnalyticsStore', () => ({
  recognitionAnalyticsStore: { init: jest.fn(async () => {}), getSessions: jest.fn(() => []) },
}));
jest.mock('../features/student-profile/profileApi', () => ({
  profileApi: { get: jest.fn(), leaderboard: jest.fn(async () => ({ entries: [], ownPosition: null })) },
}));

const text = (renderer: TestRenderer.ReactTestRenderer) => renderer.root.findAllByType('Text' as any)
  .map(node => String(node.props.children)).join(' ');
const press = (renderer: TestRenderer.ReactTestRenderer, label: string) => renderer.root
  .findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0].props.onPress();

describe('Student navigation and real saved activity', () => {
  beforeEach(() => {
    (useRouter as jest.Mock).mockReturnValue({ push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() });
    (recognitionAnalyticsStore.getSessions as jest.Mock).mockReturnValue([]);
    recognitionDraftStore.clearDraft();
  });

  it('waits for restored auth, then opens the right destination or renders PortalScreen without test-only divergence', async () => {
    const auth = { user: null, isAuthenticated: false, isLoading: true, login: jest.fn(), logout: jest.fn() };
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => { renderer = TestRenderer.create(<AuthContext.Provider value={auth}><SplashScreen /></AuthContext.Provider>); });
    const router = (useRouter as jest.Mock).mock.results.at(-1)!.value;
    expect(router.replace).not.toHaveBeenCalled();
    expect(renderer!.root.findAll(node => node.props.accessibilityLabel === 'Đăng nhập tài khoản')).toHaveLength(0);

    act(() => renderer!.update(<AuthContext.Provider value={{ ...auth, isLoading: false, isAuthenticated: true }}><SplashScreen /></AuthContext.Provider>));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)');

    await act(async () => renderer!.update(<AuthContext.Provider value={{ ...auth, isLoading: false, isAuthenticated: false }}><SplashScreen /></AuthContext.Provider>));
    expect(text(renderer!)).toContain('Mở vở ô ly');
    expect(renderer!.root.findAll(node => node.props.accessibilityLabel === 'Đăng nhập tài khoản').length).toBeGreaterThan(0);
    act(() => renderer!.unmount());
  });

  it('selects a different grade, expands its real guidance and starts a clean learning capture', () => {
    recognitionDraftStore.setDraft({ uri: 'file:///old.png', rawUri: 'file:///old.png', width: 100, height: 100, filename: 'old.png', mimeType: 'image/png', mode: 'ARITHMETIC' });
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => { renderer = TestRenderer.create(<LessonsScreen />); });
    act(() => press(renderer!, 'Chọn Lớp 5'));
    const problem = getProblemsByGrade(5)[0];
    expect(text(renderer!)).not.toContain(problem.title);
    act(() => press(renderer!, `Chủ đề ${problem.section}`));
    expect(text(renderer!)).toContain(problem.title);
    expect(text(renderer!)).not.toContain(getProblemsByGrade(1)[0].title);
    act(() => press(renderer!, `Mở bài: ${problem.title}`));
    act(() => press(renderer!, `Xem gợi ý: ${problem.title}`));
    expect(text(renderer!)).toContain(problem.guidance);
    expect(text(renderer!)).not.toContain('Bài giải tham khảo');
    expect(text(renderer!)).not.toContain(problem.sampleSolution.finalAnswer);
    act(() => press(renderer!, `Học từng bước: ${problem.title}`));
    expect((useRouter as jest.Mock).mock.results.at(-1)!.value.push)
      .toHaveBeenCalledWith({ pathname: '/learning/math-guide', params: { problemText: problem.problemText } });
    act(() => press(renderer!, `Chụp lời giải: ${problem.title}`));
    expect(recognitionDraftStore.getDraft()).toBeNull();
    expect((useRouter as jest.Mock).mock.results.at(-1)!.value.push)
      .toHaveBeenCalledWith({ pathname: '/camera', params: { mode: 'MATH_TUTOR', problemText: problem.problemText } });
    act(() => renderer!.unmount());
  });

  it('uses the registered grade without offering a grade switch in the student library', () => {
    jest.mocked(profileApi.get).mockReturnValue(new Promise(() => {}));
    const auth = { user: { id: 'student', gradeLevel: 5 }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => { renderer = TestRenderer.create(<AuthContext.Provider value={auth}><LessonsScreen /></AuthContext.Provider>); });
    expect(text(renderer!)).not.toContain(getProblemsByGrade(5)[0].title);
    expect(text(renderer!)).toContain(getProblemsByGrade(5)[0].section);
    expect(text(renderer!)).not.toContain(getProblemsByGrade(1)[0].title);
    expect(renderer!.root.findAll(node => String(node.props.accessibilityLabel).startsWith('Chọn Lớp'))).toHaveLength(0);
    act(() => renderer!.unmount());
  });

  it('filters the registered program by section and accent-insensitive search, with an empty recovery', () => {
    jest.mocked(profileApi.get).mockReturnValue(new Promise(() => {}));
    const auth = { user: { id: 'student', gradeLevel: 5 }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => { renderer = TestRenderer.create(<AuthContext.Provider value={auth}><LessonsScreen /></AuthContext.Provider>); });
    act(() => press(renderer!, 'Hình học và đo lường'));
    expect(text(renderer!)).toContain('Diện tích hình thang');
    expect(text(renderer!)).not.toContain('Cộng số thập phân');
    const input = renderer!.root.findAll(node => node.props.accessibilityLabel === 'Tìm bài học' && node.props.onChangeText)[0];
    act(() => input.props.onChangeText('the tich hop'));
    expect(text(renderer!)).toContain('Thể tích hộp');
    expect(text(renderer!)).not.toContain('Diện tích hình thang');
    act(() => input.props.onChangeText('khong-co-bai'));
    expect(text(renderer!)).toContain('Chưa tìm thấy bài phù hợp.');
    act(() => press(renderer!, 'Xem tất cả bài học'));
    expect(text(renderer!)).not.toContain('Cộng số thập phân');
    act(() => press(renderer!, 'Chủ đề Số và phép tính'));
    expect(text(renderer!)).toContain('Cộng số thập phân');
    act(() => press(renderer!, 'Chủ đề Số và phép tính'));
    expect(text(renderer!)).not.toContain('Cộng số thập phân');
    act(() => renderer!.unmount());
  });

  it('offers profile recovery when a signed-in student has no registered grade', () => {
    jest.mocked(profileApi.get).mockReturnValue(new Promise(() => {}));
    const refreshUser = jest.fn().mockResolvedValue(undefined);
    const auth = { user: { id: 'student' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn(), refreshUser };
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => { renderer = TestRenderer.create(<AuthContext.Provider value={auth}><LessonsScreen /></AuthContext.Provider>); });
    expect(text(renderer!)).toContain('Chưa tải được lớp của em');
    expect(renderer!.root.findAll(node => String(node.props.accessibilityLabel).startsWith('Chọn Lớp'))).toHaveLength(0);
    act(() => press(renderer!, 'Tải lại hồ sơ'));
    expect(refreshUser).toHaveBeenCalledTimes(1);
    act(() => renderer!.unmount());
  });

  it('shows only verified backend activity, excluding local recognition records', async () => {
    (recognitionAnalyticsStore.getSessions as jest.Mock).mockReturnValue([
      { sessionId: 'saved-1', timestamp: Date.now() - 1000, confirmedLines: 3 },
      { sessionId: 'sample', timestamp: Date.now() - 1000, confirmedLines: 20, isSampleData: true },
      { sessionId: 'session_benchmark_1', timestamp: Date.now() - 1000, confirmedLines: 20 },
      { sessionId: 'future', timestamp: Date.now() + 86400000, confirmedLines: 20 },
    ]);
    const profile: StudentProfile = {
      displayName: 'Bạn nhỏ', gradeLevel: 3, joinedAt: null, classrooms: [], avatar: 'star',
      leaderboardVisible: false, publicAlias: '', selectedTitle: null, stars: 1,
      rank: { name: 'Sắt III', masterStars: 0, progress: 1, goal: 3 }, highestRank: 'Sắt III', position: null,
      stats: { lessons: 1, quizzes: 0, games: 0, days: 1, week: 1, month: 1, today: 1, streak: 1 },
      titles: [], history: [{ source: 'LESSON', completedAt: '2026-11-13T06:00:00Z', stars: 1 }],
    };
    jest.mocked(profileApi.get).mockResolvedValue(profile);
    const auth = { user: { id: 'student' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<AuthContext.Provider value={auth}><AchievementsScreen /></AuthContext.Provider>);
    });
    expect(text(renderer!)).toContain('Học liên tiếp');
    expect(text(renderer!)).toContain('Hoàn thành bài học');
    expect(recognitionAnalyticsStore.getSessions).not.toHaveBeenCalled();
    act(() => renderer!.unmount());
  });

  it('opens the five-game catalog from the profile and returns to that tab', async () => {
    const auth = { user: null, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<AuthContext.Provider value={auth}><ProfileScreen /></AuthContext.Provider>);
    });
    const router = (useRouter as jest.Mock).mock.results.at(-1)!.value;
    const gameEntries = renderer!.root.findAll(node =>
      node.props.accessibilityLabel === 'Trò chơi rèn luyện cho em' && typeof node.props.onPress === 'function');
    expect(gameEntries).toHaveLength(1);
    expect(gameEntries[0].props.accessibilityRole).toBe('button');
    act(() => press(renderer!, 'Trò chơi rèn luyện cho em'));
    expect(router.push).toHaveBeenCalledWith('/games');
    act(() => renderer!.update(<AuthContext.Provider value={auth}><GamesScreen /></AuthContext.Provider>));
    const screen = renderer!.toJSON() as TestRenderer.ReactTestRendererJSON;
    expect(screen.children).toHaveLength(1);
    const cards = renderer!.root.findAll(node => typeof node.props.testID === 'string' && node.props.testID.startsWith('training-card-'));
    expect(new Set(cards.map(node => node.props.testID)).size).toBe(5);
    act(() => press(renderer!, 'Quay lại tab Của em'));
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/profile');
    act(() => renderer!.unmount());
  });

  it('guards direct games entry while restoring auth, when signed out and when the session expires', () => {
    const auth = { user: null, isAuthenticated: false, isLoading: true, login: jest.fn(), logout: jest.fn() };
    let renderer: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(<AuthContext.Provider value={auth}><GamesScreen /></AuthContext.Provider>);
    });
    expect(renderer!.toJSON()).toBeNull();
    act(() => renderer!.update(<AuthContext.Provider value={{ ...auth, isLoading: false }}><GamesScreen /></AuthContext.Provider>));
    expect(renderer!.root.findByType('Redirect' as any).props.href).toBe('/login');
    act(() => renderer!.update(<AuthContext.Provider value={{ ...auth, isLoading: false, isAuthenticated: true }}><GamesScreen /></AuthContext.Provider>));
    expect(renderer!.root.findAllByType('Redirect' as any)).toHaveLength(0);
    act(() => renderer!.update(<AuthContext.Provider value={{ ...auth, isLoading: false }}><GamesScreen /></AuthContext.Provider>));
    expect(renderer!.root.findByType('Redirect' as any).props.href).toBe('/login');
    act(() => renderer!.update(<GamesScreen />));
    expect(renderer!.root.findByType('Redirect' as any).props.href).toBe('/login');
    act(() => renderer!.unmount());
  });
});
