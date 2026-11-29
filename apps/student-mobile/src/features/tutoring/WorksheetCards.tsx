import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../../constants/theme';
import type { WorksheetPart, WorksheetProgress } from './unitWorksheet';

export type WorksheetCardsProps = {
  parts: WorksheetPart[];
  progress: WorksheetProgress;
  disabled: boolean;
  onChange: (progress: WorksheetProgress) => void;
  onChoose: (label: string) => void;
};

type CardDrag = {
  label: string;
  pointerId: number;
  box: DOMRect;
  zoom: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  startedAt: number;
  lifted: boolean;
};

const removeTarget = 'remove';

function moveCard(node: HTMLDivElement | null, drag: CardDrag) {
  if (node) node.style.transform = `translate3d(${(drag.x - drag.startX) / drag.zoom}px, ${(drag.y - drag.startY) / drag.zoom}px, 0)`;
}

function CardLabel({ label, done }: { label: string; done: boolean }) {
  return <>
    <span>Ý {label}</span>
    {done ? <Ionicons name="checkmark-circle" size={18} color="#31603A" accessible={false} aria-hidden /> : null}
  </>;
}

export function WorksheetCards({ parts, progress, disabled, onChange, onChoose }: WorksheetCardsProps) {
  const { order, completed, removed } = progress;
  const latestRemoval = removed.at(-1);
  const skipped = parts.filter(part => !order.includes(part.label) && !completed.includes(part.label)).length;
  const instructions = useId();
  const list = useRef<HTMLUListElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const floating = useRef<HTMLDivElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<CardDrag>(null);
  const suppressedClick = useRef<string>(null);
  const restoredFocus = useRef<string>(null);
  const focusUndo = useRef(false);
  const [lifted, setLifted] = useState<Pick<CardDrag, 'label' | 'box' | 'zoom'>>();
  const [target, setTarget] = useState<string>();
  const [menu, setMenu] = useState<string>();
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (restoredFocus.current) {
      focusCard(list.current, restoredFocus.current);
      restoredFocus.current = null;
    } else if (focusUndo.current) {
      undoButton.current?.focus({ preventScroll: true });
      focusUndo.current = false;
    }
  }, [order]);

  const targetAt = (event: React.PointerEvent<HTMLButtonElement>) => {
    const element = document.elementFromPoint(event.clientX, event.clientY);
    if (element && tray.current?.contains(element)) return removeTarget;
    const destination = element?.closest<HTMLElement>('[data-worksheet-part]');
    return destination && list.current?.contains(destination) ? destination.dataset.worksheetPart : undefined;
  };
  const endDrag = () => {
    if (drag.current?.lifted) suppressedClick.current = drag.current.label;
    drag.current = null;
    setLifted(undefined);
    setTarget(undefined);
  };
  const swap = (first: string, second?: string) => {
    if (disabled || !second || first === second || !order.includes(second)) return;
    onChange({ ...progress, order: order.map(label => label === first ? second : label === second ? first : label) });
    setAnnouncement('Đã đổi chỗ ý ' + first + ' và ý ' + second + '.');
  };
  const remove = (label: string) => {
    const index = order.indexOf(label);
    if (disabled || index < 0) return;
    focusUndo.current = true;
    onChange({ ...progress, order: order.filter(item => item !== label), removed: [...removed, { label, index }] });
    setAnnouncement('Đã bỏ ý ' + label + '.');
  };
  const undo = (all: boolean) => {
    if (disabled || !latestRemoval) return;
    const restored = [...order];
    for (const { label, index } of (all ? [...removed].reverse() : [latestRemoval])) {
      restored.splice(index, 0, label);
    }
    restoredFocus.current = latestRemoval.label;
    onChange({ ...progress, order: restored, removed: all ? [] : removed.slice(0, -1) });
    setAnnouncement(all ? 'Đã đưa tất cả các ý trở lại.' : 'Đã đưa ý ' + latestRemoval.label + ' trở lại.');
  };

  return <section aria-label="Các ý của bài" style={styles.section} onKeyDown={event => {
    if (event.key !== 'Escape' || (!drag.current && !menu)) return;
    event.preventDefault();
    if (drag.current) { suppressedClick.current = drag.current.label; endDrag(); }
    if (menu) { focusCard(list.current, menu); setMenu(undefined); }
  }}>
    <div style={styles.heading}>Em muốn làm ý nào?</div>
    <div role="status" style={styles.caption}>
      Đã làm {completed.length}/{parts.length} ý
      {skipped > 0 ? ' · Bỏ qua ' + skipped + ' ý' : ''}
    </div>
    {order.length ? <div id={instructions} style={styles.caption}>
      Chạm thẻ để làm. Kéo để đổi chỗ hoặc bỏ ý. Giữ thẻ rồi thả tại chỗ để xem thao tác.
      <span style={styles.screenReader}> Dùng Shift và F10 để mở thao tác bằng bàn phím.</span>
    </div> : null}
    <ul ref={list} role="list" style={styles.list}>
      {order.map(label => {
        const part = parts.find(item => item.label === label);
        if (!part) return null;
        const done = completed.includes(label);
        return <li key={label} data-worksheet-part={label} style={lifted?.label === label ? styles.emptySlot : undefined}>
          <button type="button" aria-label={'Làm ý ' + label + (done ? ' · Đã xong' : '')} disabled={disabled} title={part.text}
            aria-describedby={instructions} aria-keyshortcuts="Shift+F10"
            style={{ ...styles.wood, ...styles.cardButton, ...(target === label ? styles.target : {}),
              ...(lifted?.label === label ? styles.hiddenCard : {}) }}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0 || drag.current) return;
              suppressedClick.current = null;
              setMenu(undefined);
              // Pointer and rectangle coordinates already include the Student Web root zoom.
              const zoom = document.body.currentCSSZoom || Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
              drag.current = {
                label, pointerId: event.pointerId, box: event.currentTarget.getBoundingClientRect(),
                zoom,
                startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
                startedAt: event.timeStamp, lifted: false,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              const movement = drag.current;
              if (!movement || movement.pointerId !== event.pointerId) return;
              if (!movement.lifted && Math.hypot(event.clientX - movement.startX, event.clientY - movement.startY) < 8) return;
              const hover = targetAt(event);
              movement.x = event.clientX;
              movement.y = event.clientY;
              if (!movement.lifted) {
                movement.lifted = true;
                setLifted({ label, box: movement.box, zoom: movement.zoom });
              }
              moveCard(floating.current, movement);
              setTarget(hover === label ? undefined : hover);
            }}
            onPointerUp={event => {
              const movement = drag.current;
              if (movement?.pointerId !== event.pointerId) return;
              const destination = targetAt(event);
              if (movement.lifted) {
                if (destination === removeTarget) remove(label);
                else swap(label, destination);
              } else if (destination !== label || event.timeStamp - movement.startedAt >= 500) {
                suppressedClick.current = label;
                if (destination === label && !disabled) setMenu(label);
              }
              endDrag();
            }}
            onPointerCancel={event => {
              if (drag.current?.pointerId === event.pointerId) endDrag();
            }}
            onLostPointerCapture={event => {
              if (drag.current?.pointerId === event.pointerId) {
                suppressedClick.current = label;
                endDrag();
              }
            }}
            onContextMenu={event => {
              event.preventDefault();
              if (!drag.current) setMenu(label);
            }}
            onKeyDown={event => {
              if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
              event.preventDefault();
              setMenu(label);
            }}
            onClick={event => {
              if (event.detail === 0 || suppressedClick.current !== label) onChoose(label);
              suppressedClick.current = null;
            }}>
            <CardLabel label={label} done={done} />
          </button>
        </li>;
      })}
    </ul>
    {lifted ? createPortal(<>
      <div ref={tray} aria-hidden data-testid="worksheet-remove-target"
        style={{ ...styles.removeTray, ...(target === removeTarget ? styles.activeTray : {}) }}>
        <Ionicons name="trash-outline" size={21} color="#94352B" accessible={false} aria-hidden />
        Bỏ ý này
      </div>
      <div ref={node => { floating.current = node; if (drag.current) moveCard(node, drag.current); }}
        aria-hidden data-testid="worksheet-lifted-card" style={{
          ...styles.wood, ...styles.floating, top: lifted.box.top / lifted.zoom, left: lifted.box.left / lifted.zoom,
          width: lifted.box.width / lifted.zoom, height: lifted.box.height / lifted.zoom,
        }}>
        <CardLabel label={lifted.label} done={completed.includes(lifted.label)} />
      </div>
    </>, document.body) : null}
    {!order.length ? <div style={styles.caption}>Em đã bỏ hết các ý trong lượt này.</div> : null}
    {menu ? <div key={menu} role="group" aria-label={'Thao tác ý ' + menu} tabIndex={-1}
      ref={focusOptions} style={styles.options}>
      {order.filter(label => label !== menu).map(label => <button key={label} type="button" style={styles.action}
        disabled={disabled} onClick={() => {
          restoredFocus.current = menu;
          swap(menu, label);
          setMenu(undefined);
        }}>Đổi với ý {label}</button>)}
      <button type="button" style={styles.action} disabled={disabled} onClick={() => { remove(menu); setMenu(undefined); }}>
        Bỏ ý này
      </button>
      <button type="button" style={styles.action} onClick={() => { focusCard(list.current, menu); setMenu(undefined); }}>Đóng thao tác</button>
    </div> : null}
    {latestRemoval ? <div style={styles.undoActions}>
      <span style={styles.caption}>Đã bỏ ý {latestRemoval.label}.</span>
      <button ref={undoButton} type="button" style={styles.action} disabled={disabled} onClick={() => undo(false)}>Hoàn tác</button>
      {removed.length > 1 ? <button type="button" style={styles.action} disabled={disabled}
        onClick={() => undo(true)}>Hoàn tác tất cả</button> : null}
    </div> : null}
    <div aria-live="polite" style={styles.screenReader}>{announcement}</div>
  </section>;
}

