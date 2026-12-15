import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AppState, Platform, StyleSheet } from 'react-native';
import { LessonNarration } from '../features/tutoring/LessonNarration';
import { AudioPlayback } from '../features/tutoring/AudioPlayback';
import { downloadNarration, readNarrationProgress } from '../features/tutoring/narrationApi';
import { saveNarration } from '../features/tutoring/narrationFile';
import { voicePreferences } from '../features/tutoring/voicePreferences';
import { TaskProgress } from '../components/ui/TaskProgress';
import { NarrationCacheContext,PlaybackBookmarksContext } from '../features/tutoring/NarrationPreparation';
import { createNarrationCache } from '../features/tutoring/narrationCache';
import { saveNarrationVoice } from '../features/tutoring/narrationVoices';
import { DeviceNarration } from '../features/tutoring/DeviceNarration';

jest.mock('../features/tutoring/AudioPlayback', () => ({ AudioPlayback: () => null }));
jest.mock('../features/tutoring/MediaTimeline', () => ({ MediaTimeline: () => null }));
jest.mock('../features/tutoring/narrationApi', () => ({ NARRATION_WAIT_SECONDS: 60, prioritizeNarration: jest.fn().mockResolvedValue(undefined), downloadNarration: jest.fn(), readNarrationProgress: jest.fn().mockRejectedValue(new Error('No status')) }));
jest.mock('../features/tutoring/DeviceNarration', () => ({ DeviceNarration: () => null }));
jest.mock('../features/tutoring/narrationFile', () => ({ saveNarration: jest.fn() }));
jest.mock('../features/tutoring/voicePreferences', () => ({ voicePreferences: { get: jest.fn(), set: jest.fn() } }));
const source = { sessionId: 'owned-narration-session-123', revision: 2 };
const paragraphs = ['Em chia các phần bằng nhau.', 'Mình gộp các phần cùng kích thước.'];
let view: TestRenderer.ReactTestRenderer;
const dispose = jest.fn();
const button = (label: string) => view.root.findAll(node => node.props.accessibilityLabel === label && node.props.onPress)[0];
const text = () => view.root.findAllByType('Text' as any).map(node => String(node.props.children)).join(' ');
const render = async (overrides = {}) => { await act(async () => { view = TestRenderer.create(<LessonNarration scope="owner:step" source={source} paragraphs={paragraphs} {...overrides} />); }); };
beforeEach(() => {
  jest.clearAllMocks(); (downloadNarration as jest.Mock).mockReset().mockResolvedValue(new Uint8Array(50));
  (voicePreferences.get as jest.Mock).mockResolvedValue(JSON.stringify({ voiceId: 'vi-VN-NamMinhNeural' }));
  (voicePreferences.set as jest.Mock).mockResolvedValue(undefined);
  (saveNarration as jest.Mock).mockReturnValue({ uri: 'file:///private-speech.wav', dispose });
});
afterEach(() => { act(() => view?.unmount()); jest.restoreAllMocks(); jest.useRealTimers(); });

it('opens prepared curriculum speech with an explicit Vietnamese fallback label', async () => {
  await render({ preparedFallback: true });
  expect(downloadNarration).toHaveBeenCalledWith({ ...source, useFallback: true }, paragraphs, expect.any(AbortSignal), 'vi-VN-NamMinhNeural', expect.any(Function));
  expect(text()).toContain('Đang dùng giọng Việt dự phòng.');
});

