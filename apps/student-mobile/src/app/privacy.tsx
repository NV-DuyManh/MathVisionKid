/* eslint-disable react-hooks/immutability, react-hooks/purity, react-hooks/exhaustive-deps */
import React, { useState, useRef, useEffect, useSyncExternalStore } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Platform, useWindowDimensions } from 'react-native';
import { ActivityRail } from '../components/ui/ActivityRail';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import ViewShot from 'react-native-view-shot';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  runOnJS,
} from 'react-native-reanimated';
import { FONTS, COLORS, SIZES, SHADOWS, IS_STUDENT_WEB, WEB_DESIGN } from '../constants/theme';
import { STUDENT_WEB } from '../constants/studentWebDesign';
import { isCompactStudentWeb } from '../components/ui/useIsCompactStudentWeb';
import { AppHeader } from '../components/ui/AppHeader';
import { AppButton } from '../components/ui/AppButton';
import { RecoveryNotice } from '../components/ui/RecoveryNotice';
import { Ionicons } from '@expo/vector-icons';
import { recognitionDraftStore, resolveFlowDomain, logFlowDomain } from '../features/recognition/state/recognitionDraftStore';
import { ensureFileUri, logStageDiagnostic, inspectReadableImage } from '../features/recognition/image/imagePipeline';
import { usePrivacyImage } from '../features/recognition/image/usePrivacyImage';
import { rasterizePrivacyMasks } from '../features/recognition/image/rasterizePrivacyMasks';
import { imageDraftPersistence } from '../features/recognition/state/imageDraftPersistence';
import { DraftImagePicker } from '../features/recognition/components/DraftImagePicker';
import {
  calculateMaskMove,
  calculateMaskResizeBR,
  calculateMaskDraw,
  isPointInsideMask,
  isPointInsideResizeHandle,
  MIN_MASK_SIZE,
  MaskRect,
} from '../utils/privacyGeometry';

interface Mask {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export default function PrivacyGateScreen() {
  const params = useLocalSearchParams<{ uri?: string; retrySubmissionId?: string }>();
  const draft = useSyncExternalStore(recognitionDraftStore.subscribe, recognitionDraftStore.getSnapshot, recognitionDraftStore.getSnapshot);

  const recovery = useSyncExternalStore(imageDraftPersistence.subscribe, imageDraftPersistence.getSnapshot, imageDraftPersistence.getSnapshot);
  const approvedOnWeb = Platform.OS === 'web' && draft?.privacyConfirmed;
  const rawUri = approvedOnWeb ? draft.privacyImageUri
    : draft?.sourceImageUri || draft?.uri || (Array.isArray(params.uri) ? params.uri[0] : params.uri);
  const activeUri = rawUri ? ensureFileUri(rawUri) : '';
  const retrySubmissionId = draft?.retrySubmissionId || (Array.isArray(params.retrySubmissionId) ? params.retrySubmissionId[0] : params.retrySubmissionId);

