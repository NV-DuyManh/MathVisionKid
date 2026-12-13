import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ProfileManager, QuestionHistory, ScopedGameStorage, TrainingSessionBridge, type TrainingGameId, type TrainingServices } from '@mathvisionkid/training-games';
import { NativeAudioController as AudioController } from './nativeAudioController';
import { trainingResults } from './resultStore';
import { trainingTrace } from './diagnostics';
import type { GamePlayback } from '../student-profile/gamePlayback';

let sequence = 0;
// QuestionHistory owns a persistence queue. Reopening a game must reuse that
// owner, so a delayed old write cannot replace a newer history for the same key.
const questionHistories = new Map<string, QuestionHistory>();
const checkpointWrites = new Map<string, Promise<void>>();
export function createTrainingRuntime(studentId: string, gameId: TrainingGameId, trial = false, onStatusBarHidden?: (hidden: boolean) => void, onSettingsError?: (message: string | null) => void, gradeLevel?: TrainingServices['gradeLevel'], playback?: GamePlayback) {
  if (trial && (!__DEV__ || !/^development-trial:\d+$/.test(studentId))) throw new Error('Trial runtime is development-only and cannot use a student UUID');
  const mountId = `${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2)}`;
  let disposed = false;
  // Trial writes never reach AsyncStorage, host achievements or a network API.
  // Each mount owns its Map; late callbacks only hold that obsolete Map.
  const trialData = new Map<string, string>();
  const memory = {
    getItem: async (key: string) => disposed ? null : trialData.get(key) ?? null,
    setItem: async (key: string, value: string) => { if (!disposed) trialData.set(key, value); },
    removeItem: async (key: string) => { trialData.delete(key); },
    clear: async () => { trialData.clear(); },
  };
  const underlying = { getItem: (key: string) => AsyncStorage.getItem(key), setItem: (key: string, value: string) => AsyncStorage.setItem(key, value), removeItem: (key: string) => AsyncStorage.removeItem(key), clear: async () => { throw new Error('Global clear disabled'); } };
  const scoped = trial ? null : new ScopedGameStorage(underlying, studentId, gameId);
  const storage = scoped ?? memory;
  const checkpointKey = `continuation:v1:grade-${gradeLevel ?? 0}`;
  const checkpointOwner = `${studentId}:${gameId}:${gradeLevel}`;
  let capture: (() => unknown | null) | undefined;
  let terminal = false;
  let wasStarted = false;
  let checkpoint: { payload: unknown; playedSeconds: number } | undefined;
  let playedSeconds = 0;
  const writeCheckpoint = (operation: () => Promise<void>) => {
    // Web storage writes synchronously, including during pagehide. Native writes
    // share one ordered queue across mounts of this student's same game.
    if (Platform.OS === 'web') return operation();
    const next = (checkpointWrites.get(checkpointOwner) ?? Promise.resolve()).catch(() => {}).then(operation);
    checkpointWrites.set(checkpointOwner, next);
    return next;
  };
  const saveCheckpoint = () => {
    if (trial || terminal || !capture) return Promise.resolve();
    try {
      const payload = capture();
      if (payload === null) return Promise.resolve();
      const encoded = JSON.stringify({ schemaVersion: 1, savedAt: Date.now(), playedSeconds, payload });
      if (encoded.length > 2_000_000) throw new Error('Saved game too large');
      return writeCheckpoint(() => storage.setItem(checkpointKey, encoded));
    } catch (error) { return Promise.reject(error); }
  };
  const continuation: NonNullable<TrainingServices['continuation']> = { initial: null, playback, register: getter => {
    capture = getter;
    return () => { if (!terminal) void saveCheckpoint().catch(() => {}); if (capture === getter) capture = undefined; };
  } };
  let history = scoped ? questionHistories.get(scoped.prefix) : undefined;
  if (!history) { history = new QuestionHistory(storage, 'questions:v1'); if (scoped) questionHistories.set(scoped.prefix, history); }
  let back: (() => void) | null = null;
  // Settings belong to this mounted runtime, separate from retryable results.
  const settingsError = (message: string | null) => { if (!disposed && !trial) onSettingsError?.(message); };
  const bridge = new TrainingSessionBridge({ studentId, gameId, mountId,
    onResult: result => { if (!trial) void trainingResults.save(studentId, result).catch(() => {}); },
    onEvent: event => { if (!trial) void trainingResults.event(studentId, event).catch(() => {}); },
  });
  const observe = bridge.observe.bind(bridge);
  bridge.observe = snapshot => {
    if (disposed) return;
    playedSeconds = snapshot.playtimeSeconds ?? playedSeconds;
    playback?.setPlaying(snapshot.started && !snapshot.paused && !snapshot.status);
    observe({ ...snapshot, paused: snapshot.paused || !!playback?.getSuspended() });
    const wasTerminal = terminal;
    terminal = !!snapshot.status || (wasStarted && !snapshot.started);
    wasStarted = snapshot.started;
    if (terminal && !wasTerminal) {
      void writeCheckpoint(() => storage.removeItem(checkpointKey)).catch(() => settingsError('Chưa cập nhật được bản lưu. Em thử lưu lại trước khi thoát nhé.'));
    }
  };
  const profileManager = new ProfileManager(storage, studentId);
  let settingsWrites = Promise.resolve();
  const soundManager = new AudioController(enabled => {
    settingsWrites = settingsWrites.then(async () => {
      if (disposed) return;
      try {
        if (gameId === 'terrain-racing') await storage.setItem('terrain-sound:v1', JSON.stringify(enabled));
        else await profileManager.updateSettings({ soundEnabled: enabled });
        settingsError(null);
      } catch { settingsError('Chưa lưu được cài đặt âm thanh. Em thử chọn lại âm thanh nhé.'); }
    });
  });
  const ready = (async () => {
    try {
      if (!trial) {
        await checkpointWrites.get(checkpointOwner)?.catch(() => {});
        const raw = await storage.getItem(checkpointKey);
        if (raw && raw.length <= 2_000_000) {
          const saved = JSON.parse(raw);
          if (saved?.schemaVersion === 1 && saved.payload && typeof saved.payload === 'object') {
            checkpoint = saved;
            continuation.initial = saved.payload;
            playback?.setPlaying(false);
          }
        }
      }
      const profile = await profileManager.getOrCreateProfile();
      const terrainSound = gameId === 'terrain-racing' ? await storage.getItem('terrain-sound:v1') : null;
      if (!disposed) soundManager.setSoundEnabled(gameId === 'terrain-racing' ? terrainSound === 'true' : profile.settings.soundEnabled, false);
      settingsError(null);
      if (!disposed) trainingTrace('runtime-ready', { gameId, mode: trial ? 'trial' : 'student' });
    } catch { settingsError('Chưa đọc được cài đặt trò chơi. Em có thể chơi tiếp và mở lại trò chơi để thử lại.'); }
  })();
  const services: TrainingServices = {
    profileId: studentId, gradeLevel, storage, profileManager,
    questionHistory: history, soundManager, bridge,
    setStatusBarHidden: hidden => { if (!disposed) onStatusBarHidden?.(hidden); },
    registerBack: handler => { if (disposed) return () => {}; back = handler; return () => { if (back === handler) back = null; }; },
    continuation,
  };
  const autosave = setInterval(() => { if (!disposed) void saveCheckpoint().catch(() => settingsError('Chưa lưu được ván chơi. Em hãy thử lưu lại trước khi thoát.')); }, 1_000);
  let wasSuspended = playback?.getSuspended() ?? false;
  const unsubscribePlayback = playback?.subscribe(() => {
    const suspended = playback.getSuspended();
    if (suspended && !wasSuspended && !disposed) void saveCheckpoint().catch(() => settingsError('Chưa lưu được ván chơi khi tạm dừng. Em thử lưu lại nhé.'));
    wasSuspended = suspended;
  });
  const pageHide = () => { void saveCheckpoint().catch(() => {}); };
  if (Platform.OS === 'web') window.addEventListener('pagehide', pageHide);
  return { studentId, gameId, trial, services, ready, saveCheckpoint, getCheckpoint: () => checkpoint,
    discardCheckpoint: async () => { await writeCheckpoint(() => storage.removeItem(checkpointKey)); checkpoint = undefined; services.continuation!.initial = null; },
    requestBack: () => { if (disposed) return false; if (back) { back(); return true; } return false; },
    dispose: () => { if (disposed) return; void saveCheckpoint().catch(() => {}); disposed = true; clearInterval(autosave); unsubscribePlayback?.(); if (Platform.OS === 'web') window.removeEventListener('pagehide', pageHide); bridge.dispose(!!capture && !terminal); soundManager.dispose(); back = null; trialData.clear(); trainingTrace('runtime-disposed', { gameId, mode: trial ? 'trial' : 'student' }); },
  };
}