it.each([
  'vi-VN-NamMinhNeural', 'vi-VN-HoaiMyNeural',
] as const)('prepares one labelled fallback without changing the preferred voice when %s fails', async selected => {
  await saveNarrationVoice(selected);
  const failed = Object.assign(new Error('provider returned no audio'), { code: 'NARRATION_RENDER_FAILED' });
  const download = downloadNarration as jest.Mock;
  download.mockRejectedValueOnce(failed);
  try {
    await render();
    expect(download).toHaveBeenCalledTimes(2);
    expect(download).toHaveBeenNthCalledWith(1, source, paragraphs, expect.any(AbortSignal), selected, expect.any(Function));
    expect(download).toHaveBeenNthCalledWith(2, { ...source, useFallback: true }, paragraphs, expect.any(AbortSignal), selected, expect.any(Function));
    expect(text()).toContain('Đang dùng giọng Việt dự phòng.');
    expect(view.root.findByType(AudioPlayback).props.uri).toBe('file:///private-speech.wav');
    expect(download.mock.calls[0][2].aborted).toBe(true);
  } finally { await saveNarrationVoice('vi-VN-NamMinhNeural'); }
});

it('shows recovery controls when the fallback render also fails', async () => {
  const failed = Object.assign(new Error('provider returned no audio'), { code: 'NARRATION_RENDER_FAILED' });
  (downloadNarration as jest.Mock).mockRejectedValue(failed);
  await render();
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  expect(text()).toContain('Chưa mở được giọng đọc');
  expect(button('Tải lại lời giảng')).toBeTruthy();
});

it('reserves time for fallback and keeps one overall deadline on Web', async () => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'web');
  const download = downloadNarration as jest.Mock;
  download.mockImplementation(() => new Promise(() => {}));
  await render();
  await act(async () => jest.advanceTimersByTimeAsync(39_999));
  expect(download).toHaveBeenCalledTimes(1);
  await act(async () => jest.advanceTimersByTimeAsync(1));
  expect(download).toHaveBeenCalledTimes(2);
  expect(download.mock.calls[0][2].aborted).toBe(true);
  expect(download.mock.calls[1][0]).toEqual({ ...source, useFallback: true });
  expect(download.mock.calls[1][3]).toBe(download.mock.calls[0][3]);
  await act(async () => jest.advanceTimersByTimeAsync(19_999));
  expect(text()).not.toContain('Đã hết thời gian chờ');
  await act(async () => jest.advanceTimersByTimeAsync(1));
  expect(text()).toContain('Đã hết thời gian chờ');
  expect(download.mock.calls[1][2].aborted).toBe(true);
});

it.each([
  ['Giọng nam', 'vi-VN-NamMinhNeural'],
  ['Giọng nữ', 'vi-VN-HoaiMyNeural'],
  ['Giọng thiết bị', 'device'],
] as const)('selects %s directly from prepared fallback on Web', async (label, voiceId) => {
  const previous = Platform.OS;
  Platform.OS = 'web';
  try {
    await saveNarrationVoice('vi-VN-NamMinhNeural');
    await render({ preparedFallback: true });
    expect(button(label).props.accessibilityState.disabled).toBe(false);
    await act(async () => button(label).props.onPress());
    expect(button(label).props.accessibilityState.checked).toBe(true);
    expect(text()).not.toContain('Đang dùng giọng Việt dự phòng.');
    if (voiceId === 'device') {
      expect(view.root.findByType(DeviceNarration).props.paragraphs).toEqual(paragraphs);
      expect(downloadNarration).toHaveBeenCalledTimes(1);
    } else {
      expect(downloadNarration).toHaveBeenLastCalledWith(source, paragraphs, expect.any(AbortSignal), voiceId, expect.any(Function));
    }
  } finally {
    Platform.OS = previous;
    await saveNarrationVoice('vi-VN-NamMinhNeural');
  }
});

it('starts in device mode when requested even with a saved online voice', async () => {
  await saveNarrationVoice('vi-VN-HoaiMyNeural');
  try {
    await render({ startWithDevice: true, preparedFallback: true });
    expect(button('Giọng thiết bị').props.accessibilityState.checked).toBe(true);
    expect(button('Giọng nam').props.accessibilityState.disabled).toBe(false);
    expect(button('Giọng nữ').props.accessibilityState.disabled).toBe(false);
    expect(downloadNarration).not.toHaveBeenCalled();
    expect(text()).not.toContain('Đang dùng giọng Việt dự phòng.');
    await act(async () => button('Giọng nữ').props.onPress());
    expect(button('Giọng nữ').props.accessibilityState.checked).toBe(true);
    expect(downloadNarration).toHaveBeenCalledTimes(1);
    expect(downloadNarration).toHaveBeenCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-HoaiMyNeural', expect.any(Function));
  } finally {
    await saveNarrationVoice('vi-VN-NamMinhNeural');
  }
});

