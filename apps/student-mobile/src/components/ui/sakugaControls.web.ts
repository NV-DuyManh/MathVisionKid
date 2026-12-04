type Point = { x: number; y: number; w: number; h: number };
type Draw = (x: number, y: number, options?: object) => void;
type SakugaEngine = {
  at: (element: Element, x?: number, y?: number) => Point;
  later: (milliseconds: number, callback: () => void) => void;
  rnd: (min: number, max: number) => number;
  burst: Draw; puff: Draw; shards: Draw; ticks: Draw; wob: Draw; lines: Draw;
  donut: Draw; ring: Draw; slash: Draw; kira: Draw;
  sfx: (word: string, x: number, y: number, options: object) => void;
  dotted: () => object; hollow: () => object;
};
const requested = new Map<string, Promise<void>>();

export function loadSakuga(component: 'progress' | 'toggle') {
  const name = 'sakuga-' + component;
  if (customElements.get(name)) return Promise.resolve();
  const pending = requested.get(name);
  if (pending) return pending;
  const prefix = location.pathname.match(/^\/study(?=\/|$)/)?.[0] ?? '';
  const loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = prefix + '/sakuga/' + component + '.js';
    script.onload = () => customElements.get(name) ? resolve() : reject(new Error(name));
    script.onerror = () => { script.remove(); reject(new Error(name)); };
    document.head.append(script);
  });
  requested.set(name, loading);
  void loading.catch(() => requested.delete(name));
  return loading;
}

const engine = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ? (window as Window & { SakugaFX?: SakugaEngine }).SakugaFX : undefined;
const disabled = ':disabled, [aria-disabled="true"], [aria-busy="true"]';
const actionSelector = '[data-sakuga-action], .mvk-recovery-actions button';

function playButton(fx: SakugaEngine, button: HTMLElement) {
  if (button.matches(disabled)) return;
  const c = fx.at(button);
  const secondary = button.matches('[data-sakuga-action="secondary"], .mvk-recovery-actions button:not(.mvk-recovery-primary)');
  button.animate(secondary ? [
    { transform: 'scale(1.08,.80)' }, { transform: 'scale(.98,1.04)', offset: .57 }, { transform: 'none' },
  ] : [
    { transform: 'scale(1.1,.66) rotate(-2deg)', filter: 'invert(1)' },
    { transform: 'scale(.96,1.13)', filter: 'none', offset: .42 },
    { transform: 'scale(1.02,.97)', offset: .68 }, { transform: 'none' },
  ], { duration: secondary ? 320 : 540 });
  if (secondary) {
    fx.ticks(c.x + c.w / 2 - 8, c.y - c.h / 2 - 4, { dir: -1.05, n: 3, r: 5, len: 17, fan: .36, life: .5 });
    return;
  }
  fx.burst(c.x, c.y, { r: 88, spikes: 17, life: .48 });
  fx.shards(c.x, c.y, { n: 11, speed: 260, size: 9, life: .95, arc: 6.28, grav: 300 });
  for (const [dx, dy] of [[-1, -.5], [1, -1], [-1, .9], [1, 1]]) {
    fx.puff(c.x + dx * Math.min(110, c.w / 2 + 6), c.y + dy * 26,
      { size: fx.rnd(12, 16), n: 5, vx: dx * 46, vy: dy * 30 - 6, life: fx.rnd(.75, 1.05) });
  }
  fx.sfx('don', c.x + 10, Math.max(scrollY + 45, c.y - 84), { size: 176, rot: -.12, life: 1.05 });
  fx.ticks(c.x - 96, c.y - 70, { dir: -2.4, n: 2, r: 4, len: 22, life: .45 });
  fx.ticks(c.x + 110, c.y - 60, { dir: -.7, n: 2, r: 4, len: 22, life: .45 });
  fx.later(200, () => {
    fx.donut(c.x + 6, c.y - 44, { r: 30, vx: 22, vy: -52, life: 1.25 });
    fx.later(90, () => fx.donut(c.x + 54, c.y - 50, { r: 18, vx: 34, vy: -40, life: 1.1 }));
  });
}

