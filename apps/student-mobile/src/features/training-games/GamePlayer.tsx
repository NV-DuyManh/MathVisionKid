import React, { Component, Suspense, lazy, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, usePreventRemove } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { TrainingServicesContext, type TrainingGameId } from '@mathvisionkid/training-games';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import { COLORS, FONTS, IS_STUDENT_WEB } from '../../constants/theme';
import { createTrainingRuntime } from './runtime';
import { trainingResults } from './resultStore';
import { trainingTrace } from './diagnostics';
import { loadTrainingGame } from './gameEntries';
import { trainingStatusBarHidden } from './presentation';
import { useTrainingNativeDiagnostics } from './nativeDiagnostics';
import { GameDisplay } from './GameDisplay';
import { StudentGameTimeGate } from '../student-profile/StudentGameTimeGate';
import { GamePlaybackContext } from '../student-profile/gamePlayback';
import type { PrimaryGrade } from '../../data/primaryMathLessons';

const GAMES = {
  'planet-rescue': lazy(() => loadTrainingGame('planet-rescue')),
  'race-to-finish': lazy(() => loadTrainingGame('race-to-finish')),
  'terrain-racing': lazy(() => loadTrainingGame('terrain-racing')),
  'energy-defense': lazy(() => loadTrainingGame('energy-defense')),
  'block-island': lazy(() => loadTrainingGame('block-island')),
};
export function GameFallback({ message, onBack, onRetry }: { message: string; onBack: () => void; onRetry?: () => void }) {
  if (IS_STUDENT_WEB) return <View style={styles.fallback}>
    <RecoveryNotice dialog title="Chưa mở được trò chơi" message={message}
      actions={[...(onRetry ? [{ label: 'Thử lại', onPress: onRetry }] : []),
        { label: 'Về danh sách trò chơi', accessibilityLabel: 'Trở về danh sách game', onPress: onBack }]} />
  </View>;
  return <View style={styles.fallback}><Text style={styles.message}>{message}</Text><Pressable accessibilityRole="button" accessibilityLabel="Trở về danh sách game" onPress={onBack} style={styles.button}><Text style={styles.buttonText}>Trở về danh sách game</Text></Pressable></View>;
}
class GameBoundary extends Component<{ children: React.ReactNode; onBack: () => void; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? <GameFallback message="Trò chơi chưa mở được. Em quay lại để thử trò khác nhé." onBack={this.props.onBack} /> : this.props.children; }
}
function GameEntry({ Game, gameId, trial, onExit }: { Game: React.ComponentType<{ onExit: () => void }>; gameId: TrainingGameId; trial: boolean; onExit: () => void }) {
  useEffect(() => {
    trainingTrace('game-mounted', { gameId, mode: trial ? 'trial' : 'student' });
    return () => trainingTrace('game-unmounted', { gameId, mode: trial ? 'trial' : 'student' });
  }, [gameId, trial]);
  return <Game onExit={onExit} />;
}
type GamePlayerProps = { studentId: string; gameId: TrainingGameId; trial?: boolean; grade?: PrimaryGrade; onExit: () => void };
type ExitAction = Parameters<NonNullable<Parameters<typeof usePreventRemove>[1]>>[0]['data']['action'];