it('opens the persisted device voice directly without cloud requests or autoplay', async () => {
  await saveNarrationVoice('device');
  try {
    await render();
    expect(button('Giọng thiết bị').props.accessibilityState.checked).toBe(true);
    expect(downloadNarration).not.toHaveBeenCalled();
    expect(view.root.findByType(DeviceNarration).props.paragraphs).toEqual(paragraphs);
    expect(view.root.findAllByType(AudioPlayback)).toHaveLength(0);
  } finally { await saveNarrationVoice('vi-VN-NamMinhNeural'); }
});

it('opens the default online male voice when the web learner requests device fallback', async () => {
  const previous = Platform.OS;
  Platform.OS = 'web';
  await saveNarrationVoice('device');
  try {
    await render();
    expect(downloadNarration).not.toHaveBeenCalled();
    await act(async () => view.root.findByType(DeviceNarration).props.onFallback());
    expect(downloadNarration).toHaveBeenCalledTimes(1);
    expect(downloadNarration).toHaveBeenCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-NamMinhNeural', expect.any(Function));
    expect(button('Giọng nam').props.accessibilityState.checked).toBe(true);
    expect(view.root.findByType(AudioPlayback).props.uri).toBe('file:///private-speech.wav');
  } finally {
    Platform.OS = previous;
    await saveNarrationVoice('vi-VN-NamMinhNeural');
  }
});

it.each(['onFallback', 'onReturn'] as const)('opens the last online female voice from device mode via %s', async action => {
  const previous = Platform.OS;
  Platform.OS = 'web';
  await saveNarrationVoice('vi-VN-HoaiMyNeural');
  await saveNarrationVoice('device');
  try {
    await render();
    await act(async () => view.root.findByType(DeviceNarration).props[action]());
    expect(downloadNarration).toHaveBeenCalledTimes(1);
    expect(downloadNarration).toHaveBeenCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-HoaiMyNeural', expect.any(Function));
    expect(button('Giọng nữ').props.accessibilityState.checked).toBe(true);
  } finally {
    Platform.OS = previous;
    await saveNarrationVoice('vi-VN-NamMinhNeural');
  }
});

it('highlights and seeks only using validated cue points from the actual file and retains position',async()=>{
  (saveNarration as jest.Mock).mockReturnValueOnce({uri:'file:///aligned.wav',dispose,cues:[{index:0,start:0,end:12.5},{index:1,start:12.5,end:30}]});
  const bookmarks={get:jest.fn().mockResolvedValue(7),set:jest.fn(),flush:jest.fn().mockResolvedValue(undefined)};
  await act(async()=>{view=TestRenderer.create(<PlaybackBookmarksContext.Provider value={bookmarks}><LessonNarration scope="cue" source={source} paragraphs={paragraphs}/></PlaybackBookmarksContext.Provider>);});
  const audio=view.root.findByType(AudioPlayback),seek=jest.fn();audio.props.controlRef.current={seekTo:seek};
  expect(audio.props.initialPosition).toBe(7);
  act(()=>audio.props.onReady());act(()=>button('Đọc lời giảng chi tiết').props.onPress());
  act(()=>button(`Nghe đoạn 2: ${paragraphs[1]}`).props.onPress());expect(seek).toHaveBeenCalledWith(12.5);
  act(()=>audio.props.onPosition(15,30));expect(bookmarks.set).toHaveBeenCalledWith(expect.any(String),15,30);
  expect(button(`Nghe đoạn 2: ${paragraphs[1]}`).props.accessibilityState.selected).toBe(true);
});

