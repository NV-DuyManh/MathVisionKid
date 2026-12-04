import React, { useLayoutEffect, useRef, useState } from 'react';
import { STUDENT_WEB } from '../../constants/studentWebDesign';

const minBodyHeight = 64;
const dockGap = 8;

export function useLessonProblemResize({ enabled, source, dockId, panel, body, inner }: {
  enabled: boolean; source: string; dockId?: string;
  panel: React.RefObject<HTMLDivElement | null>; body: React.RefObject<HTMLDivElement | null>;
  inner: React.RefObject<HTMLDivElement | null>;
}) {
  const [bounds, setBounds] = useState<{ natural: number; max: number; initial: number }>();
  const [requested, setRequested] = useState<{ source: string; height: number }>();

  useLayoutEffect(() => {
    const card = panel.current, visible = body.current, naturalContent = inner.current;
    if (!enabled || !card || !visible || !naturalContent) return;
    const dock = dockId ? document.getElementById(dockId) : null;
    const viewport = window.visualViewport;
    const workspace = card.closest('main');
    let frame = 0;
    const measure = () => {
      frame = 0;
      const cardRect = card.getBoundingClientRect();
      const bodyRect = visible.getBoundingClientRect();
      const zoom = card.currentCSSZoom || cardRect.width / card.offsetWidth || 1;
      const viewportBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const bottom = Math.min(viewportBottom, dock?.getBoundingClientRect().top ?? workspace?.getBoundingClientRect().bottom ?? viewportBottom);
      const natural = Math.ceil(naturalContent.getBoundingClientRect().height / zoom) + visible.clientTop;
      // The space below the content includes the handle and card border.
      const available = Math.floor((bottom - bodyRect.top - (cardRect.bottom - bodyRect.bottom)) / zoom - dockGap);
      if (!Number.isFinite(natural) || !Number.isFinite(available)) return;
      const max = Math.max(0, Math.min(natural, available));
      const initial = Math.max(minBodyHeight, Math.min(124, (viewport?.height ?? window.innerHeight) * .17 / zoom));
      setBounds(current => current?.natural === natural && current.max === max && current.initial === initial
        ? current : { natural, max, initial });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    observer.observe(naturalContent);
    observer.observe(visible);
    if (dock) observer.observe(dock);
    if (workspace) observer.observe(workspace);
    measure();
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [enabled, source, dockId, panel, body, inner]);

  const max = bounds?.max ?? 0;
  const min = Math.min(minBodyHeight, max);
  const height = enabled && bounds
    ? Math.min(max, Math.max(min, requested?.source === source ? requested.height : bounds.initial)) : undefined;
  return {
    min, max, height,
    clipped: height !== undefined && bounds !== undefined && bounds.natural > height,
    resize: (value: number) => setRequested({ source, height: Math.min(max, Math.max(min, Math.round(value))) }),
  };
}

export function LessonProblemHandle({ contentId, height, min, max, resize, label = 'Đổi chiều cao khung đề' }: {
  contentId: string; height: number; min: number; max: number; resize: (height: number) => void; label?: string;
}) {
  const drag = useRef<{ id: number; y: number; height: number; zoom: number } | null>(null);
  const suppressedClick = useRef(false);
  const frame = useRef(0);
  const pending = useRef(0);
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);

  const clearGesture = () => {
    drag.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  };
  const finish = (event: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    if (frame.current) resize(pending.current);
    clearGesture();
  };

  const adjustable = max > min;
  const toggle = () => { if (adjustable) resize(height >= max ? min : max); };
  return <div role="separator" aria-orientation="horizontal" aria-label={label}
    aria-controls={contentId} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(height)}
    tabIndex={adjustable ? 0 : -1} aria-disabled={!adjustable}
    style={styles.handle}
    onPointerDown={event => {
      if (!adjustable || !event.isPrimary || event.button !== 0 || drag.current) return;
      suppressedClick.current = false;
      const control = event.currentTarget;
      const zoom = control.currentCSSZoom || control.getBoundingClientRect().width / control.offsetWidth || 1;
      drag.current = { id: event.pointerId, y: event.clientY, height, zoom };
      control.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const gesture = drag.current;
      if (!gesture || gesture.id !== event.pointerId) return;
      // Some engines deliver a final mouse move before reporting the release.
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) { finish(event); return; }
      const distance = (event.clientY - gesture.y) / gesture.zoom;
      if (!suppressedClick.current && Math.abs(distance) < 5) return;
      suppressedClick.current = true;
      pending.current = gesture.height + distance;
      if (!frame.current) frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        resize(pending.current);
      });
    }}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onClick={event => {
      if (!suppressedClick.current || event.detail === 0) toggle();
      suppressedClick.current = false;
    }}
    onKeyDown={event => {
      if (!adjustable) return;
      const targets: Record<string, number> = { ArrowUp: height - 24, ArrowDown: height + 24, Home: min, End: max };
      const next = targets[event.key];
      const activate = event.key === 'Enter' || event.key === ' ';
      if (!activate && next === undefined) return;
      event.preventDefault();
      const pointerId = drag.current?.id;
      clearGesture();
      if (pointerId !== undefined && event.currentTarget.hasPointerCapture(pointerId)) {
        event.currentTarget.releasePointerCapture(pointerId);
      }
      if (activate) toggle();
      else resize(next);
    }}>
    <span aria-hidden="true" style={styles.grip} />
  </div>;
}

const styles = {
  handle: { display: 'grid', placeItems: 'center', alignSelf: 'center', width: 72, height: 24,
    flexShrink: 0, padding: 0, border: 0, borderRadius: 8, background: 'transparent', touchAction: 'none',
    userSelect: 'none', cursor: 'ns-resize' },
  grip: { width: 38, height: 4, borderRadius: 999, background: STUDENT_WEB.muted, pointerEvents: 'none' },
} satisfies Record<string, React.CSSProperties>;
