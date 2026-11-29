import React, { useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../../constants/theme';
import type { WorksheetPart, WorksheetProgress } from './unitWorksheet';

type Props = {
  parts: WorksheetPart[];
  progress: WorksheetProgress;
  disabled: boolean;
  onChange: (progress: WorksheetProgress) => void;
  onChoose: (label: string) => void;
};

export function WorksheetCards({ parts, progress, disabled, onChange, onChoose }: Props) {
  const { order, completed } = progress;
  const skipped = parts.filter(part => !order.includes(part.label) && !completed.includes(part.label)).length;
  const drag = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null);
  const [target, setTarget] = useState<string>();
  const [menu, setMenu] = useState<string>();
  const [removed, setRemoved] = useState<{ label: string; index: number }>();
  const [announcement, setAnnouncement] = useState('');
  const labelAt = (event: React.PointerEvent<HTMLButtonElement>) => {
    const list = event.currentTarget.closest('[data-worksheet-card-list]');
    const destination = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-worksheet-part]');
    return destination && list?.contains(destination) ? destination.dataset.worksheetPart : undefined;
  };
  const swap = (first: string, second?: string) => {
    if (disabled || !second || first === second || !order.includes(second)) return;
    onChange({ ...progress, order: order.map(label => label === first ? second : label === second ? first : label) });
    setAnnouncement('Đã đổi chỗ ý ' + first + ' và ý ' + second + '.');
    setMenu(undefined);
  };
  const remove = (label: string) => {
    setRemoved({ label, index: order.indexOf(label) });
    onChange({ ...progress, order: order.filter(item => item !== label) });
    setAnnouncement('Đã bỏ ý ' + label + '.');
    setMenu(undefined);
  };
  return <section aria-label="Các ý của bài" style={styles.section}>
    <div style={styles.heading}>Em muốn làm ý nào?</div>
    <div role="status" style={styles.caption}>
      Đã làm {completed.length}/{parts.length} ý
      {skipped > 0 ? ' · Bỏ qua ' + skipped + ' ý' : ''}
    </div>
    {order.length > 1 ? <div style={styles.caption}>Chạm thẻ để làm. Giữ và kéo thẻ lên thẻ khác để đổi chỗ.</div> : null}
    <div data-worksheet-card-list style={styles.list}>
      {order.map(label => {
        const part = parts.find(item => item.label === label);
        if (!part) return null;
        const done = completed.includes(label);
        return <div key={label} data-worksheet-part={label} style={{ ...styles.tile, ...(target === label ? styles.target : {}) }}>
          <button type="button" aria-label={'Làm ý ' + label + (done ? ' · Đã xong' : '')} disabled={disabled} title={part.text}
            style={styles.cardButton} onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              drag.current = null;
              if (order.length < 2) return;
              drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              const movement = drag.current;
              if (!movement || movement.pointer !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              if (!movement.moved && Math.hypot(event.clientX - movement.x, event.clientY - movement.y) < 8) return;
              movement.moved = true;
              const hover = labelAt(event);
              setTarget(hover === label ? undefined : hover);
            }}
            onPointerUp={event => {
              if (drag.current?.pointer !== event.pointerId) return;
              if (drag.current.moved) swap(label, labelAt(event));
              setTarget(undefined);
            }}
            onPointerCancel={() => { drag.current = null; setTarget(undefined); }}
            onLostPointerCapture={() => setTarget(undefined)}
            onClick={event => {
              if (event.detail === 0 || !drag.current?.moved) onChoose(label);
              drag.current = null;
            }}>
            <span>Ý {label}</span>
            {done ? <Ionicons name="checkmark-circle" size={18} color="#31603A" accessible={false} /> : null}
          </button>
          <button type="button" aria-label={'Thao tác với ý ' + label} aria-expanded={menu === label}
            disabled={disabled} style={styles.menuButton} onClick={() => setMenu(menu === label ? undefined : label)}>
            <Ionicons name="ellipsis-horizontal" size={17} color="#513518" accessible={false} />
          </button>
        </div>;
      })}
    </div>
    {!order.length ? <div style={styles.caption}>Em đã bỏ hết các ý trong lượt này.</div> : null}
    {menu ? <div role="group" aria-label={'Thao tác ý ' + menu} style={styles.options}>
      {order.filter(label => label !== menu).map(label => <button key={label} type="button" style={styles.action}
        onClick={() => swap(menu, label)}>Đổi với ý {label}</button>)}
      <button type="button" style={styles.action} onClick={() => remove(menu)}>Bỏ ý này</button>
    </div> : null}
    {removed && !order.includes(removed.label) ? <div style={styles.caption}>
      Đã bỏ ý {removed.label}. <button type="button" style={styles.action} disabled={disabled} onClick={() => {
        const restored = [...order];
        restored.splice(removed.index, 0, removed.label);
        onChange({ ...progress, order: restored });
        setRemoved(undefined);
        setAnnouncement('Đã đưa ý ' + removed.label + ' trở lại.');
      }}>Hoàn tác</button>
    </div> : null}
    <div aria-live="polite" style={styles.screenReader}>{announcement}</div>
  </section>;
}

const styles = {
  section: { display: 'grid', gap: 8 },
  heading: { color: COLORS.textPrimary, fontFamily: FONTS.extraBold, fontSize: 18 },
  caption: { color: COLORS.textSecondary, fontFamily: FONTS.regular, fontSize: 13, lineHeight: 1.5 },
  list: { display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 3 },
  tile: { display: 'flex', minWidth: 65, alignItems: 'stretch', border: '1px solid #AE8055', borderRadius: 9,
    background: 'repeating-linear-gradient(174deg, transparent 0 7px, #79441613 8px 9px), linear-gradient(#FFE8BD, #EFCB94)',
    boxShadow: '0 3px 0 #A5784C' },
  target: { outline: '3px solid ' + COLORS.primaryDark, outlineOffset: 1 },
  cardButton: { color: '#513518', background: 'transparent', border: 0, borderRadius: 7, padding: '4px 8px',
    minHeight: 48, minWidth: 42, display: 'flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap',
    fontFamily: FONTS.extraBold, fontSize: 16, cursor: 'grab', touchAction: 'none', userSelect: 'none' },
  menuButton: { background: 'transparent', border: 0, borderRadius: 7, padding: '6px 4px', minWidth: 32, cursor: 'pointer' },
  options: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  action: { border: '1px solid ' + COLORS.border, borderRadius: 7, background: COLORS.surface, color: COLORS.primaryDark,
    fontFamily: FONTS.bold, padding: '4px 8px', minHeight: 36, cursor: 'pointer' },
  screenReader: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' },
} satisfies Record<string, React.CSSProperties>;