export function playSakugaAction(target: EventTarget | null) {
  const fx = engine();
  if (!fx || !(target instanceof Element)) return;
  const button = target.closest<HTMLElement>(actionSelector);
  if (button) playButton(fx, button);
  const choice = target.closest('[role="radio"], [role="checkbox"], [data-sakuga-tab]');
  if (!choice || choice.matches(disabled)) return;
  const checkbox = choice.matches('[role="checkbox"]');
  if (!checkbox && choice.matches('[aria-checked="true"], [data-sakuga-tab="active"]')) return;
  const tab = choice.hasAttribute('data-sakuga-tab');
  const c = fx.at(choice, tab ? .5 : .07);
  if (checkbox && choice.getAttribute('aria-checked') === 'true') {
    fx.puff(c.x, c.y, { size: 7, n: 3, life: .4 });
  } else if (checkbox) {
    fx.slash(c.x, c.y, { len: 55, ang: -1.1 });
    fx.shards(c.x, c.y, { n: 6, speed: 190, size: 6, arc: 6.28, grav: 260 });
    fx.sfx('zuza', c.x + 30, c.y - 62, { size: 112, ...fx.dotted() });
  } else if (tab) {
    fx.ticks(c.x, c.y - c.h / 2 - 10, { dir: -Math.PI / 2, n: 3, r: 4, len: 15 });
    fx.puff(c.x - Math.min(50, c.w / 2), c.y, { size: 9, n: 4, vx: -20, life: .6 });
  } else {
    fx.ticks(c.x, c.y, { dir: -2.3, n: 4, r: 20, len: 15, fan: .36, life: .5 });
    fx.puff(c.x + 26, c.y - 22, { size: 8, n: 3, vx: 16, vy: -14, life: .7 });
    fx.later(120, () => fx.puff(c.x + 78, c.y + 2, { size: 7, n: 3, vx: 10, life: .6 }));
    fx.sfx('pon', c.x + 70, c.y - 56, { size: 86, rot: .06, life: .8, ...fx.hollow() });
  }
}

const sliderPosition = (input: HTMLInputElement, fx: SakugaEngine) => {
  const fraction = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
  return fx.at(input, .03 + .94 * (Number.isFinite(fraction) ? fraction : 0));
};
const sliderMovement = new WeakMap<HTMLInputElement, { x: number; speed: number }>();
let lastTyped = -Infinity;
let textMeasure: CanvasRenderingContext2D | null = null;

function textareaCaret(input: HTMLTextAreaElement, style: CSSStyleDeclaration, caret: number, fontSize: number) {
  // Match the browser's line wrapping before measuring the caret on the active line.
  const mirror = document.createElement('div');
  Object.assign(mirror.style, {
    position: 'fixed', top: '0', left: '0', visibility: 'hidden', pointerEvents: 'none',
    boxSizing: 'border-box', width: `${input.clientWidth}px`, padding: style.padding,
    fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight,
    fontStyle: style.fontStyle, lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
    wordSpacing: style.wordSpacing, tabSize: style.tabSize, textAlign: style.textAlign,
    textIndent: style.textIndent, textTransform: style.textTransform, direction: style.direction,
    whiteSpace: input.wrap === 'off' ? 'pre' : 'pre-wrap', overflowWrap: 'break-word',
  });
  const text = document.createTextNode(input.value + '\u200b');
  mirror.append(text);
  document.body.append(mirror);
  const range = document.createRange();
  range.setStart(text, caret);
  range.collapse(true);
  const caretBounds = range.getBoundingClientRect();
  const mirrorBounds = mirror.getBoundingClientRect();
  mirror.remove();
  const scale = mirrorBounds.width / input.clientWidth || 1;
  return {
    x: (caretBounds.left - mirrorBounds.left) / scale + input.clientLeft - input.scrollLeft,
    top: (caretBounds.top - mirrorBounds.top + caretBounds.height / 2) / scale - fontSize / 2
      + input.clientTop - input.scrollTop,
  };
}

