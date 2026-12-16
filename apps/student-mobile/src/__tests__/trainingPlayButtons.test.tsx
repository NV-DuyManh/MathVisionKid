import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import GamesScreen from '../app/games';
import { AuthContext } from '../context/AuthContext';
import { TRAINING_CATALOG } from '../features/training-games/catalog';
import { readGameTimeStatus } from '../features/student-profile/studentUsage';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(), Redirect: 'Redirect',
  useLocalSearchParams: () => ({}),
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
// Navigation and touch targets use native hosts; artwork is covered in browser tests.
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../context/AuthContext', () => ({ AuthContext: require('react').createContext(undefined) }));
jest.mock('../features/student-profile/studentUsage', () => ({ readGameTimeStatus: jest.fn() }));

const UUID = '11111111-1111-4111-8111-111111111111';
const auth = { user: { userId: UUID, role: 'STUDENT' }, isAuthenticated: true, isLoading: false, login: jest.fn(), logout: jest.fn() };
const push = jest.fn(), dismissTo = jest.fn();
let tree: TestRenderer.ReactTestRenderer;
const update = async (value: React.ComponentProps<typeof AuthContext.Provider>['value']) => {
  await act(async () => {
    const element = <AuthContext.Provider value={value}><GamesScreen /></AuthContext.Provider>;
    if (tree) tree.update(element); else tree = TestRenderer.create(element);
  });
};
const button = (id: string) => tree.root.findAll(node => node.props.testID === `training-play-${id}` && typeof node.props.onPress === 'function')[0];
const text = () => JSON.stringify(tree.toJSON());
beforeEach(() => { jest.clearAllMocks(); jest.mocked(readGameTimeStatus).mockResolvedValue(false);
  jest.mocked(useRouter).mockReturnValue({ push, dismissTo } as ReturnType<typeof useRouter>); });
afterEach(() => { if (tree) act(() => tree.unmount()); tree = undefined as unknown as TestRenderer.ReactTestRenderer; });

test.each(TRAINING_CATALOG)('authenticated UUID: touching $id navigates to its allowlisted route', async game => {
  await update(auth);
  const play = button(game.id);
  expect(play.props.disabled).toBe(false);
  expect(play.props.accessibilityState.disabled).toBe(false);
  await act(async () => play.props.onPress());
  expect(push).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith({ pathname: '/games/[gameId]', params: { gameId: game.id } });
});

test('auth loading does not expose controls; finishing restore enables the real student buttons', async () => {
  await update({ ...auth, isLoading: true }); expect(tree.toJSON()).toBeNull(); expect(push).not.toHaveBeenCalled();
  await update(auth); expect(button('planet-rescue').props.disabled).toBe(false);
  await act(async () => button('planet-rescue').props.onPress()); expect(push).toHaveBeenCalledTimes(1);
});

test('invalid profile gives an explicit reason and a truthful blocked button label', async () => {
  await update({ ...auth, user: { role: 'STUDENT', userId: 'missing-uuid' } });
  expect(text()).toContain('Vui lòng đăng nhập bằng tài khoản học sinh để lưu kết quả.');
  expect(text()).not.toContain('Chơi ngay');
  for (const game of TRAINING_CATALOG) expect(button(game.id).props.disabled).toBe(true);
  expect(push).not.toHaveBeenCalled();
});

test.each(TRAINING_CATALOG)('development mock opens $id in trial, separate from student achievements', async game => {
  await update({ ...auth, user: { role: 'STUDENT', userId: 'mock_student_fixture' } });
  expect(text()).toContain('Chơi thử không lưu thành tích');
  const play = button(game.id); expect(play.props.disabled).toBe(false);
  act(() => play.props.onPress());
  expect(push).toHaveBeenCalledWith({ pathname: '/games/[gameId]', params: { gameId: game.id, playMode: 'trial' } });
});

test('repeated taps only open one game until the catalog is focused again', async () => {
  await update(auth);
  await act(async () => { button('race-to-finish').props.onPress(); button('race-to-finish').props.onPress(); button('terrain-racing').props.onPress(); });
  expect(push).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith({ pathname: '/games/[gameId]', params: { gameId: 'race-to-finish' } });
});

test('native catalog keeps the same route and opens a dismissible modal when the server reports exhaustion', async () => {
  jest.mocked(readGameTimeStatus).mockResolvedValue(true);
  await update(auth);
  await act(async () => button('race-to-finish').props.onPress());
  expect(push).not.toHaveBeenCalled();
  expect(text()).toContain('Đã hết giờ chơi hôm nay');
  const modal = tree.root.findAll(node => typeof node.props.onRequestClose === 'function' && node.props.transparent)[0];
  expect(modal).toBeTruthy();
  act(() => modal.props.onRequestClose());
  expect(text()).not.toContain('Đã hết giờ chơi hôm nay');
});

test('native touch structure: ordinary Pressable targets outside decorative artwork, no responder capture', async () => {
  await update(auth);
  const scroll = tree.root.findByType(ScrollView);
  expect(scroll.props.onStartShouldSetResponderCapture).toBeUndefined();
  expect(scroll.props.onMoveShouldSetResponderCapture).toBeUndefined();
  for (const game of TRAINING_CATALOG) {
    const play = button(game.id);
    const style = StyleSheet.flatten(play.props.style({ pressed: false }));
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    expect(style.position).not.toBe('absolute');
    for (let parent = play.parent; parent; parent = parent.parent) {
      expect(parent.props.pointerEvents).not.toBe('none');
      expect(parent.props.pointerEvents).not.toBe('box-only');
      expect(parent.props.onStartShouldSetResponderCapture).toBeUndefined();
    }
  }
});

test('catalog Back dismisses to the existing profile tab', async () => {
  await update(auth);
  const back = tree.root.findAll(node => node.props.accessibilityLabel === 'Quay lại tab Của em' && typeof node.props.onPress === 'function')[0];
  act(() => back.props.onPress());
  expect(dismissTo).toHaveBeenCalledWith('/(tabs)/profile'); expect(push).not.toHaveBeenCalled();
});

test('production mock account has explicit blocked feedback and cannot navigate into trial', async () => {
  const development = __DEV__;
  try {
    Object.defineProperty(global, '__DEV__', { value: false, writable: true, configurable: true });
    await update({ ...auth, user: { userId: 'mock_student_fixture', role: 'STUDENT' } });
    expect(text()).not.toContain('Chơi thử'); expect(text()).toContain('Đăng nhập để chơi');
    for (const game of TRAINING_CATALOG) expect(button(game.id).props.disabled).toBe(true);
    expect(push).not.toHaveBeenCalled();
  } finally { Object.defineProperty(global, '__DEV__', { value: development, writable: true, configurable: true }); }
});
