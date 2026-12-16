import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AppState } from 'react-native';
import { NarrationPreparation, NarrationCacheContext, useNarrationPreparation } from '../features/tutoring/NarrationPreparation';
import { downloadNarration, prepareLessonMedia } from '../features/tutoring/narrationApi';
import { readNarrationVoice, saveNarrationVoice } from '../features/tutoring/narrationVoices';
import { downloadPreparedNarration, type NarrationCache } from '../features/tutoring/narrationCache';
import type { NarrationSource } from '../features/tutoring/narrationApi';
jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]) }));
jest.mock('../features/tutoring/narrationFile', () => ({ saveNarration: jest.fn(() => ({ uri: 'file:///warm.wav', dispose: jest.fn() })) }));
jest.mock('../features/tutoring/narrationApi', () => ({ NARRATION_WAIT_SECONDS: 60, prioritizeNarration: jest.fn().mockResolvedValue(undefined), downloadNarration: jest.fn(), prepareLessonMedia: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../features/tutoring/narrationVoices', () => ({ ...jest.requireActual('../features/tutoring/narrationVoices'), readNarrationVoice: jest.fn() }));
jest.mock('../features/tutoring/voicePreferences', () => ({ voicePreferences: { get: jest.fn(), set: jest.fn().mockResolvedValue(undefined) } }));
const source = { sessionId: 'owned-narration-preparation-123', revision: 1 }, parts = ['Dữ kiện đã mở.', 'Câu hỏi bước này.'];
const bytes = new Uint8Array(50);
let view: TestRenderer.ReactTestRenderer, state: (next: string) => void, cache: NarrationCache;
function Reader({ current = source, paragraphs = parts, wholeLesson = true, warmBoth = false }: { current?: NarrationSource | null; paragraphs?: string[]; wholeLesson?: boolean; warmBoth?: boolean }) {
  cache = React.useContext(NarrationCacheContext)!;
  useNarrationPreparation(current, paragraphs, { wholeLesson, warmBoth });
  return null;
}
const screen = (current: NarrationSource | null = source, key = 'owner-a', paragraphs = parts) => <NarrationPreparation key={key}><Reader current={current} paragraphs={paragraphs} /></NarrationPreparation>;
beforeEach(() => {
  jest.clearAllMocks(); (downloadNarration as jest.Mock).mockReset().mockResolvedValue(bytes);
  (readNarrationVoice as jest.Mock).mockResolvedValue('vi-VN-HoaiMyNeural');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, callback: any) => { state = callback; return { remove: jest.fn() }; });
});
afterEach(() => { act(() => view?.unmount()); jest.restoreAllMocks(); });

it('does not request cloud audio for a saved device choice and resumes warming when switching back', async () => {
  (readNarrationVoice as jest.Mock).mockResolvedValue('device');
  await act(async () => { view=TestRenderer.create(screen()); });
  expect(downloadNarration).not.toHaveBeenCalled(); expect(prepareLessonMedia).not.toHaveBeenCalled();
  await act(async () => { await saveNarrationVoice('vi-VN-NamMinhNeural'); });
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  expect(prepareLessonMedia).toHaveBeenCalledWith(source,'vi-VN-NamMinhNeural',expect.any(AbortSignal));
});

it('keeps both issued voices available offline across device switches in a reviewed exercise', async () => {
  (readNarrationVoice as jest.Mock).mockResolvedValue('device');
  const review = jest.fn().mockResolvedValue(bytes);
  await act(async () => {
    view = TestRenderer.create(<NarrationPreparation download={review}><Reader wholeLesson={false} warmBoth /></NarrationPreparation>);
  });
  expect(review).toHaveBeenCalledTimes(2);
  review.mockRejectedValue(new Error('offline'));
  for (const voice of ['vi-VN-NamMinhNeural', 'vi-VN-HoaiMyNeural'] as const) {
    await act(async () => { await saveNarrationVoice(voice); });
    await expect(downloadPreparedNarration(cache, source, parts, new AbortController().signal, voice)).resolves.toEqual(bytes);
    await act(async () => { await saveNarrationVoice('device'); });
  }
  expect(review).toHaveBeenCalledTimes(2);
  expect(prepareLessonMedia).not.toHaveBeenCalled();
  expect(downloadNarration).not.toHaveBeenCalled();
});

it('prepares one catalog fallback without requesting speculative neural voices', async () => {
  await act(async () => { view = TestRenderer.create(screen({ ...source, useFallback: true })); });
  expect(prepareLessonMedia).not.toHaveBeenCalled();
  expect(downloadNarration).toHaveBeenCalledTimes(1);
  expect(downloadNarration).toHaveBeenCalledWith({ ...source, useFallback: true, prefetch: true }, parts, expect.any(AbortSignal), 'vi-VN-HoaiMyNeural', expect.any(Function));
});

it('prepares both current voices once and joins the selected download on listening', async () => {
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { view = TestRenderer.create(screen()); });
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  expect(prepareLessonMedia).toHaveBeenCalledWith(source, 'vi-VN-HoaiMyNeural', expect.any(AbortSignal));
  expect((prepareLessonMedia as jest.Mock).mock.calls[0][0]).not.toHaveProperty('paragraphs');
  expect(downloadNarration).toHaveBeenNthCalledWith(1, { ...source, prefetch: true }, parts, expect.any(AbortSignal), 'vi-VN-HoaiMyNeural', expect.any(Function));
  const pressed = downloadPreparedNarration(cache, source, parts, new AbortController().signal, 'vi-VN-HoaiMyNeural');
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  await act(async () => finish(bytes)); await pressed;
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  await downloadPreparedNarration(cache, source, parts, new AbortController().signal, 'vi-VN-NamMinhNeural');
  expect(downloadNarration).toHaveBeenCalledTimes(2);
});

