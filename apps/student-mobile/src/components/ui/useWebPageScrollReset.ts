import { useCallback, useLayoutEffect, useRef } from 'react';
import { type ScrollViewInstance } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { IS_STUDENT_WEB } from '../../constants/theme';

export function useWebPageScrollReset(hasScrollTarget = false) {
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollTarget = useRef(hasScrollTarget);
  // Clearing a handled link parameter should not reset the current page.
  useLayoutEffect(() => { scrollTarget.current = hasScrollTarget; }, [hasScrollTarget]);
  useFocusEffect(useCallback(() => {
    if (!IS_STUDENT_WEB || scrollTarget.current) return;
    // Wait for the navigator to show the page so its scroll container is measurable.
    const frame = requestAnimationFrame(() => {
      if (!scrollTarget.current) scroll.current?.scrollTo({ y: 0, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, []));
  return scroll;
}
