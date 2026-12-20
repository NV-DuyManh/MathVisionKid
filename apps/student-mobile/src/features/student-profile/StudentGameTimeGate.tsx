import { useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type PropsWithChildren } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import apiClient from '../../services/api/apiClient';
import { tokenStorage } from '../../services/auth/tokenStorage';
import { createUsageConnectionId } from './studentUsage';
import { StudentPauseScreen } from './StudentPauseScreen';
import { StudentGameAccess, VerifyStudentGameAccess } from './StudentDailyLimit';
import { GamePlayback, GamePlaybackContext } from './gamePlayback';
import { COLORS, FONTS } from '../../constants/theme';
import { AppButton } from '../../components/ui/AppButton';
import { GameInterruption } from './GameInterruption';

const RENEW_MS = 4_000;
type GameLease = { leaseMillis: number; remainingMillis: number | null; gameLimitReached: boolean };
type Playback = 'checking' | 'ready' | 'connection' | 'game-limit';

type GateProps = PropsWithChildren<{ onLeave: () => void }>;

export function StudentGameTimeGate({ children, onLeave }: GateProps) {
  const mayPlay = useContext(StudentGameAccess);
  const verify = useContext(VerifyStudentGameAccess);
  const [playback] = useState(() => new GamePlayback());
  return <GamePlaybackContext.Provider value={playback}>
    <PlaybackLease playback={playback} allowed={mayPlay} verify={verify} onLeave={onLeave}>{children}</PlaybackLease>
  </GamePlaybackContext.Provider>;
}

