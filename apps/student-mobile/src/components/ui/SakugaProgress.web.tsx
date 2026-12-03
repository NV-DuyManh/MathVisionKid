import React, { useEffect, useRef, useState } from 'react';
import { loadSakuga } from './sakugaControls.web';

type ProgressElement = HTMLElement & { set?: (progress: number, instant?: boolean) => void };

export function SakugaProgress({ percentage }: { percentage: number }) {
  const progress = useRef<ProgressElement>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAnimate(!preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (animate) void loadSakuga('progress').catch(() => {});
  }, [animate]);
  useEffect(() => {
    const element = progress.current;
    element?.setAttribute('value', String(percentage / 100));
    if (percentage === 100) element?.set?.(1, true);
  }, [animate, percentage]);
  return animate ? React.createElement('sakuga-progress', {
    ref: progress,
    'done-label': 'Hoàn tất ✓',
    'aria-hidden': true,
  }) : null;
}