it('warms only the two issued reply voices without scheduling an unrelated lesson plan',async()=>{
  await act(async()=>{view=TestRenderer.create(<NarrationPreparation><Reader wholeLesson={false}/></NarrationPreparation>);});
  expect(downloadNarration).toHaveBeenCalledTimes(2);expect(prepareLessonMedia).not.toHaveBeenCalled();
  await act(async()=>{await saveNarrationVoice('vi-VN-NamMinhNeural');});
  expect(prepareLessonMedia).not.toHaveBeenCalled();expect(downloadNarration).toHaveBeenCalledTimes(2);
  await expect(downloadPreparedNarration(cache,source,parts,new AbortController().signal,'vi-VN-NamMinhNeural')).resolves.toBe(bytes);
  expect(downloadNarration).toHaveBeenCalledTimes(2);
});

it('does not cancel or restart warming on duplicate foreground/background notifications',async()=>{
  (downloadNarration as jest.Mock).mockImplementation(()=>new Promise(()=>{}));
  await act(async()=>{view=TestRenderer.create(screen());});
  const firstSignal=(downloadNarration as jest.Mock).mock.calls[0][2];
  await act(async()=>{state('active');state('active');});
  expect(downloadNarration).toHaveBeenCalledTimes(2);expect(firstSignal.aborted).toBe(false);
  act(()=>{state('inactive');state('background');});expect(firstSignal.aborted).toBe(true);
  await act(async()=>state('active'));const resumed=(downloadNarration as jest.Mock).mock.calls[2][2];
  await act(async()=>state('active'));
  expect(downloadNarration).toHaveBeenCalledTimes(4);expect(resumed.aborted).toBe(false);
});

it('does not generate audio before an owned issued lesson exists or for empty text', async () => {
  await act(async () => { view = TestRenderer.create(screen(null)); });
  expect(downloadNarration).not.toHaveBeenCalled();
  await act(async () => view.update(screen(source, 'owner-a', [])));
  expect(downloadNarration).not.toHaveBeenCalled();
});

it('cancels old-step work, rejects late output and prepares exactly the new revision', async () => {
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { view = TestRenderer.create(screen()); });
  const oldSignal = (downloadNarration as jest.Mock).mock.calls[0][2];
  await act(async () => view.update(screen({ ...source, revision: 2 }, 'owner-a', ['Bước mới đã mở.'])));
  expect(oldSignal.aborted).toBe(true);
  await act(async () => finish(bytes));
  expect((downloadNarration as jest.Mock).mock.calls.map(call => call[0].revision)).toEqual([1, 1, 2, 2]);
  expect((downloadNarration as jest.Mock).mock.calls[2][1]).toEqual(['Bước mới đã mở.']);
});

it('stops unfinished prefetch on background and restarts when reading resumes', async () => {
  (downloadNarration as jest.Mock).mockImplementation(() => new Promise(() => {}));
  await act(async () => { view = TestRenderer.create(screen()); });
  const signal = (downloadNarration as jest.Mock).mock.calls[0][2];
  act(() => state('background')); expect(signal.aborted).toBe(true);
  await act(async () => state('active'));
  expect(downloadNarration).toHaveBeenCalledTimes(4);
  const nextSignal = (downloadNarration as jest.Mock).mock.calls[2][2];
  act(() => view.unmount()); expect(nextSignal.aborted).toBe(true);
});