it('loads the owned WAV once and keeps long written narration collapsed until requested', async () => {
  const onFinished = jest.fn(); await render({ onFinished });
  expect(downloadNarration).toHaveBeenCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-NamMinhNeural', expect.any(Function));
  expect(view.root.findByType(AudioPlayback).props.uri).toBe('file:///private-speech.wav');
  expect(onFinished).not.toHaveBeenCalled(); expect(text()).not.toContain(paragraphs[1]);
  act(() => button('Đọc lời giảng chi tiết').props.onPress()); expect(text()).toContain(paragraphs[1]);
  expect(button('Đọc lời giảng chi tiết').props['aria-expanded']).toBe(true);
});

it('releases its private file on close and does not publish a file after an aborted source', async () => {
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(); const signal = (downloadNarration as jest.Mock).mock.calls[0][2];
  await act(async () => view.update(<LessonNarration scope="other-owner" source={source} paragraphs={['Bài khác.']} />));
  expect(signal.aborted).toBe(true);
  await act(async () => finish(new Uint8Array(50)));
  expect(saveNarration).toHaveBeenCalledTimes(1);
  act(() => view.unmount()); expect(dispose).toHaveBeenCalledTimes(1);
});

it('keeps the transcript usable and retries a failed audio download without showing provider details', async () => {
  (downloadNarration as jest.Mock).mockRejectedValueOnce(new Error('localhost private provider'));
  await render(); expect(text()).not.toContain('localhost'); expect(button('Tải lại lời giảng')).toBeDefined();
  act(() => button('Đọc lời giảng chi tiết').props.onPress()); expect(text()).toContain(paragraphs[0]);
  await act(async () => button('Tải lại lời giảng').props.onPress());
  expect(view.root.findByType(AudioPlayback)).toBeDefined(); expect(downloadNarration).toHaveBeenCalledTimes(2);
});

it('resumes only an interrupted download on return, retaining the same voice and ignoring late old audio', async () => {
  let change!: (state: string) => void;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, callback: any) => { change = callback; return { remove: jest.fn() }; });
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(); act(() => change('background'));
  expect((downloadNarration as jest.Mock).mock.calls[0][2].aborted).toBe(true);
  await act(async () => finish(new Uint8Array(50))); expect(saveNarration).not.toHaveBeenCalled();
  expect(button('Tải lại lời giảng')).toBeDefined();
  await act(async()=>change('active'));
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  expect(downloadNarration).toHaveBeenLastCalledWith(source,paragraphs,expect.any(AbortSignal),'vi-VN-NamMinhNeural',expect.any(Function));
  expect(view.root.findByType(AudioPlayback)).toBeDefined();
  await act(async()=>change('active'));expect(downloadNarration).toHaveBeenCalledTimes(2);
});

it('does not fetch narration while disabled', async () => { await render({ disabled: true }); expect(downloadNarration).not.toHaveBeenCalled(); });

it('shares device paragraph highlighting and click-to-seek with the normal transcript', async () => {
  await saveNarrationVoice('device');
  try {
    await render(); const device=view.root.findByType(DeviceNarration),seek=jest.fn();
    device.props.controlRef.current={seekTo:seek};
    act(()=>device.props.onReady([{index:0,start:0,end:8},{index:1,start:8,end:20}]));
    act(()=>view.root.findByType(DeviceNarration).props.onPosition(10,20));
    expect(text()).toContain(paragraphs[1]);
    act(()=>button('Đọc lời giảng chi tiết').props.onPress());
    act(()=>button(`Nghe đoạn 2: ${paragraphs[1]}`).props.onPress());
    expect(seek).toHaveBeenCalledWith(8);
    expect(button(`Nghe đoạn 2: ${paragraphs[1]}`).props.accessibilityState.selected).toBe(true);
    expect(downloadNarration).not.toHaveBeenCalled();
  } finally { await saveNarrationVoice('vi-VN-NamMinhNeural'); }
});

it('does not mount the device player for a disabled lesson', async () => {
  await saveNarrationVoice('device');
  try { await render({disabled:true});expect(view.root.findAllByType(DeviceNarration)).toHaveLength(0); }
  finally { await saveNarrationVoice('vi-VN-NamMinhNeural'); }
});

