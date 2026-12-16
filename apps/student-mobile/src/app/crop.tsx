import { STUDENT_WEB } from '../constants/studentWebDesign';
import { isCompactStudentWeb, isDesktopStudentWeb, isWideDesktopStudentWeb } from '../components/ui/useIsCompactStudentWeb';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { View, Text, StyleSheet, Image, Alert, Platform, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import type { ViewInstance, ViewProps, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useDerivedValue, useAnimatedReaction, useAnimatedStyle, runOnJS, SharedValue } from 'react-native-reanimated';
import { FONTS, COLORS } from '../constants/theme';
import { AppHeader } from '../components/ui/AppHeader';
import { RecoveryNotice } from '../components/ui/RecoveryNotice';
import { AppButton } from '../components/ui/AppButton';
import { ActivityRail } from '../components/ui/ActivityRail';
import { ImageDraft, recognitionDraftStore, resolveFlowDomain } from '../features/recognition/state/recognitionDraftStore';
import { normalizeLocalFileUri, resolveSafeCropImage } from '../features/recognition/image/imagePipeline';
import { Rect, CropHandle, MIN_CROP_SIZE, calculateDrag, calculateResize, cropHandlePoint, closestCropHandle, focusCropViewport, fromRelativeCropRect, projectCropRect, relativeCropRect } from '../utils/cropGeometry';
import { exportCropImage, normalizeRotation, rotatedFrame } from '../utils/cropRotation';
import { imageDraftPersistence } from '../features/recognition/state/imageDraftPersistence';
import { DraftImagePicker } from '../features/recognition/components/DraftImagePicker';

const CORNERS = ['tl', 'tr', 'bl', 'br'] as const;
const EDGES = ['top', 'right', 'bottom', 'left'] as const;
const HANDLE_LABELS = { tl: 'góc trên trái', tr: 'góc trên phải', bl: 'góc dưới trái', br: 'góc dưới phải', top: 'cạnh trên', right: 'cạnh phải', bottom: 'cạnh dưới', left: 'cạnh trái' };
const FULL_IMAGE = { x: 0, y: 0, w: 1, h: 1 };
const DESKTOP_INITIAL_SELECTION = { x: 0.05, y: 0.05, w: 0.90, h: 0.78 };
type Edge = typeof EDGES[number];

const webRulerStyles = `
  [data-crop-edge]:focus { outline: none; }
  [data-crop-edge]:focus-visible > div { box-shadow: 0 0 0 2px #10121D, 0 0 0 4px white; }
  @media (forced-colors: active) {
    [data-crop-edge]:focus-visible > div { outline: 2px solid Highlight; }
  }
  .student-crop-ruler { position: relative; border-radius: 4px; }
  .student-crop-ruler:focus-within { outline: 2px solid ${COLORS.primaryDark}; outline-offset: 4px; }
  .student-crop-ruler input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; appearance: none; }
  .student-crop-ruler input::-webkit-slider-thumb { appearance: none; width: 2px; height: 24px; }
  .student-crop-ruler input::-moz-range-thumb { width: 2px; height: 24px; border: 0; }
  .student-crop-ruler input:disabled { cursor: default; }
  @media (forced-colors: active) {
    .student-crop-ruler:focus-within { outline-color: Highlight; }
    .student-crop-ruler input { opacity: 1; appearance: auto; }
  }
`;

function RulerMarks({ marker }: { marker: ReturnType<typeof useAnimatedStyle<ViewStyle>> }) {
  return <>
    <View pointerEvents="none" style={styles.ticks}>{Array.from({ length: 31 }, (_, i) => <View key={i} style={[styles.tick, i % 5 === 0 && styles.majorTick]} />)}</View>
    <View pointerEvents="none" style={styles.degreeLabels}>{[-45, -30, -15, 0, 15, 30, 45].map(n => <Text key={n} style={styles.degreeText}>{n}°</Text>)}</View>
    <Animated.View pointerEvents="none" style={[styles.angleMarker, marker]}><View style={styles.markerDot} /></Animated.View>
  </>;
}

/** The ruler and image move on the UI thread; no image export during interaction. */
function StraightenRuler({ angle, disabled, onChange }: { angle: SharedValue<number>; disabled: boolean; onChange?: (angle: number) => void }) {
  const width = useSharedValue(1);
  const [label, setLabel] = useState(0);
  useAnimatedReaction(() => Math.round(angle.get() * 10) / 10, value => runOnJS(setLabel)(value));
  const update = (x: number) => {
    'worklet';
    angle.set(Math.round((Math.max(0, Math.min(1, x / width.get())) * 90 - 45) * 10) / 10);
  };
  const pan = Gesture.Pan().enabled(!disabled).minDistance(0).onBegin(e => update(e.x)).onUpdate(e => update(e.x));
  const marker = useAnimatedStyle<ViewStyle>(() => ({ left: `${(angle.get() + 45) / 90 * 100}%` }));
  return <View style={styles.rulerBlock}>
    <View style={styles.rulerHeading}><Text style={styles.controlTitle}>Căn thẳng</Text>
      <Text style={styles.angleLabel}>{label > 0 ? '+' : ''}{label.toFixed(1).replace('.', ',')}°</Text></View>
    {Platform.OS === 'web' ? <div className="student-crop-ruler" style={{ minHeight: 44, marginTop: 4 }}>
      <style>{webRulerStyles}</style>
      <div aria-hidden="true"><RulerMarks marker={marker} /></div>
      <input type="range" min={-45} max={45} step={0.1} value={label}
        aria-label="Góc căn thẳng ảnh" aria-valuetext={`${label.toFixed(1).replace('.', ',')} độ`} disabled={disabled}
        onChange={event => { const value = event.currentTarget.valueAsNumber; onChange?.(value); angle.set(value); }} />
    </div>
    : <GestureDetector gesture={pan}><Animated.View style={styles.ruler} onLayout={e => { width.set(e.nativeEvent.layout.width); }}
      accessible accessibilityRole="adjustable" accessibilityLabel="Góc căn thẳng ảnh"
      accessibilityValue={{ min: -45, max: 45, now: label, text: `${label} độ` }}
      accessibilityState={{ disabled }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => { if (!disabled) angle.set(Math.max(-45, Math.min(45, angle.get() + (e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)))); }}>
      <RulerMarks marker={marker} />
    </Animated.View></GestureDetector>}
  </View>;
}

export default function CropScreen() {
  const params = useLocalSearchParams<{ uri?: string; retrySubmissionId?: string; originalImageUri?: string }>();
  const draft = useSyncExternalStore(recognitionDraftStore.subscribe, recognitionDraftStore.getSnapshot, recognitionDraftStore.getSnapshot);
  const one = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;
  const original = one(params.originalImageUri) || draft?.originalImageUri || draft?.originalUri || draft?.sourceImageUri || draft?.rawUri || one(params.uri) || '';
  const source = Platform.OS === 'web' && !draft?.privacyConfirmed ? '' : draft?.privacyImageUri || original;
  return <CropEditor key={`${source}:${draft?.imageSessionId}`} draft={draft} source={source} original={original}
    retrySubmissionId={draft?.retrySubmissionId || one(params.retrySubmissionId)} />;
}

function CropEditor({ draft, source, original, retrySubmissionId }: { draft: ImageDraft | null; source: string; original: string; retrySubmissionId?: string }) {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const webWorkspace = Platform.OS === 'web' && !isCompactStudentWeb(width);
  const previewGutter = Platform.OS === 'web' && isCompactStudentWeb(width) ? 26 : 0;
  const desktop = isWideDesktopStudentWeb(width);
  const landscape = desktop || (width > height && height < 550 && (Platform.OS !== 'web' || width >= 680));
  const [image, setImage] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [cropFailed, setCropFailed] = useState(false);
  const [processing, setProcessing] = useState(false);
  const recovery = useSyncExternalStore(imageDraftPersistence.subscribe, imageDraftPersistence.getSnapshot, imageDraftPersistence.getSnapshot);
  const mounted = useRef(true), lock = useRef(false);
  const canvasRef = useRef<ViewInstance>(null);
  const viewport = useSharedValue({ w: 0, h: 0 });
  const size = useSharedValue({ w: 0, h: 0 });
  const fine = useSharedValue(draft?.cropEdit?.fine ?? 0), turns = useSharedValue(draft?.cropEdit?.turns ?? 0);
  // A tutor photo can contain both the problem and handwritten work at the bottom.
  const initialSelection = isDesktopStudentWeb(width) && draft?.mode !== 'MATH_TUTOR'
    ? DESKTOP_INITIAL_SELECTION : FULL_IMAGE;
  const remembered = useSharedValue(draft?.cropEdit?.selection ?? initialSelection);
  const crop = useSharedValue<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  // View-only focus is frozen while a finger moves a handle. Export never
  // reads the projected rectangle, so zooming cannot change the saved pixels.
  const focus = useSharedValue<Rect | null>(null);
  const gestureZoom = useSharedValue(1);
  const pointerStart = useSharedValue<{ x: number; y: number } | null>(null);
  const start = useSharedValue<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  const dragHandle = useSharedValue<CropHandle | null>(null);
  const totalAngle = useDerivedValue(() => normalizeRotation(turns.get() * 90 + fine.get()));
  const frame = useDerivedValue(() => {
    const { w, h } = viewport.get();
    const inner = rotatedFrame(size.get().w, size.get().h, totalAngle.get(),
      Math.max(0, w - 2 * previewGutter), Math.max(0, h - 2 * previewGutter));
    return { ...inner, x: inner.x + previewGutter, y: inner.y + previewGutter };
  });
  const disabled = !image || loadError || processing;

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    void (async () => {
      try {
        // A failed masked image must never fall back to an unmasked photo.
        const result = await resolveSafeCropImage(source, draft?.isMasked || source === draft?.privacyImageUri ? [] : [original]);
        if (!result.finalUri) throw new Error('Missing photo');
        const dimensions = await new Promise<{ w: number; h: number }>((resolve, reject) => Image.getSize(result.finalUri!, (w, h) => resolve({ w, h }), reject));
        if (cancelled) return;
        size.set(dimensions);
        setImage({ uri: result.finalUri, width: dimensions.w, height: dimensions.h });
      } catch { if (!cancelled) setLoadError(true); }
    })();
    return () => { cancelled = true; mounted.current = false; };
  }, [source, original, draft?.isMasked, draft?.privacyImageUri, size]);

  // Preserve the selection's relative position while rotating or relaying out.
  useAnimatedReaction(() => frame.get(), (next, previous) => {
    if (!next.w || !next.h || !size.get().w) return;
    const selection = previous?.w && previous?.h && crop.get().w
      ? relativeCropRect(crop.get(), previous) : remembered.get();
    crop.set(fromRelativeCropRect(selection, next));
  });
  const cropViewport = useDerivedValue(() => {
    const region = focus.get(), f = frame.get();
    return focusCropViewport(region ? fromRelativeCropRect(region, f) : null, viewport.get());
  });
  const displayedCrop = useDerivedValue(() => projectCropRect(crop.get(), cropViewport.get()));
  const imageStyle = useAnimatedStyle(() => {
    const base = frame.get().scale, view = cropViewport.get();
    const w = size.get().w * base, h = size.get().h * base;
    const displayed = projectCropRect({
      x: (viewport.get().w - w) / 2, y: (viewport.get().h - h) / 2, w, h,
    }, view);
    return { position: 'absolute', width: displayed.w, height: displayed.h,
      left: displayed.x, top: displayed.y, transform: [{ rotate: `${totalAngle.get()}deg` }] };
  });
  const cropStyle = useAnimatedStyle(() => ({
    left: displayedCrop.get().x, top: displayedCrop.get().y, width: displayedCrop.get().w, height: displayedCrop.get().h,
  }));
  const gridStyle = useAnimatedStyle(() => ({ opacity: Math.min(displayedCrop.get().w, displayedCrop.get().h) >= 48 ? 1 : 0 }));
  const cornerStyle = useAnimatedStyle(() => ({ width: Math.min(22, Math.max(4, displayedCrop.get().w / 2)), height: Math.min(22, Math.max(4, displayedCrop.get().h / 2)) }));
  const topShade = useAnimatedStyle(() => ({ top: 0, left: 0, width: viewport.get().w, height: Math.max(0, displayedCrop.get().y) }));
  const bottomShade = useAnimatedStyle(() => ({ top: displayedCrop.get().y + displayedCrop.get().h, left: 0, width: viewport.get().w, height: Math.max(0, viewport.get().h - displayedCrop.get().y - displayedCrop.get().h) }));
  const leftShade = useAnimatedStyle(() => ({ left: 0, top: displayedCrop.get().y, width: Math.max(0, displayedCrop.get().x), height: displayedCrop.get().h }));
  const rightShade = useAnimatedStyle(() => ({ left: displayedCrop.get().x + displayedCrop.get().w, top: displayedCrop.get().y, width: Math.max(0, viewport.get().w - displayedCrop.get().x - displayedCrop.get().w), height: displayedCrop.get().h }));
  const remember = useCallback((rotation: { turns?: number; fine?: number } = {}, selection?: Rect) => {
    if (Platform.OS !== 'web' || !draft) return;
    const f = frame.get(), c = crop.get();
    if (!f.w || !f.h || !c.w || !c.h) return;
    const edit = { turns: rotation.turns ?? turns.get(), fine: rotation.fine ?? fine.get(), selection: selection || {
      x: Math.max(0, (c.x - f.x) / f.w), y: Math.max(0, (c.y - f.y) / f.h),
      w: Math.min(1, c.w / f.w), h: Math.min(1, c.h / f.h),
    } };
    remembered.set(edit.selection);
    recognitionDraftStore.updateDraft({ cropEdit: edit });
    imageDraftPersistence.saveCrop(draft, edit);
  }, [crop, draft, fine, frame, remembered, turns]);
  const updateGesture = (x: number, y: number) => {
    'worklet';
    const origin = pointerStart.get();
    if (!origin) return;
    const f = frame.get();
    const bounds = { minX: f.x, minY: f.y, maxX: f.x + f.w, maxY: f.y + f.h };
    const handle = dragHandle.get();
    const dx = (x - origin.x) / gestureZoom.get(), dy = (y - origin.y) / gestureZoom.get();
    crop.set(handle ? calculateResize(handle, dx, dy, start.get(), bounds)
      : calculateDrag(dx, dy, start.get(), bounds));
  };
  const gesture = (handle: CropHandle | null = null) => Gesture.Pan().enabled(Platform.OS !== 'web' && !disabled).maxPointers(1).minDistance(1)
    .onTouchesDown(e => {
      const touch = e.changedTouches[0];
      if (touch && e.numberOfTouches === 1) pointerStart.set({ x: touch.absoluteX, y: touch.absoluteY });
    })
    .onBegin(e => {
      const box = crop.get();
      gestureZoom.set(cropViewport.get().zoom);
      start.set({ ...box });
      if (!pointerStart.get()) pointerStart.set({ x: e.absoluteX, y: e.absoluteY });
      if (handle) {
        const point = cropHandlePoint(handle, box);
        dragHandle.set(closestCropHandle(point.x + (e.x - 24) / gestureZoom.get(), point.y + (e.y - 24) / gestureZoom.get(), box));
      } else dragHandle.set(null);
    })
    .onUpdate(e => {
      // Capture the pointer-down origin before activation. Subsequent gesture
      // coordinates are independent of the moving handle's screen position.
      updateGesture(e.absoluteX, e.absoluteY);
    })
    .onEnd((event, success) => {
      if (!success) return;
      updateGesture(event.absoluteX, event.absoluteY);
      const f = frame.get();
      if (f.w && f.h && crop.get().w && crop.get().h) focus.set(relativeCropRect(crop.get(), f));
      if (Platform.OS === 'web') runOnJS(remember)();
    })
    .onFinalize(() => pointerStart.set(null));
  // Web uses client coordinates and the actual CSS-scaled canvas. Native
  // Gesture Handler coordinates are kept separate; desktop workspace zoom
  // can otherwise shift the selected pixel away from the mouse pointer.
  useEffect(() => {
    if (Platform.OS !== 'web' || disabled) return;
    const canvas = canvasRef.current as unknown as HTMLElement | null;
    if (!canvas) return;
    let pointer: { id: number; x: number; y: number; scaleX: number; scaleY: number;
      handle: CropHandle | null; initial: Rect; moved: boolean } | null = null;
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || pointer) return;
      const hit = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-crop-target]');
      if (!hit || !canvas.contains(hit)) return;
      const rect = canvas.getBoundingClientRect(), dimensions = viewport.get();
      const initial = crop.get(), view = cropViewport.get();
      if (!rect.width || !rect.height || !initial.w || !initial.h) return;
      // Chrome can select the grip on one drag, then start a native drag
      // and cancel the next pointer stream. Keep keyboard focus without scrolling.
      event.preventDefault();
      if (hit.tabIndex >= 0) hit.focus({ preventScroll: true });
      const scaleX = dimensions.w / rect.width, scaleY = dimensions.h / rect.height;
      const handle = hit.dataset.cropTarget === 'move' ? null : closestCropHandle(
        ((event.clientX - rect.left) * scaleX - view.offsetX) / view.zoom,
        ((event.clientY - rect.top) * scaleY - view.offsetY) / view.zoom, initial);
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY,
        scaleX: scaleX / view.zoom, scaleY: scaleY / view.zoom, handle, initial, moved: false };
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      if (!pointer.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      pointer.moved = true;
      const f = frame.get(), bounds = { minX: f.x, minY: f.y, maxX: f.x + f.w, maxY: f.y + f.h };
      crop.set(pointer.handle
        ? calculateResize(pointer.handle, dx * pointer.scaleX, dy * pointer.scaleY, pointer.initial, bounds)
        : calculateDrag(dx * pointer.scaleX, dy * pointer.scaleY, pointer.initial, bounds));
    };
    const finish = (event: PointerEvent) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      if (event.type === 'pointercancel' || event.type === 'lostpointercapture') {
        crop.set(pointer.initial);
        pointer = null;
        return;
      }
      move(event);
      const moved = pointer.moved;
      pointer = null;
      if (moved) {
        const f = frame.get();
        if (f.w && f.h && crop.get().w && crop.get().h) focus.set(relativeCropRect(crop.get(), f));
        remember();
      }
    };
    const blockNativeDrag = (event: DragEvent) => event.preventDefault();
    const previousTouchAction = canvas.style.touchAction;
    const previousUserSelect = canvas.style.userSelect;
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';
    canvas.addEventListener('dragstart', blockNativeDrag);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
    canvas.addEventListener('lostpointercapture', finish);
    return () => {
      canvas.style.touchAction = previousTouchAction;
      canvas.style.userSelect = previousUserSelect;
      canvas.removeEventListener('dragstart', blockNativeDrag);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', finish);
      canvas.removeEventListener('pointercancel', finish);
      canvas.removeEventListener('lostpointercapture', finish);
      if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    };
  }, [crop, cropViewport, disabled, focus, frame, remember, viewport]);
  const selectImageRegion = (selection: Rect, rotation: { turns?: number; fine?: number } = {}) => {
    const f = frame.get();
    focus.set(null);
    crop.set(fromRelativeCropRect(selection, f));
    remember(rotation, selection);
  };
  const adjustEdge = (edge: Edge, inward: boolean) => {
    if (disabled) return;
    const f = frame.get(), box = crop.get();
    if (!f.w || !f.h || !box.w || !box.h) return;
    const horizontal = edge === 'left' || edge === 'right';
    const step = (horizontal ? f.w : f.h) * 0.02;
    const amount = inward ? Math.min(step, Math.max(0, (horizontal ? box.w : box.h) - MIN_CROP_SIZE)) : -step;
    const delta = edge === 'left' || edge === 'top' ? amount : -amount;
    crop.set(calculateResize(edge, horizontal ? delta : 0, horizontal ? 0 : delta, box,
      { minX: f.x, minY: f.y, maxX: f.x + f.w, maxY: f.y + f.h }));
    focus.set(relativeCropRect(crop.get(), f));
    remember();
  };
  const edgeKeyboardProps = (edge: Edge): Pick<ViewProps, 'tabIndex' | 'onKeyDown'> & { dataSet: { cropEdge: Edge; cropTarget: Edge } } => ({
    tabIndex: disabled ? -1 : 0,
    dataSet: { cropEdge: edge, cropTarget: edge },
    onKeyDown: event => {
      const inwardKey = { top: 'ArrowDown', right: 'ArrowLeft', bottom: 'ArrowUp', left: 'ArrowRight' }[edge];
      const outwardKey = { top: 'ArrowUp', right: 'ArrowRight', bottom: 'ArrowDown', left: 'ArrowLeft' }[edge];
      const key = event.nativeEvent.key;
      if (key !== inwardKey && key !== outwardKey) return;
      event.preventDefault();
      adjustEdge(edge, key === inwardKey);
    },
  });
  const reset = () => { selectImageRegion(FULL_IMAGE, { turns: 0, fine: 0 }); turns.set(0); fine.set(0); };
  const done = async () => {
    if (disabled || lock.current || !image) return;
    const f = frame.get(), c = crop.get();
    if (!f.w || !f.h || !c.w || !c.h) return;
    lock.current = true; setProcessing(true); setCropFailed(false);
    try {
      const result = await exportCropImage(image.uri, totalAngle.get(), {
        ...relativeCropRect(c, f),
      });
      if (!mounted.current || recognitionDraftStore.getDraft()?.imageSessionId !== draft?.imageSessionId) {
        imageDraftPersistence.releaseUrl(result.uri); return;
      }
      recognitionDraftStore.updateDraft({ croppedImageUri: normalizeLocalFileUri(result.uri), uri: normalizeLocalFileUri(result.uri), width: result.width, height: result.height,
        arithmeticSubmissionId: undefined, processingStarted: false, recoveredAfterReload: false });
      const mode = resolveFlowDomain(null, draft?.mode);
      const path = mode === 'MATH_TUTOR' ? '/learning/math-guide' : mode === 'ARITHMETIC' ? '/preview' : mode === 'OCR_PILOT' ? '/recognition/line-crop' : '/recognition/multiline-review';
      const saved = recognitionDraftStore.getDraft();
      if (saved) await imageDraftPersistence.confirm(saved, path);
      if (!mounted.current || recognitionDraftStore.getDraft()?.imageSessionId !== draft?.imageSessionId) return;
      const params = Platform.OS === 'web' && mode === 'MATH_TUTOR'
        ? { guidePhotoId: saved?.imageSessionId, guideEntryId: String(Date.now()) } : { retrySubmissionId, originalImageUri: original };
      router.push({ pathname: path as any, params });
    } catch {
      if (mounted.current) {
        if (Platform.OS === 'web') setCropFailed(true);
        else Alert.alert('Chưa cắt được ảnh', 'Ảnh của em vẫn được giữ. Em chọn vùng lớn hơn hoặc thử lại nhé.');
      }
    } finally { lock.current = false; if (mounted.current) setProcessing(false); }
  };

  const editor = <View style={[styles.body, landscape && styles.landscape, desktop && styles.desktopEditor]}>
    {cropFailed && <RecoveryNotice dialog title="Chưa cắt được ảnh"
      message="Ảnh của em vẫn được giữ. Em thử lại hoặc chỉnh vùng cắt."
      actions={[
        { label: 'Thử cắt lại', onPress: () => void done() },
        { label: 'Chỉnh vùng cắt', onPress: () => setCropFailed(false) },
      ]} />}
      <View ref={canvasRef} testID="crop-canvas" style={[styles.canvas, Platform.OS === 'web' && styles.webCanvas, desktop && styles.desktopCanvas]} onLayout={e => { viewport.set({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }); }}>
        {image ? <Animated.Image source={{ uri: image.uri }} style={imageStyle} resizeMode="stretch" onError={() => setLoadError(true)} accessibilityLabel="Ảnh bài tập đang căn chỉnh" /> : null}
        {image && !loadError ? <>
          {[topShade, bottomShade, leftShade, rightShade].map((shade, i) => <Animated.View key={i} pointerEvents="none" style={[styles.shade, shade]} />)}
          <Animated.View style={[styles.crop, cropStyle]}>
            <GestureDetector gesture={gesture()}><Animated.View style={StyleSheet.absoluteFill}
              {...(Platform.OS === 'web' ? { dataSet: { cropTarget: 'move' } } : {})} /></GestureDetector>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, gridStyle]}>
              {[33.33, 66.67].map(n => <React.Fragment key={n}><View style={[styles.horizontal, { top: `${n}%` }]} /><View style={[styles.vertical, { left: `${n}%` }]} /></React.Fragment>)}
            </Animated.View>
            {EDGES.map(edge => <GestureDetector key={edge} gesture={gesture(edge)}>
              <Animated.View accessibilityLabel={`Kéo ${HANDLE_LABELS[edge]}`} style={[styles.handle, styles[`${edge}Handle`]]}
                {...(Platform.OS === 'web' ? edgeKeyboardProps(edge) : undefined)}>
                <View pointerEvents="none" style={edge === 'top' || edge === 'bottom' ? styles.horizontalGrip : styles.verticalGrip} />
              </Animated.View>
            </GestureDetector>)}
            {CORNERS.map(corner => <GestureDetector key={corner} gesture={gesture(corner)}>
              <Animated.View accessibilityLabel={`Kéo ${HANDLE_LABELS[corner]}`} style={[styles.handle, styles[corner]]}
                {...(Platform.OS === 'web' ? { dataSet: { cropTarget: corner } } : {})}><Animated.View pointerEvents="none" style={[styles.corner, styles[`${corner}Visual`], cornerStyle]} /></Animated.View>
            </GestureDetector>)}
          </Animated.View>
        </> : null}
        {!image && !loadError ? <View style={styles.loading}><ActivityRail label="Đang mở ảnh" /></View> : null}
        {loadError ? <View style={styles.loading}><Ionicons name="image-outline" size={40} color="white" />{Platform.OS === 'web' ? <DraftImagePicker showReason dialogTitle="Chưa mở được ảnh để cắt" /> : <Text style={styles.lightText}>Chưa mở được ảnh bài tập</Text>}</View> : null}
      </View>
      <View testID="crop-tools" style={[styles.footer, landscape && styles.landscapeFooter, desktop && styles.desktopFooter]}>
        <View style={[styles.controls, desktop && styles.desktopControls]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Xoay ảnh 90 độ" disabled={disabled} onPress={() => { const next = (turns.get() + 1) % 4; remember({ turns: next }); turns.set(next); }} style={({ pressed }) => [styles.rotateButton, pressed && styles.pressed, disabled && styles.disabled]}>
            <Ionicons name="refresh-outline" size={24} color={COLORS.primaryDark} /><Text style={styles.rotateLabel}>Xoay 90°</Text>
          </Pressable>
          <StraightenRuler angle={fine} disabled={disabled} onChange={value => remember({ fine: value })} />
        </View>
        <View style={styles.secondaryRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Đặt lại ảnh và khung cắt" disabled={disabled} style={styles.secondary} onPress={reset}><Ionicons name="refresh" size={17} color={COLORS.primaryDark} /><Text style={styles.secondaryText}>Đặt lại</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Thu nhỏ, giữ vùng cắt" disabled={disabled} style={styles.secondary} onPress={() => focus.set(null)}><Ionicons name="contract" size={17} color={COLORS.primaryDark} /><Text style={styles.secondaryText}>Thu nhỏ</Text></Pressable>
          {Platform.OS !== 'web' && <Pressable accessibilityRole="button" accessibilityLabel="Dùng toàn ảnh" disabled={disabled} style={styles.secondary} onPress={() => selectImageRegion(FULL_IMAGE)}><Ionicons name="expand" size={17} color={COLORS.primaryDark} /><Text style={styles.secondaryText}>Toàn ảnh</Text></Pressable>}
        </View>
        {Platform.OS === 'web' && recovery.issue === 'unavailable' && image
          ? <Text role="alert">Chưa lưu được ảnh trên thiết bị. Em vẫn có thể làm tiếp; tải lại trang có thể làm mất ảnh.</Text> : null}
        <AppButton title="Dùng ảnh này" loadingTitle="Đang lưu ảnh…" accessibilityLabel="Xác nhận cắt ảnh" onPress={done} disabled={disabled} loading={processing} />
      </View>
    </View>;
  return <GestureHandlerRootView style={styles.screen}><SafeAreaView style={[styles.screen, webWorkspace && styles.workspaceInsets]} edges={['top', 'bottom']}>
    <AppHeader title="Cắt & căn thẳng" showBack inWebWorkspace={webWorkspace} backFallback={Platform.OS === 'web' && draft?.privacyConfirmed ? '/privacy' : undefined} />
    <View style={styles.tip}><Ionicons name="crop-outline" size={18} color={COLORS.primaryDark} /><Text style={styles.tipText}>{Platform.OS === 'web'
      ? 'Kéo cạnh hoặc góc để cắt, thả tay để phóng vùng đã chọn. Có thể dùng Tab để chọn cạnh, rồi nhấn phím mũi tên. Kéo thước chia độ để căn thẳng.'
      : 'Kéo cạnh hoặc góc để cắt, thả tay để phóng vùng đã chọn. Kéo thước chia độ để căn thẳng.'}</Text></View>
    {Platform.OS === 'web' ? <ScrollView contentContainerStyle={styles.webEditor}>{editor}</ScrollView> : editor}
  </SafeAreaView></GestureHandlerRootView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background }, body: { flex: 1 }, landscape: { flexDirection: 'row' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: COLORS.surfaceSubdued },
  tipText: { flex: 1, color: COLORS.textPrimary, fontFamily: FONTS.semiBold, fontSize: 13, lineHeight: 18 },
  canvas: { flex: 1, overflow: 'hidden', backgroundColor: '#10121D' },
  webEditor: { flexGrow: 1 }, webCanvas: { minHeight: 200 },
  workspaceInsets: { paddingHorizontal: STUDENT_WEB.pageGutter },
  desktopEditor: { paddingVertical: 16, gap: 16 },
  desktopCanvas: { minHeight: 440, minWidth: 0, borderRadius: 18 },
  desktopFooter: { width: 324, justifyContent: 'flex-start', borderRadius: 18, padding: 16, gap: 12 },
  desktopControls: { gap: 10 },
  shade: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.58)' },
  crop: { position: 'absolute', borderWidth: 1.5, borderColor: '#FFFFFF' },
  horizontal: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.35)' },
  vertical: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.35)' },
  handle: { position: 'absolute', width: 48, height: 48, zIndex: 10 },
  topHandle: { left: '50%', top: -24, transform: [{ translateX: -24 }] },
  bottomHandle: { left: '50%', bottom: -24, transform: [{ translateX: -24 }] },
  leftHandle: { left: -24, top: '50%', transform: [{ translateY: -24 }] },
  rightHandle: { right: -24, top: '50%', transform: [{ translateY: -24 }] },
  horizontalGrip: { position: 'absolute', width: 24, height: 4, top: 22, left: 12, borderRadius: 2, backgroundColor: '#FFF' },
  verticalGrip: { position: 'absolute', width: 4, height: 24, top: 12, left: 22, borderRadius: 2, backgroundColor: '#FFF' },
  corner: { position: 'absolute', width: 22, height: 22, borderColor: '#FFFFFF' },
  tl: { left: -24, top: -24 }, tr: { right: -24, top: -24 }, bl: { left: -24, bottom: -24 }, br: { right: -24, bottom: -24 },
  tlVisual: { top: 20, left: 20, borderTopWidth: 4, borderLeftWidth: 4 }, trVisual: { top: 20, right: 20, borderTopWidth: 4, borderRightWidth: 4 },
  blVisual: { bottom: 20, left: 20, borderBottomWidth: 4, borderLeftWidth: 4 }, brVisual: { bottom: 20, right: 20, borderBottomWidth: 4, borderRightWidth: 4 },
  loading: { ...StyleSheet.absoluteFill as object, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 24 },
  lightText: { color: '#FFF', fontFamily: FONTS.bold, fontSize: 17 },
  footer: { paddingHorizontal: 20, paddingVertical: 14, gap: 8, backgroundColor: COLORS.surface }, landscapeFooter: { width: 320, justifyContent: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  rotateButton: { width: 64, minHeight: 64, borderRadius: 18, backgroundColor: COLORS.surfaceSubdued, alignItems: 'center', justifyContent: 'center', gap: 3 },
  rotateLabel: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.primaryDark }, pressed: { opacity: 0.65 }, disabled: { opacity: 0.4 },
  rulerBlock: { flex: 1, paddingHorizontal: 8 }, rulerHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  controlTitle: { color: COLORS.textPrimary, fontFamily: FONTS.bold, fontSize: 13 }, angleLabel: { color: COLORS.primaryDark, fontFamily: FONTS.extraBold, fontSize: 16 },
  ruler: { height: 60, marginTop: 4 }, ticks: { height: 26, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  tick: { width: 1, height: 12, backgroundColor: '#B6AEC9' }, majorTick: { height: 22, width: 2, backgroundColor: '#8F839F' },
  degreeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }, degreeText: { color: COLORS.textSecondary, fontFamily: FONTS.semiBold, fontSize: 10 },
  angleMarker: { position: 'absolute', top: 0, height: 31, width: 3, backgroundColor: COLORS.primary, transform: [{ translateX: -1.5 }] },
  markerDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.primary, marginLeft: -3, marginTop: -3 },
  secondaryRow: { flexDirection: 'row', justifyContent: 'space-between' }, secondary: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14 },
  secondaryText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primaryDark },
});
