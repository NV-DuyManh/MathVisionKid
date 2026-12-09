import React, { useEffect, useState } from 'react';
import type { SakugaBurstProps } from './SakugaBurst';

// Adapted from the crescent and five-sided shard geometry in Sakuga VFX's checkbox.
// Upstream revision and MIT notice: public/licenses/sakuga-vfx.txt.
const shard = [[-1.4, .1], [-.6, -.7], [1.2, -.45], [1.5, .15], [.4, .75]]
  .map(([x, y]) => `${50 + x * 31}% ${50 + y * 60}%`).join(', ');
const fragments = [
  [-41, -13, -92], [-28, -33, 63], [-10, -42, 114],
  [13, -34, -76], [34, -28, 72], [43, -10, -108],
];
const duration = 560;

export function SakugaBurst({ testID, tone = 'mint' }: SakugaBurstProps) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches || document.hidden) return;
    let timer: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      if (preference.matches || document.hidden) return;
      setVisible(true);
      timer = window.setTimeout(end, duration);
    });
    const end = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      setVisible(false);
    };
    preference.addEventListener('change', end);
    document.addEventListener('visibilitychange', end);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      preference.removeEventListener('change', end);
      document.removeEventListener('visibilitychange', end);
    };
  }, []);
  if (!visible) return null;
  return <span aria-hidden="true" data-testid={testID} className="mvk-sakuga-burst" data-tone={tone}>
    <span className="mvk-sakuga-crescent" />
    <span className="mvk-sakuga-crescent mvk-sakuga-crescent-reverse" />
    {fragments.map(([x, y, spin]) => (
      <span key={x} className="mvk-sakuga-shard" style={{ '--x': `${x}px`, '--y': `${y}px`, '--spin': `${spin}deg` } as React.CSSProperties} />
    ))}
    <style>{`
      .mvk-sakuga-burst { position:absolute; inset:0; overflow:clip; pointer-events:none; border-radius:inherit; --ink:#177a63; --light:#82e7bd; }
      .mvk-sakuga-burst[data-tone="gold"] { --ink:#a66800; --light:#ffe080; }
      .mvk-sakuga-crescent, .mvk-sakuga-shard { position:absolute; left:34px; top:34px; }
      [data-tone="gold"] > :is(.mvk-sakuga-crescent, .mvk-sakuga-shard) { left:50%; top:34px; }
      .mvk-sakuga-crescent { width:70px; height:36px; margin:-18px -35px; border-radius:50%; box-shadow:inset 0 4px var(--light), inset 0 6px var(--ink); animation:mvk-sakuga-sweep 400ms ease-out both; }
      .mvk-sakuga-crescent-reverse { animation-name:mvk-sakuga-sweep-reverse; }
      .mvk-sakuga-shard { width:10px; height:8px; background:linear-gradient(35deg,var(--ink) 48%,var(--light) 50%); clip-path:polygon(${shard}); animation:mvk-sakuga-fragment ${duration}ms ease-out both; }
      @keyframes mvk-sakuga-sweep { 0% { opacity:0; transform:rotate(-85deg) scale(.32); } 30% { opacity:.9; } 100% { opacity:0; transform:rotate(52deg) scale(1.5); } }
      @keyframes mvk-sakuga-sweep-reverse { 0% { opacity:0; transform:rotate(115deg) scale(.32); } 30% { opacity:.75; } 100% { opacity:0; transform:rotate(225deg) scale(1.5); } }
      @keyframes mvk-sakuga-fragment { 0% { opacity:0; transform:scale(.4); } 18% { opacity:1; } 65% { opacity:.9; transform:translate(var(--x),var(--y)) rotate(var(--spin)); } 100% { opacity:0; transform:translate(var(--x),calc(var(--y) + 13px)) rotate(var(--spin)) scale(.35); } }
      @media (prefers-reduced-motion: reduce) { .mvk-sakuga-burst { display:none; } }
    `}</style>
  </span>;
}