export function GamePlayer({ studentId, gameId, trial = false, grade, onExit }: GamePlayerProps) {
  const session = <TrainingGameSession key={`${studentId}:${gameId}:${trial}:${grade}`} studentId={studentId}
    trial={trial} gameId={gameId} grade={grade} onExit={onExit} Game={GAMES[gameId]} />;
  const display = <GameDisplay key={gameId} gameId={gameId} onExit={onExit} pauseInPortrait={!trial}>{session}</GameDisplay>;
  return trial ? display : <StudentGameTimeGate key={`${studentId}:${gameId}:${grade}`} onLeave={onExit}>{display}</StudentGameTimeGate>;
}
export function TrainingGameSession({ studentId, gameId, trial = false, grade, onExit, Game }: GamePlayerProps & { Game: React.ComponentType<{ onExit: () => void }> }) {
  const playback = useContext(GamePlaybackContext);
  const navigation = useNavigation();
  const exitAction = useRef<ExitAction | null>(null);
  useTrainingNativeDiagnostics(gameId, trial);
  const [runtime, setRuntime] = useState<ReturnType<typeof createTrainingRuntime> | null>(null);
  const runtimeOwner = useRef<ReturnType<typeof createTrainingRuntime> | null>(null);
  const alive = useRef(false), exitRequested = useRef(false), exitDelivered = useRef(false);
  const [statusBar, setStatusBar] = useState<{ owner: ReturnType<typeof createTrainingRuntime>; hidden: boolean } | null>(null);
  const [settingsError, setSettingsError] = useState<{ owner: ReturnType<typeof createTrainingRuntime>; message: string | null } | null>(null);
  const activeRuntime = runtime?.studentId === studentId && runtime.gameId === gameId && runtime.trial === trial && runtime.services.gradeLevel === grade ? runtime : null;
  const currentSettingsError = settingsError?.owner === activeRuntime ? settingsError.message : null;
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selection, setSelection] = useState<ReturnType<typeof createTrainingRuntime> | null>(null);
  const [choosing, setChoosing] = useState(false);
  const error = useSyncExternalStore(trainingResults.subscribe, () => trial ? null : trainingResults.error(studentId), () => null);
  const saveAndExit = useCallback((action: ExitAction | null) => {
    if (!alive.current || exitRequested.current || (runtime && runtimeOwner.current !== runtime)) return;
    exitAction.current = action;
    exitRequested.current = true;
    playback?.setSaveError(null);
    const owner = runtimeOwner.current;
    void (owner?.saveCheckpoint() ?? Promise.resolve()).then(() => {
      if (!alive.current || runtimeOwner.current !== owner) return;
      owner?.dispose(); setLeaving(true);
    }).catch(() => {
      exitRequested.current = false;
      playback?.setSaveError('Chưa lưu được ván chơi. Em thử thoát lại để lưu nhé.');
      if (owner && alive.current) setSettingsError({ owner, message: 'Chưa lưu được ván chơi. Em thử thoát lại để lưu nhé.' });
    });
  }, [runtime, playback]);
  const requestExit = useCallback(() => saveAndExit(null), [saveAndExit]);
  usePreventRemove(gameId !== 'race-to-finish' && !leaving && !failed, ({ data }) => {
    if (IS_STUDENT_WEB) saveAndExit(data.action);
    else if (!activeRuntime?.requestBack()) requestExit();
  });
  useEffect(() => {
    if (leaving && !exitDelivered.current) {
      exitDelivered.current = true;
      if (IS_STUDENT_WEB && exitAction.current) navigation.dispatch(exitAction.current);
      else onExit();
    }
  }, [leaving, navigation, onExit]);
  useEffect(() => playback?.registerExit(requestExit), [playback, requestExit]);
  useEffect(() => {
    // Each effect setup owns its runtime, including StrictMode's setup/cleanup replay.
    let active = true;
    alive.current = true;
    const next = createTrainingRuntime(studentId, gameId, trial,
      hidden => { if (active) setStatusBar({ owner: next, hidden }); },
      message => { if (active) setSettingsError({ owner: next, message }); }, grade, playback ?? undefined);
    runtimeOwner.current = next;
    void next.ready.then(() => { if (active) setRuntime(next); });
    return () => { active = false; alive.current = false; if (runtimeOwner.current === next) runtimeOwner.current = null; next.dispose(); };
  }, [studentId, gameId, trial, grade, playback]);
  const needsSelection = !!activeRuntime?.getCheckpoint() && selection !== activeRuntime;
  const recovery = activeRuntime && needsSelection ? <RecoveryNotice dialog title="Em có ván chơi đang dở"
    message={currentSettingsError ?? 'Chơi tiếp từ chỗ đã lưu, hoặc bắt đầu một ván mới. Thời gian chơi còn lại trong ngày được giữ nguyên.'}
    actions={[{ label: 'Chơi tiếp', disabled: choosing, onPress: () => setSelection(activeRuntime) },
      { label: 'Chơi mới', disabled: choosing, onPress: () => { const owner = activeRuntime; setChoosing(true); void owner.discardCheckpoint().then(() => {
        if (runtimeOwner.current === owner) setSelection(owner);
      }).catch(() => setSettingsError({ owner, message: 'Chưa mở được ván mới. Bản lưu cũ vẫn được giữ nguyên.' })).finally(() => { if (alive.current) setChoosing(false); }); } },
      { label: 'Về danh sách trò chơi', disabled: choosing, onPress: requestExit }]} /> : null;
  return <GestureHandlerRootView style={styles.root} testID={`training-player-${gameId}`}>
    {activeRuntime && !leaving && !failed && <StatusBar style="dark" hidden={statusBar?.owner === activeRuntime ? statusBar.hidden : trainingStatusBarHidden(gameId)} />}
    {trial && <Text accessibilityRole="alert" style={styles.errorText}>Chơi thử · Không lưu thành tích</Text>}
    {(error || currentSettingsError) && <View accessibilityRole="alert" style={styles.error}><Text style={styles.errorText}>{error ?? currentSettingsError}</Text>{error && <Pressable accessibilityRole="button" accessibilityLabel="Thử lưu kết quả" onPress={() => { void trainingResults.retry(studentId).catch(() => {}); }}><Text style={styles.errorText}>Thử lưu lại</Text></Pressable>}</View>}
    <GameBoundary onBack={requestExit} onFailure={() => { trainingTrace('game-error', { gameId, mode: trial ? 'trial' : 'student' }); runtime?.dispose(); setFailed(true); }}>
      {recovery ? IS_STUDENT_WEB ? <ScrollView style={styles.recovery} contentContainerStyle={styles.recoveryContent}>
        <View style={styles.recoveryCard}>{recovery}</View>
      </ScrollView> : recovery
        : activeRuntime ? <TrainingServicesContext.Provider value={activeRuntime.services}>
        <Suspense fallback={<View style={styles.fallback}><ActivityIndicator color={COLORS.primary} /><Text style={styles.message}>Đang mở trò chơi…</Text><Pressable accessibilityRole="button" onPress={requestExit}><Text style={styles.message}>Quay lại</Text></Pressable></View>}>
          {!leaving && <GameEntry Game={Game} gameId={gameId} trial={trial} onExit={requestExit} />}
        </Suspense>
      </TrainingServicesContext.Provider> : <View style={styles.fallback}><ActivityIndicator color={COLORS.primary} /><Text style={styles.message}>Đang chuẩn bị trò chơi của em…</Text><Pressable accessibilityRole="button" accessibilityLabel="Trở về danh sách game" onPress={requestExit} style={styles.button}><Text style={styles.buttonText}>Quay lại</Text></Pressable></View>}
    </GameBoundary>
  </GestureHandlerRootView>;
}
const styles = StyleSheet.create({ root: { flex: 1, minHeight: 0 }, recovery: { flex: 1, minHeight: 0 }, recoveryContent: { flexGrow: 1, padding: 20, justifyContent: 'center', alignItems: 'center' }, recoveryCard: { width: '100%', maxWidth: 500, flexShrink: 0 }, fallback: { flex: 1, padding: 24, gap: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background }, message: { fontFamily: FONTS.bold, fontSize: 17, color: COLORS.textPrimary, textAlign: 'center' }, button: { minHeight: 48, padding: 16, backgroundColor: COLORS.primary, borderRadius: 20 }, buttonText: { fontFamily: FONTS.bold, color: '#FFFFFF' }, error: { padding: 10, backgroundColor: COLORS.warningLight }, errorText: { fontFamily: FONTS.semiBold, color: '#7C4315' } });