it('opens a fast ready file without flashing a preparation panel or hiding the player until an animation ends',async()=>{
  jest.useFakeTimers();await render();
  expect(StyleSheet.flatten(view.root.findAllByProps({testID:'narration-preparation'})[0].props.style).display).toBe('none');
  act(()=>view.root.findByType(AudioPlayback).props.onReady());
  expect(view.root.findAllByProps({testID:'narration-player'})[0].props['aria-hidden']).toBe(false);
  await act(async()=>jest.advanceTimersByTime(200));
  const loading=view.root.findAllByProps({testID:'narration-preparation'});
  expect(loading.every(node=>node.props['aria-hidden']===true)).toBe(true);
  expect(downloadNarration).toHaveBeenCalledTimes(1);
});

it('shows progress for a real wait and reveals the decoded player immediately when ready',async()=>{
  jest.useFakeTimers();let finish!:(bytes:Uint8Array)=>void;
  (downloadNarration as jest.Mock).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  await render();await act(async()=>jest.advanceTimersByTime(200));
  expect(view.root.findAllByProps({testID:'narration-preparation'})[0].props['aria-hidden']).toBe(false);
  await act(async()=>finish(new Uint8Array(50)));
  act(()=>view.root.findByType(AudioPlayback).props.onReady());
  expect(view.root.findAllByProps({testID:'narration-player'})[0].props['aria-hidden']).toBe(false);
  expect(view.root.findAllByProps({testID:'narration-preparation'})).toHaveLength(0);
});

it('keeps a ready file on app return instead of downloading it again',async()=>{
  let change!:(state:string)=>void;
  jest.spyOn(AppState,'addEventListener').mockImplementation((_,callback:any)=>{change=callback;return{remove:jest.fn()};});
  await render();act(()=>change('background'));await act(async()=>change('active'));
  expect(downloadNarration).toHaveBeenCalledTimes(1);expect(dispose).not.toHaveBeenCalled();
  expect(view.root.findByType(AudioPlayback).props.uri).toBe('file:///private-speech.wav');
});

it('keeps one progress bar through synthesis, downloading and actual decoder readiness', async () => {
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  expect(view.root.findByType(TaskProgress).props.activeStep).toBe(1);
  expect(view.root.findAllByType(AudioPlayback)).toHaveLength(0);
  await act(async () => finish(new Uint8Array(50)));
  expect(view.root.findByType(TaskProgress).props.activeStep).toBe(2);
  expect(view.root.findByType(TaskProgress).props.complete).toBe(false);
  act(() => view.root.findByType(AudioPlayback).props.onReady());
  expect(view.root.findAllByType(TaskProgress)).toHaveLength(0);
});

it('can recover if the downloaded audio fails to decode instead of leaving a broken player', async () => {
  await render();
  act(() => view.root.findByType(AudioPlayback).props.onError());
  expect(button('Tải lại lời giảng')).toBeDefined();
  await act(async () => button('Tải lại lời giảng').props.onPress());
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  expect(view.root.findByType(AudioPlayback)).toBeDefined();
});

it('clears the old decoded file and completion state before retrying the selected voice', async () => {
  await render();
  act(() => view.root.findByType(AudioPlayback).props.onReady());
  act(() => view.root.findByType(AudioPlayback).props.onError());
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));
  await act(async () => button('Tải lại lời giảng').props.onPress());
  expect(view.root.findAllByType(AudioPlayback)).toHaveLength(0);
  expect(view.root.findByType(TaskProgress).props.complete).toBe(false);
  expect(downloadNarration).toHaveBeenLastCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-NamMinhNeural', expect.any(Function));
});

