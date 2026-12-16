import { useEffect, useRef, type PropsWithChildren } from 'react';

/** Pause only the playing field; the workspace navigation remains available. */
export function GameInterruption({ children }: PropsWithChildren) {
  const region = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    const element = region.current;
    element?.focus({ preventScroll: true });
    return () => {
      if ((element?.contains(document.activeElement) || document.activeElement === document.body)
        && previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <section ref={region} role="region" aria-label="Thông báo trò chơi" tabIndex={-1}
    data-testid="game-interruption" style={{ position: 'absolute', inset: 0, display: 'flex',
      flexDirection: 'column', overflow: 'auto', background: '#20143E99', zIndex: 1 }}>
    {children}
  </section>;
}