it('a failed warm-up stays silent and an explicit request can still succeed', async () => {
  (downloadNarration as jest.Mock).mockRejectedValueOnce(new Error('Provider down'));
  await act(async () => { view = TestRenderer.create(screen()); });
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  await expect(downloadPreparedNarration(cache, source, parts, new AbortController().signal, 'vi-VN-HoaiMyNeural')).resolves.toBe(bytes);
  expect(downloadNarration).toHaveBeenCalledTimes(3);
});

it('does not share the previous pupil cache or invent and prefetch future answers', async () => {
  await act(async () => { view = TestRenderer.create(screen()); });
  const oldCache = cache;
  await act(async () => view.update(screen(source, 'owner-b')));
  expect(cache).not.toBe(oldCache);
  expect(downloadNarration).toHaveBeenCalledTimes(4);
  expect((downloadNarration as jest.Mock).mock.calls.every(call => JSON.stringify(call[1]) === JSON.stringify(parts))).toBe(true);
});

it('changing the owner prop resets private audio even without a parent React key', async () => {
  (downloadNarration as jest.Mock).mockImplementation(()=>new Promise(()=>{}));
  await act(async()=>{view=TestRenderer.create(<NarrationPreparation owner="pupil-a"><Reader/></NarrationPreparation>);});
  const previousCache=cache,oldSignal=(downloadNarration as jest.Mock).mock.calls[0][2];
  await act(async()=>view.update(<NarrationPreparation owner="pupil-b"><Reader/></NarrationPreparation>));
  expect(cache).not.toBe(previousCache);
  expect(oldSignal.aborted).toBe(true);
  expect(downloadNarration).toHaveBeenCalledTimes(4);
});

it('changing voice updates priority without cancelling either current voice', async () => {
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { view = TestRenderer.create(screen()); });
  const oldSignal = (downloadNarration as jest.Mock).mock.calls[0][2];
  await act(async () => { await saveNarrationVoice('vi-VN-NamMinhNeural'); });
  expect(oldSignal.aborted).toBe(false);
  expect(prepareLessonMedia).toHaveBeenLastCalledWith(source, 'vi-VN-NamMinhNeural', expect.any(AbortSignal));
  expect((downloadNarration as jest.Mock).mock.calls.map(call => call[3])).toEqual(['vi-VN-HoaiMyNeural', 'vi-VN-NamMinhNeural']);
  const before = (downloadNarration as jest.Mock).mock.calls.length;
  await act(async () => { finish(bytes); });
  expect(downloadNarration).toHaveBeenCalledTimes(before);
});

it('keeps the latest chosen voice when an earlier preference read resolves late', async () => {
  let restore!: (voice: string) => void;
  (readNarrationVoice as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { restore=resolve; }));
  await act(async () => { view=TestRenderer.create(screen()); });
  await act(async () => { await saveNarrationVoice('vi-VN-NamMinhNeural'); });
  await act(async () => { restore('vi-VN-HoaiMyNeural'); });
  expect(prepareLessonMedia).toHaveBeenLastCalledWith(source,'vi-VN-NamMinhNeural',expect.any(AbortSignal));
  expect((downloadNarration as jest.Mock).mock.calls.map(call=>call[3])).toEqual(['vi-VN-NamMinhNeural','vi-VN-HoaiMyNeural']);
});

it('remembers a voice change while backgrounded and removes its subscription on unmount', async () => {
  await act(async () => { view = TestRenderer.create(screen()); });
  act(() => state('background'));
  const before = (prepareLessonMedia as jest.Mock).mock.calls.length;
  await act(async () => { await saveNarrationVoice('vi-VN-NamMinhNeural'); });
  expect(prepareLessonMedia).toHaveBeenCalledTimes(before);
  await act(async () => { state('active'); });
  expect(prepareLessonMedia).toHaveBeenLastCalledWith(source, 'vi-VN-NamMinhNeural', expect.any(AbortSignal));
  act(() => view.unmount());
  const after = (prepareLessonMedia as jest.Mock).mock.calls.length;
  await act(async () => { await saveNarrationVoice('vi-VN-HoaiMyNeural'); });
  expect(prepareLessonMedia).toHaveBeenCalledTimes(after);
});