export function playSakugaInput(target: EventTarget | null) {
  const fx = engine();
  if (!fx || !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
  if (target.matches(disabled) || target.readOnly) return;
  if (target instanceof HTMLInputElement && target.matches('.mv-media-slider')) {
    const p = sliderPosition(target, fx);
    const previous = sliderMovement.get(target) ?? { x: p.x, speed: 0 };
    const delta = p.x - previous.x;
    sliderMovement.set(target, { x: p.x, speed: Math.abs(delta) > Math.abs(previous.speed) ? delta : previous.speed });
    if (Math.abs(delta) >= 7) {
      fx.puff(p.x - Math.sign(delta) * 22, p.y, { size: 8, n: 4, life: .6 });
      fx.lines(p.x - Math.sign(delta) * 16, p.y, { n: 3, dir: delta > 0 ? Math.PI : 0, len: 29 });
    }
    return;
  }
  if (!target.matches('textarea, input:not([type]), input:is([type="text"], [type="search"], [type="number"])') ||
      performance.now() - lastTyped < 48) return;
  lastTyped = performance.now();
  textMeasure ??= document.createElement('canvas').getContext('2d');
  const style = getComputedStyle(target);
  const p = fx.at(target, 0, 0);
  const fontSize = Number.parseFloat(style.fontSize);
  const caret = target.selectionEnd ?? target.value.length;
  const zoom = target.currentCSSZoom || 1;
  if (textMeasure) textMeasure.font = style.font || style.fontSize + ' ' + style.fontFamily;
  let distance: number;
  let textTop: number;
  if (target instanceof HTMLTextAreaElement) {
    const position = textareaCaret(target, style, caret, fontSize);
    distance = position.x * zoom;
    textTop = position.top * zoom;
    if (textTop + fontSize * zoom <= 0 || textTop >= p.h) return;
  } else {
    const paddingLeft = Number.parseFloat(style.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(style.paddingRight) || 0;
    const textWidth = textMeasure?.measureText(target.value).width ?? 0;
    const available = Math.max(0, target.clientWidth - paddingLeft - paddingRight - textWidth);
    const alignment = style.textAlign === 'center' ? available / 2 : style.textAlign === 'right' ? available : 0;
    const typedWidth = textMeasure?.measureText(target.value.slice(0, caret)).width ?? 0;
    distance = (target.clientLeft + paddingLeft + alignment + typedWidth - target.scrollLeft) * zoom;
    textTop = (p.h - fontSize * zoom) / 2;
  }
  const x = p.x + Math.min(p.w - 8, Math.max(8, distance));
  const y = p.y + textTop - Math.max(6 * zoom, 8);
  fx.puff(x, y, { size: fx.rnd(3.5, 4.5), n: 2, spread: .55, vy: -18, vx: fx.rnd(-10, 10), life: .4 });
  if (Math.random() < .35) fx.shards(x, y, { n: 2, speed: 65, size: 2, life: .35, arc: 1.2, grav: 0 });
}

export function releaseSakugaSlider(target: EventTarget | null) {
  if (!(target instanceof HTMLInputElement) || !target.matches('.mv-media-slider')) return;
  const movement = sliderMovement.get(target);
  sliderMovement.delete(target);
  const fx = engine();
  if (!fx || !movement || Math.abs(movement.speed) < 10) return;
  const p = sliderPosition(target, fx), dir = Math.sign(movement.speed);
  fx.slash(p.x + dir * 34, p.y, { len: 150, ang: dir > 0 ? 0 : Math.PI, thick: 12, life: .5 });
  fx.burst(p.x + dir * 4, p.y, { r: 24, spikes: 11, life: .28 });
  fx.shards(p.x, p.y, { n: 4, size: 4, dir: dir > 0 ? 0 : Math.PI, arc: 2.4 });
}

export function playSakugaTooltip(target: EventTarget | null) {
  const fx = engine();
  if (!fx || !(target instanceof HTMLElement) || !target.hasAttribute('data-sakuga-tip')) return;
  const p = fx.at(target, .1, 1.6);
  fx.puff(p.x - 32, p.y - 10, { size: 8, n: 4, vx: -14, life: .8 });
  fx.puff(p.x + 36, p.y + 8, { size: 8, n: 4, vx: 14, life: .8 });
  fx.ring(p.x, p.y - 24, { rx: 22, ry: 5, life: .5, w: 3 });
  fx.sfx('kachi', p.x + 8, p.y + 38, { size: 78, life: .8, ...fx.hollow() });
}

export function observeSakugaFeedback(root: HTMLElement) {
  const selector = '[data-sakuga-toast], [data-sakuga-reward]';
  const observer = new MutationObserver(records => {
    const fx = engine();
    if (!fx) return;
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      for (const element of node.matches(selector) ? [node] : node.querySelectorAll<HTMLElement>(selector)) {
        if (!element.isConnected) continue;
        const p = fx.at(element);
        if (element.hasAttribute('data-sakuga-toast')) {
          fx.lines(p.x - 40, p.y, { n: 8, dir: Math.PI, len: 65, spread: 18 });
          fx.puff(p.x - 58, p.y + 12, { size: 11, n: 5, vx: -34, life: .8 });
          fx.sfx('zuza', p.x - 34, p.y - 44, { size: 124, ...fx.dotted() });
        } else {
          fx.ticks(p.x, p.y, { dir: -Math.PI / 2, n: 8, r: 20, len: 17, fan: .7 });
          fx.puff(p.x, p.y + 10, { size: 7, n: 3 });
          fx.sfx('pon', p.x + 24, p.y - 50, { size: 92, life: .85, ...fx.hollow() });
          fx.later(300, () => fx.kira(p.x - 22, p.y - 30, { r: 8 }));
        }
      }
    }
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}

export const sakugaControls = `
  :is([data-sakuga-action], .mvk-recovery-actions button):not(:disabled,[aria-disabled="true"],[aria-busy="true"]):active {
    transform: scale(1.025,.87);
  }
  [data-sakuga-progress] { position: relative; }
  [data-sakuga-progress] > sakuga-progress { display: none; }
  [data-sakuga-progress]:has(> sakuga-progress:defined) > :first-child { display: none; }
  [data-sakuga-progress] > sakuga-progress:defined {
    display: block; margin-inline: auto; --sk-progress-width: 320px;
  }
  :has(> [data-sakuga-progress] > sakuga-progress:defined) > :first-child [data-sakuga-fallback-percent] { display: none; }
  [data-sakuga-progress] > sakuga-progress::part(progress) { padding-top: 76px; }
  .mv-sakuga-toggle { position: relative; width: 70px; height: 38px; flex: 0 0 70px; }
  .mv-sakuga-toggle > sakuga-toggle { display: block; position: absolute; top: 50%; left: 50%; margin: 0; transform: translate(-50%, -50%) scale(.62); }
  [data-sakuga-toast] { animation: mvk-toast 400ms cubic-bezier(.2,1.45,.3,1) both; }
  @keyframes mvk-toast { from { transform: translateX(-20px) scaleX(1.12); } to { transform: none; } }
  [data-sakuga-reward] > div { animation: mvk-star 360ms ease-out both; }
  [data-sakuga-reward] > div:nth-child(2) { animation-delay: 60ms; }
  [data-sakuga-reward] > div:nth-child(3) { animation-delay: 120ms; }
  @keyframes mvk-star { 0% { scale: .35; } 60% { scale: 1.16; } 100% { scale: 1; } }
  [data-sakuga-tip] { position: relative; }
  [data-sakuga-tip]::after {
    content: attr(data-sakuga-tip); display: none; position: absolute; z-index: 4; top: calc(100% + 4px); right: 0;
    padding: 5px 10px; border: 2px solid #1d1a4a; border-radius: 10px; box-shadow: 3px 4px #b8b3ff;
    background: #fff; color: #1d1a4a; font-size: 13px; white-space: nowrap; pointer-events: none;
  }
  [data-sakuga-tip]:focus-visible::after { display: block; }
  @media (hover:hover) { [data-sakuga-tip]:hover::after { display: block; } }
  @media (prefers-reduced-motion: reduce) {
    :is([data-sakuga-action], .mvk-recovery-actions button):active { transform: none !important; }
    [data-sakuga-toast], [data-sakuga-reward] > div { animation: none; }
    [data-sakuga-progress]:has(> sakuga-progress:defined) > :first-child { display: flex; }
    [data-sakuga-progress] > sakuga-progress:defined { display: none; }
  }
`;
