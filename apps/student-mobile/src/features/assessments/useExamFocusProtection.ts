import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

export interface FocusProtectionState {
  screenCaptureState: 'inactive' | 'protected' | 'unavailable';
  isFullscreen: boolean;
  visibilitySwitches: number;
  focusMessage: string | null;
  requestFullscreen: () => Promise<void>;
}

const CAPTURE_TAG = 'mvk-timed-exam';

export function useExamFocusProtection(active: boolean): FocusProtectionState {
  const [screenCaptureState, setScreenCaptureState] = useState<'inactive' | 'protected' | 'unavailable'>('inactive');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [visibilitySwitches, setVisibilitySwitches] = useState(0);
  const [focusMessage, setFocusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!active) {
      setScreenCaptureState('inactive');
      return;
    }

    if (Platform.OS === 'web') {
      setScreenCaptureState('unavailable');
      if (typeof document === 'undefined') return;
      const syncFullscreen = () => {
        setIsFullscreen(Boolean(document.fullscreenElement));
      };
      const handleVisibility = () => {
        if (document.hidden) {
          setVisibilitySwitches(prev => prev + 1);
          setFocusMessage('Em hãy giữ màn hình làm bài tập trung đến khi nộp nhé (không ảnh hưởng điểm số).');
        }
      };
      syncFullscreen();
      document.addEventListener('fullscreenchange', syncFullscreen);
      document.addEventListener('visibilitychange', handleVisibility);
      return () => {
        document.removeEventListener('fullscreenchange', syncFullscreen);
        document.removeEventListener('visibilitychange', handleVisibility);
        if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
          void document.exitFullscreen().catch(() => {});
        }
      };
    }

    let cancelled = false;
    let screenCaptureModule: {
      isAvailableAsync?: () => Promise<boolean>;
      preventScreenCaptureAsync?: (key?: string) => Promise<void>;
      allowScreenCaptureAsync?: (key?: string) => Promise<void>;
    } | null = null;

    void (async () => {
      try {
        // Dynamic import keeps non-native test runners and web bundles clean.
        screenCaptureModule = await import('expo-screen-capture');
        const available = screenCaptureModule.isAvailableAsync
          ? await screenCaptureModule.isAvailableAsync()
          : true;
        if (!available) {
          if (!cancelled) {
            setScreenCaptureState('unavailable');
          }
          return;
        }
        await screenCaptureModule.preventScreenCaptureAsync?.(CAPTURE_TAG);
        if (!cancelled) {
          setScreenCaptureState('protected');
        }
      } catch {
        if (!cancelled) {
          setScreenCaptureState('unavailable');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (screenCaptureModule?.allowScreenCaptureAsync) {
        void screenCaptureModule.allowScreenCaptureAsync(CAPTURE_TAG).catch(() => {});
      }
    };
  }, [active]);

  const requestFullscreen = useCallback(async () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement && document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setFocusMessage('Trình duyệt không bật được toàn màn hình, em vẫn làm và nộp bài bình thường nhé.');
    }
  }, []);

  return {
    screenCaptureState,
    isFullscreen,
    visibilitySwitches,
    focusMessage,
    requestFullscreen,
  };
}