function focusCard(list: HTMLUListElement | null, label: string) {
  list?.querySelector<HTMLButtonElement>(`[data-worksheet-part="${label}"] button`)?.focus({ preventScroll: true });
}

function focusOptions(node: HTMLDivElement | null) {
  node?.focus({ preventScroll: true });
}

const styles = {
  section: { display: 'grid', gap: 8 },
  heading: { color: COLORS.textPrimary, fontFamily: FONTS.extraBold, fontSize: 18 },
  caption: { color: COLORS.textSecondary, fontFamily: FONTS.regular, fontSize: 13, lineHeight: 1.5 },
  list: { display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 0 3px', margin: 0, listStyle: 'none' },
  wood: { display: 'flex', boxSizing: 'border-box', alignItems: 'center', justifyContent: 'center', gap: 4,
    border: '1px solid #AE8055', borderRadius: 9, padding: '4px 10px', minHeight: 48, minWidth: 68,
    color: '#513518', fontFamily: FONTS.extraBold, fontSize: 16, whiteSpace: 'nowrap',
    background: 'repeating-linear-gradient(174deg, transparent 0 7px, #79441613 8px 9px), linear-gradient(#FFE8BD, #EFCB94)',
    boxShadow: '0 3px 0 #A5784C' },
  emptySlot: { borderRadius: 9, outline: '1px dashed #AE8055', outlineOffset: -1 },
  hiddenCard: { opacity: 0 },
  target: { outline: '3px solid ' + COLORS.primaryDark, outlineOffset: 1 },
  cardButton: { cursor: 'grab', touchAction: 'none', userSelect: 'none', WebkitTouchCallout: 'none' },
  floating: { position: 'fixed', pointerEvents: 'none', zIndex: 1101, willChange: 'transform',
    boxShadow: '0 3px 0 #A5784C, 0 8px 18px #39240555' },
  removeTray: { position: 'fixed', zIndex: 1100, bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
    left: '50%', transform: 'translateX(-50%)', minHeight: 56, boxSizing: 'border-box', maxWidth: 'calc(100% - 32px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '8px 24px',
    background: '#FFF5F2', color: '#94352B', border: '2px dashed #B45A4A', borderRadius: 14,
    fontFamily: FONTS.extraBold, boxShadow: '0 3px 14px #39240522' },
  activeTray: { background: '#FFDAD1', borderStyle: 'solid' },
  options: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  undoActions: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  action: { border: '1px solid ' + COLORS.border, borderRadius: 7, background: COLORS.surface, color: COLORS.primaryDark,
    fontFamily: FONTS.bold, padding: '4px 8px', minHeight: 44, cursor: 'pointer' },
  screenReader: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' },
} satisfies Record<string, React.CSSProperties>;