it('offers the two cloud voices plus a local device choice and replaces the current file without autoplay on switching', async () => {
  await render();
  expect(view.root.findAll(node => node.props.accessibilityRole === 'radio' && node.props.onPress).map(node => node.props.accessibilityLabel)).toEqual(['Giọng thiết bị', 'Giọng nam', 'Giọng nữ']);
  expect(text().replace(/\s+/g, ' ')).toContain('Chờ 5–15 giây');
  expect(button('Giọng nam').props.accessibilityState.checked).toBe(true);
  const firstSignal = (downloadNarration as jest.Mock).mock.calls[0][2];
  await act(async () => button('Giọng nữ').props.onPress());
  expect(dispose).toHaveBeenCalledTimes(1); expect(firstSignal.aborted).toBe(true);
  expect(downloadNarration).toHaveBeenLastCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-HoaiMyNeural', expect.any(Function));
  expect(voicePreferences.set).toHaveBeenCalledWith(JSON.stringify({ voiceId: 'vi-VN-HoaiMyNeural' }));
  expect(button('Giọng nữ').props.accessibilityState.checked).toBe(true);
  await act(async () => button('Giọng nữ').props.onPress());
  expect(downloadNarration).toHaveBeenCalledTimes(2);
});

it('loads the saved female voice before downloading and ignores late audio from the previous voice', async () => {
  (voicePreferences.get as jest.Mock).mockResolvedValue(JSON.stringify({ voiceId: 'vi-VN-HoaiMyNeural' }));
  let finish!: (value: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  expect(downloadNarration).toHaveBeenCalledTimes(1);
  expect(downloadNarration).toHaveBeenLastCalledWith(source, paragraphs, expect.any(AbortSignal), 'vi-VN-HoaiMyNeural', expect.any(Function));
  await act(async () => button('Giọng nam').props.onPress());
  await act(async () => finish(new Uint8Array(50)));
  expect(saveNarration).toHaveBeenCalledTimes(1);
  expect(button('Giọng nam').props.accessibilityState.checked).toBe(true);
});

it('offers two compact recovery actions and retries the selected voice without changing the lesson', async () => {
  (downloadNarration as jest.Mock).mockRejectedValueOnce(new Error('provider unavailable'));
  await render();
  expect(button('Dùng giọng dự phòng (âm sắc khác)')).toBeUndefined();
  expect(button('Dùng giọng đọc trên thiết bị')).toBeDefined();
  const notice=view.root.findAllByProps({testID:'recovery-notice'})[0];
  expect(notice).toBeDefined();
  await act(async () => button('Tải lại lời giảng').props.onPress());
  expect(downloadNarration).toHaveBeenCalledTimes(2);
  expect((downloadNarration as jest.Mock).mock.calls[1][0]).toEqual(source);
  expect((downloadNarration as jest.Mock).mock.calls[1][3]).toBe('vi-VN-NamMinhNeural');
  expect(view.root.findByType(AudioPlayback)).toBeDefined();
});

it('shows device recovery only after an error, preserving the written explanation', async () => {
  let fail!: (error: Error) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  await render();
  expect(button('Dùng giọng đọc trên thiết bị')).toBeUndefined();
  await act(async () => fail(new Error('Unavailable')));
  expect(button('Dùng giọng đọc trên thiết bị')).toBeDefined();
  expect(button('Dùng giọng dự phòng (âm sắc khác)')).toBeUndefined();
  act(() => button('Đọc lời giảng chi tiết').props.onPress());
  expect(text()).toContain(paragraphs[0]);
});

it('observes the pending warm download without creating another progress polling loop', async () => {
  jest.useFakeTimers();
  const cache = createNarrationCache();
  let finish!: (bytes: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const warm = cache.acquire(source, paragraphs, 'vi-VN-NamMinhNeural', true);
  const update = (downloadNarration as jest.Mock).mock.calls[0][4];
  update({ phase: 'synthesizing', percent: 45, elapsedMs: 1200, completedChunks: 1, totalChunks: 2, mode: 'online' });
  await act(async () => { view = TestRenderer.create(<NarrationCacheContext.Provider value={cache}><LessonNarration scope="owner:step" source={source} paragraphs={paragraphs} /></NarrationCacheContext.Provider>); });
  expect(view.root.findByType(TaskProgress).props.percent).toBe(45);
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(downloadNarration).toHaveBeenCalledTimes(1);
  expect(readNarrationProgress).not.toHaveBeenCalled();
  act(() => update({ phase: 'synthesizing', percent: 80, elapsedMs: 4000, completedChunks: 2, totalChunks: 2, mode: 'online' }));
  expect(view.root.findByType(TaskProgress).props.percent).toBe(80);
  await act(async () => { finish(new Uint8Array(50)); });
  expect(view.root.findByType(AudioPlayback)).toBeDefined();
  expect(readNarrationProgress).not.toHaveBeenCalled();
  warm.release(); cache.clear();
});

it('opens and replays the prepared local file with no status request, download or file write', async () => {
  const cache = createNarrationCache();
  const warm = cache.acquire(source, paragraphs, 'vi-VN-NamMinhNeural', true);
  await warm.promise; warm.release();
  const screen = () => <NarrationCacheContext.Provider value={cache}><LessonNarration scope="owner:step" source={source} paragraphs={paragraphs} /></NarrationCacheContext.Provider>;
  await act(async () => { view = TestRenderer.create(screen()); });
  expect(view.root.findByType(AudioPlayback).props.uri).toBe('file:///private-speech.wav');
  act(() => view.unmount());
  await act(async () => { view = TestRenderer.create(screen()); });
  expect(view.root.findByType(AudioPlayback).props.uri).toBe('file:///private-speech.wav');
  expect(downloadNarration).toHaveBeenCalledTimes(1);
  expect(saveNarration).toHaveBeenCalledTimes(1);
  expect(readNarrationProgress).not.toHaveBeenCalled();
  cache.clear();
});

it('shows a ready player immediately without waiting for the progress completion animation', async () => {
  jest.useFakeTimers();
  let finish!: (bytes: Uint8Array) => void;
  (downloadNarration as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish=resolve; }));
  await render();
  await act(async () => jest.advanceTimersByTime(200));
  expect(view.root.findByType(TaskProgress)).toBeDefined();
  await act(async () => finish(new Uint8Array(50)));
  act(() => view.root.findByType(AudioPlayback).props.onReady());
  const player=view.root.findByProps({testID:'narration-player'});
  expect(player.props['aria-hidden']).toBe(false);
  expect(StyleSheet.flatten(player.props.style)?.display).not.toBe('none');
  expect(view.root.findAllByProps({testID:'narration-preparation'})).toHaveLength(0);
});