function PlaybackLease({ children, onLeave, playback, allowed, verify }: GateProps & { playback: GamePlayback; allowed: boolean; verify: () => Promise<boolean> }) {
  const [state, setState] = useState<Playback>('checking');
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState(false);
  const [saving, setSaving] = useState(false);
  const paused = useSyncExternalStore(playback.subscribe, playback.getPaused, playback.getPaused);
  const presentationPaused = useSyncExternalStore(playback.subscribe, playback.getPresentationPaused, playback.getPresentationPaused);
  const saveError = useSyncExternalStore(playback.subscribe, playback.getSaveError, playback.getSaveError);
  const [verifying, setVerifying] = useState(false);
  const playing = useSyncExternalStore(playback.subscribe, playback.getPlaying, playback.getPlaying);
  const [budget, setBudget] = useState<{ remaining: number | null; at: number; running: boolean }>({ remaining: null, at: 0, running: false });
  const [now, setNow] = useState(0);
  const stopLease = useRef<() => void>(() => {});
  const leaseState = allowed && !paused && !playing ? 'ready' : state;
  const blocked = !allowed || paused || presentationPaused || leaseState !== 'ready';
  const interrupted = (paused && !presentationPaused) || leaseState === 'connection' || leaseState === 'game-limit' || !allowed;
  const surface = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => { playback.setSuspended(blocked); }, [playback, blocked]);
  useLayoutEffect(() => {
    if (Platform.OS === 'web' && surface.current) (surface.current as unknown as HTMLElement).inert = interrupted;
  }, [interrupted]);
  useEffect(() => {
    if (!budget.running || budget.remaining === null) return;
    const tick = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(tick);
  }, [budget.running, budget.remaining]);
  useEffect(() => {
    const pause = () => { playback.pause(); stopLease.current(); };
    if (Platform.OS === 'web') {
      const visibility = () => { if (document.visibilityState !== 'visible') pause(); };
      document.addEventListener('visibilitychange', visibility);
      window.addEventListener('blur', pause);
      window.addEventListener('pagehide', pause);
      window.addEventListener('offline', pause);
      return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('blur', pause); window.removeEventListener('pagehide', pause); window.removeEventListener('offline', pause); };
    }
    const app = AppState.addEventListener('change', value => { if (value !== 'active') pause(); });
    return () => app.remove();
  }, [playback]);

  useEffect(() => {
    if (!allowed || paused || !playing) {
      return;
    }
    let mounted = true;
    let activeId: string | undefined;
    let renewal: ReturnType<typeof setInterval> | undefined;
    let expiration: ReturnType<typeof setTimeout> | undefined;
    let pending: Promise<void> | undefined;
    let validUntil = 0;
    const session = tokenStorage.getSessionId();
    const visible = () => Platform.OS === 'web'
      ? document.visibilityState === 'visible' && navigator.onLine
      : AppState.currentState === 'active' || AppState.currentState == null;

    async function heartbeat(id: string, active: boolean) {
      const identity = await session;
      if (!identity || identity !== await tokenStorage.getSessionId()) throw new Error('Phiên đăng nhập đã thay đổi.');
      if (active && (!mounted || id !== activeId)) return undefined;
      const options = { timeout: 3_500, _identity: identity };
      return (await apiClient.post<GameLease>('/student/app-usage/game-heartbeat', { connectionId: id, active, ...(!active ? { terminal: true } : {}) }, options)).data;
    }

    function stop() {
      clearInterval(renewal);
      clearTimeout(expiration);
      validUntil = 0;
      const id = activeId;
      activeId = undefined;
      playback.setGranted(false);
      if (mounted) setBudget(previous => ({ ...previous, remaining: previous.remaining === null ? null : Math.max(0, previous.remaining - (previous.running ? performance.now() - previous.at : 0)), running: false }));
      if (id && Platform.OS === 'web') {
        // A terminal stop cannot be undone by a renewal already in flight.
        // Keepalive lets the stop leave the browser when the page is closing.
        void session.then(async identity => {
          if (!identity || identity !== await tokenStorage.getSessionId()) return;
          await fetch('/api/v1/student/app-usage/game-heartbeat', { method: 'POST', credentials: 'include', keepalive: true,
            headers: { 'Content-Type': 'application/json', 'X-MathVision-Web': 'portal', 'X-MathVision-Session': identity },
            body: JSON.stringify({ connectionId: id, active: false, terminal: true }) });
        }).catch(() => {});
      } else if (id) void heartbeat(id, false).catch(() => {});
    }

    function renew() {
      const id = activeId;
      if (!id || pending) return;
      const requestedAt = performance.now();
      pending = heartbeat(id, true).then(result => {
        if (!mounted || id !== activeId || !visible()) return;
        clearTimeout(expiration);
        const lease = result?.leaseMillis;
        if (result?.gameLimitReached) {
          stop();
          playback.failGrant();
          setState('game-limit');
          return;
        }
        if (typeof lease !== 'number' || !Number.isFinite(lease) || requestedAt + lease <= performance.now()) {
          stop();
          playback.failGrant();
          setState('connection');
          return;
        }
        const cutoff = requestedAt + lease;
        validUntil = cutoff;
        const remaining = result?.remainingMillis;
        if (remaining !== null && (typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0)) {
          stop(); playback.failGrant(); setState('connection'); return;
        }
        setBudget({ remaining: remaining === null ? null : Math.max(0, remaining - (performance.now() - requestedAt)), at: performance.now(), running: true });
        setNow(performance.now());
        expiration = setTimeout(() => {
          // A throttled or disconnected client cannot extend a server lease.
          stop();
          playback.failGrant();
          setState(result?.remainingMillis === lease ? 'game-limit' : 'connection');
        }, Math.max(0, cutoff - performance.now()));
        setState('ready');
        setOpened(true);
        playback.setGranted(true);
      }).catch(async (error: unknown) => {
        if (!mounted || id !== activeId) return;
        const status = (error as { response?: { status?: number } } | null)?.response?.status;
        // Only HTTP 5xx may keep play within the existing grant. A timeout,
        // transport failure or denied request closes the game.
        if (typeof status === 'number' && status >= 500 && status < 600 && performance.now() < validUntil) {
          const grantedSession = await session;
          const currentSession = await tokenStorage.getSessionId().catch(() => null);
          if (!mounted || id !== activeId) return;
          if (grantedSession && currentSession === grantedSession && visible() && performance.now() < validUntil) return;
        }
        stop();
        playback.failGrant();
        setState('connection');
      }).finally(() => {
        pending = undefined;
        if (mounted && activeId && activeId !== id) renew();
      });
    }

    function syncVisibility() {
      if (!visible()) {
        stop();
        playback.pause();
      } else if (!activeId) {
        setState('checking');
        activeId = createUsageConnectionId();
        renew();
        renewal = setInterval(renew, RENEW_MS);
      }
    }

    function onPageHide() {
      stop();
      playback.pause();
    }

    stopLease.current = stop;
    playback.setSuspended(true);
    syncVisibility();
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', syncVisibility);
      window.addEventListener('online', syncVisibility);
      window.addEventListener('offline', syncVisibility);
      window.addEventListener('pageshow', syncVisibility);
      window.addEventListener('pagehide', onPageHide);
    }
    const app = Platform.OS !== 'web' ? AppState.addEventListener('change', syncVisibility) : undefined;
    return () => {
      stop();
      mounted = false;
      if (stopLease.current === stop) stopLease.current = () => {};
      app?.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', syncVisibility);
        window.removeEventListener('online', syncVisibility);
        window.removeEventListener('offline', syncVisibility);
        window.removeEventListener('pageshow', syncVisibility);
        window.removeEventListener('pagehide', onPageHide);
      }
    };
  }, [attempt, allowed, paused, playing, playback]);

  const leave = () => {
    // Freeze the current turn without opening the pause menu on the way out.
    const directSave = Platform.OS === 'web' && !interrupted;
    setSaving(directSave);
    playback.pause(directSave);
    stopLease.current();
    playback.leave(onLeave);
  };
  const resume = () => {
    if (verifying || presentationPaused || (Platform.OS === 'web' && (document.hidden || !navigator.onLine))) return;
    setVerifying(true);
    void (allowed ? Promise.resolve(true) : verify()).then(verified => {
      if (!verified) return;
      setSaving(false); playback.resume(); setState('checking'); setAttempt(value => value + 1);
    }).finally(() => setVerifying(false));
  };
  const remaining = budget.remaining === null ? null : Math.max(0, budget.remaining - (budget.running ? Math.max(0, now - budget.at) : 0));
  const seconds = remaining === null ? null : Math.ceil(remaining / 1000);
  const clock = seconds === null ? 'Không giới hạn' : `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  return <View style={s.root} testID={blocked ? 'game-playback-blocked' : 'game-playback-ready'}>
    <View ref={surface} style={s.root} pointerEvents={interrupted ? 'none' : 'auto'} aria-hidden={interrupted || undefined}
      accessibilityElementsHidden={interrupted} importantForAccessibility={interrupted ? 'no-hide-descendants' : 'auto'}>
    {opened && <View style={s.toolbar} testID="game-time-toolbar">
      <Text accessibilityRole="timer" accessibilityLabel={seconds === null ? 'Thời gian chơi không giới hạn' : `Thời gian chơi còn lại ${clock}`} style={[s.clock, seconds !== null && seconds <= 60 && s.warning]} testID="game-time-remaining">{seconds === null ? clock : `Còn ${clock}`}</Text>
      <View style={s.actions}><Pressable accessibilityRole="button" accessibilityLabel="Tạm dừng trò chơi" onPress={() => { playback.pause(); stopLease.current(); }} style={s.action}><Text style={s.actionText}>Tạm dừng</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Lưu và thoát trò chơi" onPress={leave} style={s.action}><Text style={s.actionText}>Lưu và thoát</Text></Pressable></View>
    </View>}
    {opened && <View style={s.root} pointerEvents={blocked && !presentationPaused ? 'none' : 'auto'} aria-hidden={blocked && !presentationPaused || undefined} accessibilityElementsHidden={blocked && !presentationPaused} importantForAccessibility={blocked && !presentationPaused ? 'no-hide-descendants' : 'auto'}>{children}</View>}
    {/* A new lease still blocks input and timers. Keep an already mounted web board visible. */}
    {(!opened || Platform.OS !== 'web') && leaseState === 'checking' && !paused && allowed && <View style={s.loading}><ActivityIndicator accessibilityLabel="Đang kiểm tra thời gian chơi" /></View>}
    </View>
    {interrupted && (!saving || saveError) && <GameInterruption>
      {paused && allowed && leaseState !== 'game-limit' && leaseState !== 'connection' ? <View style={s.scrim}><View style={s.card} accessibilityViewIsModal={Platform.OS !== 'web'}>
        <Text accessibilityRole="header" style={s.title}>Trò chơi đã tạm dừng</Text><Text style={s.copy}>{presentationPaused ? 'Xoay ngang điện thoại để xem đủ bàn đua rồi chọn tiếp tục chơi.' : 'Ván chơi và thời gian còn lại được giữ nguyên. Em sẵn sàng thì chơi tiếp nhé.'}</Text>
        {saveError && <Text accessibilityRole="alert" style={s.warning}>{saveError}</Text>}
        <AppButton title="Tiếp tục chơi" disabled={verifying || presentationPaused} onPress={resume} /><AppButton title="Lưu và thoát" variant="secondary" onPress={leave} />
      </View></View> : <StudentPauseScreen reason={leaseState === 'game-limit' ? leaseState : 'connection'} checking={verifying} saveError={saveError} onLeave={leave} onContinue={resume} />}
    </GameInterruption>}
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 0 }, toolbar: { minHeight: 34, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: '#FBF9FF', borderBottomWidth: 1, borderBottomColor: '#E4DDF3' },
  clock: { fontFamily: FONTS.extraBold, fontSize: 13, color: COLORS.primaryDark }, warning: { color: '#A04F09' }, actions: { flexDirection: 'row', gap: 4 }, action: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 8 }, actionText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  loading: { ...StyleSheet.absoluteFill, backgroundColor: '#F7F4FFE8', justifyContent: 'center', alignItems: 'center' }, scrim: { flex: 1, padding: 20, backgroundColor: '#20143E99', justifyContent: 'center', alignItems: 'center' }, card: { width: '100%', maxWidth: 420, padding: 24, borderRadius: 24, backgroundColor: '#FFFFFF', gap: 16 }, title: { fontFamily: FONTS.extraBold, fontSize: 23, color: COLORS.textPrimary }, copy: { fontFamily: FONTS.regular, fontSize: 15, lineHeight: 23, color: COLORS.textSecondary },
});