  if (Platform.OS === 'web' && !activeUri && recovery.returnMode) {
    return <Redirect href={{ pathname: '/camera', params: { mode: recovery.returnMode } }} />;
  }
  return <PrivacyEditor key={`${draft?.imageSessionId || draft?.createdAt || ''}:${activeUri}`} activeUri={activeUri} draft={draft} retrySubmissionId={retrySubmissionId} />;
}

function PrivacyEditor({ activeUri, draft, retrySubmissionId }: { activeUri: string; draft: ReturnType<typeof recognitionDraftStore.getDraft>; retrySubmissionId?: string }) {
  const router = useRouter();
  const navigation = useNavigation();
  const window = useWindowDimensions();
  const landscape = window.width > window.height && window.height < 550;
  const webWorkspace = IS_STUDENT_WEB && !isCompactStudentWeb(window.width);
  const webColumns = IS_STUDENT_WEB && window.width >= 1000;
  const sidePanel = webColumns || (!IS_STUDENT_WEB && landscape);
  const [masks, setMasks] = useState<Mask[]>([]);
  const [selectedMaskId, setSelectedMaskId] = useState<number | null>(null);
  const [movingMaskId, setMovingMaskId] = useState<number | null>(null);
  const [confirmedAttempt, setConfirmedAttempt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const image = usePrivacyImage(activeUri);
  const { imageLoaded, imageLoadError, sourceSize } = image;
  const viewShotRef = useRef<any>(null);
  const savingRef = useRef<string | null>(null);
  const [savingAttempt, setSavingAttempt] = useState<string | null>(null);
  const saving = savingAttempt === image.imageKey;
  const confirmed = confirmedAttempt === image.imageKey && imageLoaded;
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  // Confirmation belongs to one focus/retry attempt; same-photo masks are preserved.

  const getFittedStyle = () => {
    if (!containerSize.width || !containerSize.height || sourceSize?.uri !== activeUri) {
      return { width: '100%', height: '100%' } as any;
    }
    const containerRatio = containerSize.width / containerSize.height;
    const imageRatio = sourceSize.width / sourceSize.height;
    if (imageRatio > containerRatio) {
      return { width: containerSize.width, height: containerSize.width / imageRatio };
    }
    return { width: containerSize.height * imageRatio, height: containerSize.height };
  };
  const fittedStyle = getFittedStyle();
  const previousFit = useRef<{ width: number; height: number; uri: string } | null>(null);
  useEffect(() => {
    if (typeof fittedStyle.width !== 'number' || typeof fittedStyle.height !== 'number') return;
    const previous = previousFit.current;
    const next = { width: fittedStyle.width, height: fittedStyle.height, uri: activeUri };
    previousFit.current = next;
    if (previous?.uri === activeUri && previous.width > 0 && previous.height > 0 &&
      (previous.width !== next.width || previous.height !== next.height)) {
      setMasks(current => current.map(mask => ({ ...mask,
        x: mask.x * next.width / previous.width, y: mask.y * next.height / previous.height,
        width: mask.width * next.width / previous.width, height: mask.height * next.height / previous.height,
      })));
      return;
    }
    if (Platform.OS !== 'web' || draft?.privacyConfirmed || !draft?.imageSessionId) return;
    if (!previous && draft.privacyMaskDraft?.length) {
      setMasks(draft.privacyMaskDraft.map(mask => ({ ...mask, x: mask.x * next.width, y: mask.y * next.height,
        width: mask.width * next.width, height: mask.height * next.height })));
      return;
    }
    imageDraftPersistence.savePrivacyMasks(draft.imageSessionId, masks.map(mask => ({ ...mask,
      x: mask.x / next.width, y: mask.y / next.height, width: mask.width / next.width, height: mask.height / next.height,
    })));
  }, [activeUri, fittedStyle.width, fittedStyle.height, masks, draft?.privacyConfirmed, draft?.imageSessionId]);

  const effectiveMode = resolveFlowDomain(null, draft?.mode);
  const cameraRoute = { pathname: '/camera' as const, params: { mode: effectiveMode, retrySubmissionId, problemText: draft?.problemText } };

  useEffect(() => {
    logFlowDomain('PRIVACY', effectiveMode);
    if (activeUri) {
      logStageDiagnostic('PRIVACY_INPUT', {
        uri: activeUri,
        width: draft?.width,
        height: draft?.height,
        mimeType: draft?.mimeType,
        source: draft?.source,
        extra: `mode=${effectiveMode}`,
      });
    }
  }, [activeUri, draft?.width, draft?.height, draft?.mimeType, draft?.source, effectiveMode]);

  // =========================================================================
  // Reanimated Shared Values for Native UI-Thread Worklet Gesture Recognition
  // =========================================================================
  const containerW = useSharedValue(0);
  const containerH = useSharedValue(0);

  useEffect(() => {
    const w = typeof fittedStyle.width === 'number' ? fittedStyle.width : containerSize.width;
    const h = typeof fittedStyle.height === 'number' ? fittedStyle.height : containerSize.height;
    containerW.value = w;
    containerH.value = h;
  }, [fittedStyle.width, fittedStyle.height, containerSize.width, containerSize.height]);

  const allMasksShared = useSharedValue<Mask[]>([]);
  useEffect(() => {
    allMasksShared.value = masks;
  }, [masks]);

  // Gesture action mode: 0 = NONE, 1 = MOVE, 2 = RESIZE, 3 = DRAW
  const gestureAction = useSharedValue(0);
  const activeMaskId = useSharedValue<number | null>(null);

  // Active mask rectangle values (driven by worklets at native 60-120Hz for MOVE / RESIZE)
  const activeX = useSharedValue(0);
  const activeY = useSharedValue(0);
  const activeW = useSharedValue(0);
  const activeH = useSharedValue(0);
  const activeOpacity = useSharedValue(0);

  // Dedicated draft mask rectangle values for drawing new masks (100% independent from selection)
  const draftX = useSharedValue(0);
  const draftY = useSharedValue(0);
  const draftW = useSharedValue(0);
  const draftH = useSharedValue(0);
  const draftOpacity = useSharedValue(0);

  // Initial anchors on gesture start
  const initBoxX = useSharedValue(0);
  const initBoxY = useSharedValue(0);
  const initBoxW = useSharedValue(0);
  const initBoxH = useSharedValue(0);

  // Synchronize Reanimated shared values when user selects mask from React UI buttons
  useEffect(() => {
    // Never disrupt an ongoing UI-thread gesture (DRAW, MOVE, RESIZE)
    if (gestureAction.value !== 0) return;

    if (selectedMaskId !== null) {
      const found = masks.find(m => m.id === selectedMaskId);
      if (found) {
        activeMaskId.value = found.id;
        activeX.value = found.x;
        activeY.value = found.y;
        activeW.value = found.width;
        activeH.value = found.height;
        activeOpacity.value = 1;
      }
    } else {
      activeMaskId.value = null;
      activeOpacity.value = 0;
    }
  }, [selectedMaskId, masks]);

  // =========================================================================
  // JS-Thread Commit Callbacks — Executed ONLY via runOnJS on Gesture End
  // (Zero React setState during per-frame movement)
  // =========================================================================
  const commitMaskUpdate = (targetId: number, rect: MaskRect) => {
    setConfirmedAttempt(null);
    setMasks(prev =>
      prev.map(m => (m.id === targetId ? { ...m, ...rect } : m))
    );
    if (IS_STUDENT_WEB) setConfirmedAttempt(null);
  };

  const commitNewMask = (rect: MaskRect) => {
    setConfirmedAttempt(null);
    const newId = Date.now();
    setMasks(prev => [...prev, { id: newId, ...rect }]);
    setSelectedMaskId(newId);
    if (IS_STUDENT_WEB) setConfirmedAttempt(null);
  };

  const commitSelectMask = (id: number) => {
    setSelectedMaskId(id);
  };

  const commitDeselect = () => {
    setSelectedMaskId(null);
  };

  // =========================================================================
  // UI-Thread Worklet Gesture Pipeline via react-native-gesture-handler
  // =========================================================================
  const panGesture = Gesture.Pan()
    .enabled(imageLoaded && !saving)
    .minDistance(0)
    .onStart((e) => {
      'worklet';
      const touchX = e.x;
      const touchY = e.y;
      const cW = containerW.value;
      const cH = containerH.value;

      // 1. Check if touch hit the active selected mask's resize handle (bottom-right 40px zone)
      const currentActiveId = activeMaskId.value;
      if (currentActiveId !== null && activeOpacity.value > 0) {
        const bX = activeX.value;
        const bY = activeY.value;
        const bW = activeW.value;
        const bH = activeH.value;

        if (
          isPointInsideResizeHandle(touchX, touchY, { x: bX, y: bY, width: bW, height: bH }, 40)
        ) {
          gestureAction.value = 2; // RESIZE
          initBoxX.value = bX;
          initBoxY.value = bY;
          initBoxW.value = bW;
          initBoxH.value = bH;
          runOnJS(setMovingMaskId)(currentActiveId);
          return;
        }
      }

      // 2. Check if touch hit any mask (top-to-bottom search in allMasksShared)
      const list = allMasksShared.value;
      let hitMask: Mask | null = null;
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (isPointInsideMask(touchX, touchY, m)) {
          hitMask = m;
          break;
        }
      }

      if (hitMask !== null) {
        gestureAction.value = 1; // MOVE
        activeMaskId.value = hitMask.id;

        initBoxX.value = hitMask.x;
        initBoxY.value = hitMask.y;
        initBoxW.value = hitMask.width;
        initBoxH.value = hitMask.height;

        activeX.value = hitMask.x;
        activeY.value = hitMask.y;
        activeW.value = hitMask.width;
        activeH.value = hitMask.height;
        activeOpacity.value = 1;

        runOnJS(setMovingMaskId)(hitMask.id);
        runOnJS(commitSelectMask)(hitMask.id);
      } else {
        // 3. Touch landed on empty canvas: initiate DRAW with dedicated draft values
        gestureAction.value = 3; // DRAW
        activeMaskId.value = null;
        activeOpacity.value = 0;

        const clampedX = Math.max(0, Math.min(touchX, cW));
        const clampedY = Math.max(0, Math.min(touchY, cH));

        initBoxX.value = clampedX;
        initBoxY.value = clampedY;
        initBoxW.value = 0;
        initBoxH.value = 0;

        draftX.value = clampedX;
        draftY.value = clampedY;
        draftW.value = 0;
        draftH.value = 0;
        draftOpacity.value = 1;

        runOnJS(setMovingMaskId)(null);
        runOnJS(commitDeselect)();
      }
    })
    .onUpdate((e) => {
      'worklet';
      const act = gestureAction.value;
      if (act === 0) return;

      const cW = containerW.value;
      const cH = containerH.value;

      if (act === 1) {
        // MOVE: strictly clamped to container boundaries
        const next = calculateMaskMove(
          initBoxX.value,
          initBoxY.value,
          initBoxW.value,
          initBoxH.value,
          e.translationX,
          e.translationY,
          cW,
          cH
        );
        activeX.value = next.x;
        activeY.value = next.y;
      } else if (act === 2) {
        // RESIZE: strictly clamped to container boundaries, minimum 28px, non-inverting
        const next = calculateMaskResizeBR(
          initBoxW.value,
          initBoxH.value,
          e.translationX,
          e.translationY,
          initBoxX.value,
          initBoxY.value,
          cW,
          cH,
          MIN_MASK_SIZE
        );
        activeW.value = next.width;
        activeH.value = next.height;
      } else if (act === 3) {
        // DRAW: strictly clamped to container boundaries via dedicated draft values
        const next = calculateMaskDraw(
          initBoxX.value,
          initBoxY.value,
          initBoxX.value + e.translationX,
          initBoxY.value + e.translationY,
          cW,
          cH
        );
        draftX.value = next.x;
        draftY.value = next.y;
        draftW.value = next.width;
        draftH.value = next.height;
        draftOpacity.value = 1;
      }
    })
    .onEnd(() => {
      'worklet';
      const act = gestureAction.value;

      if (act === 1 || act === 2) {
        // MOVE or RESIZE: Commit final coordinates once
        const targetId = activeMaskId.value;
        if (targetId !== null) {
          const finalRect: MaskRect = {
            x: activeX.value,
            y: activeY.value,
            width: activeW.value,
            height: activeH.value,
          };
          runOnJS(commitMaskUpdate)(targetId, finalRect);
        }
      } else if (act === 3) {
        // Keep horizontal strips wide enough to cover names written on one line.
        const finalW = draftW.value;
        const finalH = draftH.value;
        if (finalW >= 24 && finalH >= 8) {
          const finalRect: MaskRect = {
            x: draftX.value,
            y: draftY.value,
            width: finalW,
            height: finalH,
          };
          runOnJS(commitNewMask)(finalRect);
        } else {
          // Discard tiny accidental touch and deselect
          runOnJS(commitDeselect)();
        }
        draftOpacity.value = 0;
        draftW.value = 0;
        draftH.value = 0;
      }

      runOnJS(setMovingMaskId)(null);
      gestureAction.value = 0;
    })
    .onFinalize((success) => {
      'worklet';
      runOnJS(setMovingMaskId)(null);
      draftOpacity.value = 0;
      if (!success && gestureAction.value !== 0) {
        activeOpacity.value = 0;
        gestureAction.value = 0;
        activeMaskId.value = null;
        runOnJS(commitDeselect)();
      }
    });

  const animatedActiveStyle = useAnimatedStyle(() => {
    return {
      opacity: activeOpacity.value,
      left: activeX.value,
      top: activeY.value,
      width: activeW.value,
      height: activeH.value,
      position: 'absolute',
      backgroundColor: '#000000',
      borderWidth: 2,
      borderColor: '#F59E0B',
      zIndex: 99,
    };
  });

  const animatedDraftStyle = useAnimatedStyle(() => {
    return {
      opacity: draftOpacity.value,
      left: draftX.value,
      top: draftY.value,
      width: draftW.value,
      height: draftH.value,
      position: 'absolute',
      backgroundColor: '#000000',
      borderWidth: 2,
      borderColor: '#F59E0B',
      zIndex: 100,
    };
  });

  const undoLastMask = () => {
    setConfirmedAttempt(null);
    setMasks(prev => prev.slice(0, -1));
    setSelectedMaskId(null);
    if (IS_STUDENT_WEB) setConfirmedAttempt(null);
  };

  const clearAllMasks = () => {
    setConfirmedAttempt(null);
    setMasks([]);
    setSelectedMaskId(null);
    if (IS_STUDENT_WEB) setConfirmedAttempt(null);
  };

  const handleDone = async () => {
    if (!confirmed || !image.isCurrent() || savingRef.current === image.imageKey || movingMaskId !== null ||
      typeof fittedStyle.width !== 'number' || typeof fittedStyle.height !== 'number') return;
    savingRef.current = image.imageKey;
    setSavingAttempt(image.imageKey);
    setSaveError(false);

    setSelectedMaskId(null);
    activeOpacity.value = 0;
    activeMaskId.value = null;

    try {
      await inspectReadableImage(activeUri);
      if (!image.isCurrent()) return;
      const postPrivacyMode = resolveFlowDomain(null, draft?.mode);
      logFlowDomain('POST_PRIVACY', postPrivacyMode);

      if (Platform.OS === 'web' && draft?.privacyConfirmed && masks.length === 0) {
        router.push({ pathname: '/crop', params: { retrySubmissionId } });
        return;
      }

      // If no masks were drawn, do NOT rasterize via ViewShot!
      if (masks.length === 0) {
        recognitionDraftStore.updateDraft({ privacyImageUri: activeUri, uri: activeUri, croppedImageUri: undefined,
          masks: [], privacyConfirmed: true, isMasked: false, mode: postPrivacyMode,
          ...(sourceSize?.uri === activeUri ? { width: sourceSize.width, height: sourceSize.height } : {}),
        });
        const approved = recognitionDraftStore.getDraft();
        if (approved) await imageDraftPersistence.confirm(approved, 'crop');
        if (!image.isCurrent()) return;
        logStageDiagnostic('PRIVACY_OUTPUT', {
          uri: activeUri,
          width: draft?.width,
          height: draft?.height,
          mimeType: draft?.mimeType || 'image/jpeg',
          source: draft?.source,
          extra: `zero-mask bypass mode=${postPrivacyMode}`,
        });
        router.push({
          pathname: '/crop' as any,
          params: { retrySubmissionId },
        });
        return;
      }

      {
        let captured: string;
        if (Platform.OS === 'web') {
          captured = await rasterizePrivacyMasks(activeUri, masks, { width: fittedStyle.width, height: fittedStyle.height });
        } else {
          await new Promise(r => setTimeout(r, 120));
          if (!image.isCurrent()) return;
          if (!viewShotRef.current?.capture) throw new Error('MASK_EXPORT_UNAVAILABLE');
          captured = await viewShotRef.current.capture();
        }
        const finalMaskedUri = ensureFileUri(captured);
        if (finalMaskedUri === activeUri) throw new Error('MASK_EXPORT_UNCHANGED');

        const output = await inspectReadableImage(finalMaskedUri);
        if (!image.isCurrent()) return;
        const outputWidth = output.width;
        const outputHeight = output.height;

        recognitionDraftStore.updateDraft({
          privacyImageUri: finalMaskedUri,
          uri: finalMaskedUri,
          croppedImageUri: undefined,
          width: outputWidth,
          height: outputHeight,
          masks,
          isMasked: true,
          privacyConfirmed: true,
          mode: postPrivacyMode,
          ...(Platform.OS === 'web' && {
            arithmeticSubmissionId: undefined, processingStarted: false, recoveredAfterReload: false,
          }),
        });
        const approved = recognitionDraftStore.getDraft();
        if (approved) await imageDraftPersistence.confirm(approved, 'crop');
        if (Platform.OS === 'web') {
          // Switching to the approved pixels remounts the editor, so check the route and draft instead.
          const current = recognitionDraftStore.getDraft();
          if (!navigation.isFocused() || !current || current.imageSessionId !== approved?.imageSessionId ||
            current.privacyImageUri !== finalMaskedUri) return;
        } else if (!image.isCurrent()) return;

        logStageDiagnostic('PRIVACY_OUTPUT', {
          uri: finalMaskedUri,
          width: outputWidth,
          height: outputHeight,
          mimeType: 'image/jpeg',
          source: draft?.source,
          extra: `masked count=${masks.length} mode=${postPrivacyMode}`,
        });

        router.push({
          pathname: '/crop' as any,
          params: { retrySubmissionId },
        });
      }
    } catch (e) {
      console.error('[PRIVACY] Rasterization error:', e);
      if (image.isCurrent()) {
        setSaveError(true);
      }
    } finally {
      if (savingRef.current === image.imageKey) savingRef.current = null;
      if (image.isCurrent()) setSavingAttempt(null);
    }
  };

  if (!activeUri) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>Chưa có ảnh bài tập</Text>
        {Platform.OS === 'web' ? <DraftImagePicker showReason /> : <AppButton title="Quay lại" onPress={() => router.back()} />}
      </View>
    );
  }

  const maskControls = masks.length > 0 ? (
    <View style={[styles.maskControls, IS_STUDENT_WEB && styles.webMaskControls]}>
      {selectedMaskId && (
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => {
            setMasks(prev => prev.filter(m => m.id !== selectedMaskId));
            setSelectedMaskId(null);
            if (IS_STUDENT_WEB) setConfirmedAttempt(null);
          }}
          accessibilityRole="button"
          accessibilityLabel="Xóa vùng che đang chọn"
        >
          <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
          <Text style={styles.maskButtonText}>Xóa vùng này</Text>
        </TouchableOpacity>
      )}

      <View style={styles.maskActions}>
        <TouchableOpacity
          style={styles.resetButton}
          onPress={clearAllMasks}
          accessibilityRole="button"
          accessibilityLabel="Xóa tất cả vùng che"
        >
          <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
          <Text style={styles.maskButtonText}>Xóa tất cả</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.undoButton}
          onPress={undoLastMask}
          accessibilityRole="button"
          accessibilityLabel="Hoàn tác vùng che vừa vẽ"
        >
          <Ionicons name="arrow-undo-outline" size={18} color="#FFFFFF" />
          <Text style={styles.maskButtonText}>Hoàn tác</Text>
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={[styles.container, webWorkspace && styles.workspaceInsets]}>
        <AppHeader title="Che thông tin riêng tư" showBack inWebWorkspace={webWorkspace} backFallback={Platform.OS === 'web' ? cameraRoute : undefined} />

        {/* Child-friendly explanation */}
        <View style={[styles.instructionCard, IS_STUDENT_WEB && styles.webInstructions]}>
          <View style={styles.instructionHeader}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.primary} />
            <Text accessibilityRole={IS_STUDENT_WEB ? 'header' : undefined} style={styles.instructionTitle}>Giữ an toàn cho em</Text>
          </View>
          <Text style={styles.instructionText}>
            {IS_STUDENT_WEB
              ? 'Kéo trên ảnh để vẽ vùng che tên, trường hoặc khuôn mặt trước khi gửi.'
              : 'Dùng ngón tay vẽ hộp đen che tên của em, tên trường hoặc khuôn mặt nếu có trong ảnh trước khi gửi bài nhé.'}
          </Text>
        </View>

        {/* Micro-UX hint bar */}
        <View style={styles.hintBar}>
          <Ionicons name="information-circle-outline" size={15} color="#94A3B8" />
          <Text style={styles.hintText}>
            Chạm để chọn • Kéo để di chuyển • Kéo góc dưới phải để đổi cỡ
          </Text>
        </View>

        {/* Interactive Mask Canvas */}
        <View style={[styles.editorBody, sidePanel && styles.editorLandscape, IS_STUDENT_WEB && styles.webEditor, webWorkspace && styles.workspaceEditor]}>
        <View
          testID="privacy-editor-frame"
          style={[styles.imageContainer, IS_STUDENT_WEB && styles.webCanvas]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setContainerSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
          }}
        >
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ViewShot
              ref={viewShotRef}
              options={{ format: 'jpg', quality: 0.95 }}
              style={fittedStyle}
            >
              <GestureDetector gesture={panGesture} touchAction="none">
                <View
                  testID="privacy-mask-canvas"
                  style={styles.imageWrapper}
                  collapsable={false} >
                  {sourceSize && <Image
                    key={image.imageKey}
                    source={{ uri: activeUri }}
                    accessibilityLabel="Ảnh gốc để kiểm tra thông tin riêng tư"
                    style={styles.image}
                    resizeMode="contain"
                    onLoadStart={image.onLoadStart}
                    onLoad={image.onLoad}
                    onError={image.onError}
                  />}

                  {!imageLoaded && !imageLoadError && (
                    <View style={styles.loadingOverlay} pointerEvents="none">
                      <ActivityRail label="Đang mở ảnh của em" />
                      <Text style={styles.loadingText}>Đang tải ảnh bài tập...</Text>
                    </View>
                  )}

                  {imageLoadError && (
                    <View style={styles.errorOverlay}>
                      <Ionicons name="alert-circle" size={40} color={COLORS.error} />
                      <Text style={styles.errorTitle}>Không thể hiển thị ảnh</Text>
                      <Text style={styles.errorSub}>Em hãy thử tải lại. Nếu ảnh không còn mở được, hãy chụp hoặc chọn lại ảnh nhé.</Text>
                      <TouchableOpacity style={styles.retryButton} accessibilityRole="button" accessibilityLabel="Thử tải lại ảnh" onPress={image.retry}>
                        <Text style={styles.retryButtonText}>Thử tải lại ảnh</Text>
                      </TouchableOpacity>
                      {Platform.OS === 'web' ? <DraftImagePicker /> : <TouchableOpacity style={styles.retryButton} onPress={() => router.back()}>
                        <Text style={styles.retryButtonText}>Quay lại chụp ảnh</Text>
                      </TouchableOpacity>}
                    </View>
                  )}

                  {/* Committed Masks: ALWAYS rendered as persistent visible blocks; only the actively moved mask is hidden during MOVE/RESIZE */}
                  {masks.map(mask => {
                    const isSelected = mask.id === selectedMaskId;
                    const isMoving = mask.id === movingMaskId;
                    return (
                      <View
                        key={mask.id}
                        pointerEvents="none"
                        style={[
                          styles.maskBlock,
                          {
                            left: mask.x,
                            top: mask.y,
                            width: mask.width,
                            height: mask.height,
                            borderWidth: isSelected ? 2 : 0,
                            borderColor: '#F59E0B',
                            opacity: isMoving ? 0 : 1,
                          },
                        ]}
                      >
                        {isSelected && movingMaskId === null && (
                          <View style={styles.resizeHandleBadge}>
                            <View style={styles.resizeHandleDot} />
                          </View>
                        )}
                      </View>
                    );
                  })}

                  {/* Live Reanimated Active Mask Overlay (runs at 60-120Hz on UI thread worklets for MOVE / RESIZE) */}
                  <Animated.View
                    pointerEvents="none"
                    style={animatedActiveStyle}
                  >
                    <View style={styles.resizeHandleBadge}>
                      <View style={styles.resizeHandleDot} />
                    </View>
                  </Animated.View>

                  {/* Dedicated Live Draft Mask Overlay for active DRAW gesture (100% visible on region 1, 2, 3, 4+) */}
                  <Animated.View
                    pointerEvents="none"
                    style={animatedDraftStyle}
                  />
                </View>
              </GestureDetector>
            </ViewShot>

          </View>
          {!IS_STUDENT_WEB && maskControls}
        </View>

        {/* Footer Confirmation & Actions */}
        <View testID="privacy-editor-tools" style={[styles.footer, !IS_STUDENT_WEB && SHADOWS.medium, sidePanel && styles.landscapeFooter, IS_STUDENT_WEB && styles.webFooter]}>
          {IS_STUDENT_WEB && maskControls}
          <TouchableOpacity
            style={styles.checkboxContainer}
            disabled={!imageLoaded || imageLoadError || saving}
            onPress={() => { if (image.isCurrent()) setConfirmedAttempt(confirmed ? null : image.imageKey); }}
            activeOpacity={0.8}
            accessibilityRole="checkbox"
            aria-checked={IS_STUDENT_WEB ? confirmed : undefined}
            accessibilityState={{ checked: confirmed, disabled: !imageLoaded || imageLoadError || saving }}
            accessibilityLabel="Tôi đã kiểm tra và che thông tin riêng tư trong ảnh"
          >
            <Ionicons
              name={confirmed ? 'checkbox' : 'square-outline'}
              size={26}
              color={confirmed ? COLORS.primary : COLORS.textSecondary}
            />
            <Text style={styles.checkboxText}>
              Em đã kiểm tra và che hết thông tin riêng tư trong ảnh.
            </Text>
          </TouchableOpacity>

          {saveError && (Platform.OS === 'web' ? <RecoveryNotice dialog title="Chưa lưu được ảnh đã che"
            message="Em thử lưu lại trước khi gửi ảnh đi đọc bài."
            actions={[
              { label: 'Thử lưu lại', onPress: handleDone, disabled: saving },
              { label: 'Chụp lại ảnh khác', onPress: () => router.replace(cameraRoute) },
            ]} /> : <Text accessibilityRole="alert" style={styles.errorTitle}>Chưa lưu được ảnh đã che. Em hãy thử lại.</Text>)}
          <AppButton
            title="Tiếp tục xem lại"
            onPress={handleDone}
            loading={saving}
            loadingTitle="Đang lưu ảnh đã che…"
            disabled={!confirmed || !imageLoaded || imageLoadError || movingMaskId !== null || !containerSize.width || !containerSize.height}
            variant="primary"
          />
          <View style={{ height: SIZES.small }} />
          {Platform.OS === 'web' && imageLoaded && !imageLoadError
            ? <DraftImagePicker title="Chọn ảnh khác" disabled={saving} />
            : null}
          <AppButton
            title="Chụp lại ảnh khác"
            variant="secondary"
            onPress={() => Platform.OS === 'web' ? router.replace(cameraRoute) : router.back()}
          />
        </View>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SIZES.large,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 16,
    color: COLORS.textSecondary,
    marginBottom: SIZES.large,
  },
  instructionCard: {
    paddingHorizontal: SIZES.medium,
    paddingVertical: SIZES.small,
    backgroundColor: COLORS.surfaceSubdued,
    borderBottomWidth: 1,
    borderColor: '#BFDBFE',
  },
  instructionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  instructionTitle: {
    marginLeft: 6,
    fontSize: 14,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  instructionText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  hintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F172A',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderColor: '#1E293B',
  },
  hintText: {
    color: '#94A3B8',
    fontSize: 11,
    fontFamily: FONTS.medium,
    marginLeft: 6,
  },
  imageContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  editorBody: { flex: 1 },
  editorLandscape: { flexDirection: 'row' },
  landscapeFooter: { width: 300, padding: 14, justifyContent: 'center' },
  webInstructions: { backgroundColor: WEB_DESIGN.colors.blueLight, borderColor: WEB_DESIGN.colors.line, paddingVertical: 12 },
  webEditor: { width: '100%', maxWidth: 1240, alignSelf: 'center', gap: 12, padding: 12 },
  workspaceInsets: { paddingHorizontal: STUDENT_WEB.pageGutter },
  workspaceEditor: { maxWidth: '100%', paddingHorizontal: 0 },
  webCanvas: { minWidth: 0, minHeight: 120, borderRadius: WEB_DESIGN.radii.notebook, overflow: 'hidden' },
  webFooter: { borderWidth: 1, borderColor: WEB_DESIGN.colors.paperLine, borderRadius: WEB_DESIGN.radii.notebook, padding: 12 },
  webMaskControls: { position: 'relative', bottom: 0, left: 0, right: 0, flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  imageWrapper: {
    flex: 1,
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  image: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#FFFFFF',
    marginTop: 10,
    fontSize: 14,
    fontFamily: FONTS.semiBold,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SIZES.large,
  },
  errorTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: FONTS.bold,
    marginTop: 12,
  },
  errorSub: {
    color: COLORS.textMuted,
    fontFamily: FONTS.regular,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: SIZES.large,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SIZES.large,
    paddingVertical: 10,
    borderRadius: SIZES.buttonRadius,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  maskBlock: {
    position: 'absolute',
    backgroundColor: '#000000',
  },
  resizeHandleBadge: {
    position: 'absolute',
    right: -8,
    bottom: -8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#F59E0B',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
  resizeHandleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  maskActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  maskControls: {
    minHeight: 56,
    padding: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(220, 38, 38, 0.92)',
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 22,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(71, 85, 105, 0.88)',
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 22,
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
  },
  maskButtonText: {
    color: '#FFFFFF',
    marginLeft: 6,
    fontSize: 13,
    fontFamily: FONTS.bold,
  },
  footer: {
    padding: SIZES.large,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginBottom: SIZES.medium,
    paddingRight: SIZES.small,
  },
  checkboxText: {
    marginLeft: SIZES.small,
    fontSize: 14,
    fontFamily: FONTS.semiBold,
    color: COLORS.textPrimary,
    flexShrink: 1,
    lineHeight: 20,
  },
});