it('uses the catalog audio loader under the lesson cache provider and keeps an honest device fallback', async () => {
  await saveNarrationVoice('vi-VN-NamMinhNeural');
  const loader = jest.fn().mockRejectedValue(Object.assign(new Error('provider unavailable'), { response: { status: 503 } }));
  try {
    await act(async () => { view = TestRenderer.create(
      <NarrationCacheContext.Provider value={createNarrationCache()}>
        <LessonNarration scope="rice-review" source={source} paragraphs={paragraphs} audioLoader={loader} audioLoaderOverridesCache />
      </NarrationCacheContext.Provider>); });
    expect(loader).toHaveBeenCalledWith('vi-VN-NamMinhNeural', expect.any(AbortSignal));
    expect(downloadNarration).not.toHaveBeenCalled();
    expect(text()).toContain('Chưa mở được giọng đọc');
    expect(text()).not.toContain('Đang dùng giọng Việt dự phòng.');
    await act(async () => button('Giọng nữ').props.onPress());
    expect(loader).toHaveBeenLastCalledWith('vi-VN-HoaiMyNeural', expect.any(AbortSignal));
    await act(async () => button('Dùng giọng đọc trên thiết bị').props.onPress());
    expect(view.root.findByType(DeviceNarration).props.paragraphs).toEqual(paragraphs);
    expect(loader).toHaveBeenCalledTimes(2);
  } finally { await saveNarrationVoice('vi-VN-NamMinhNeural'); }
});
