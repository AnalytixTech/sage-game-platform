import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { GAME_META } from '../games';

// ---------------------------------------------------------------- icons

const PATHS: Record<string, string> = {
  apps: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  overview: 'M3 12l9-8 9 8M5 10v10h14V10',
  key: 'M15 7a4 4 0 11-3.9 5H3v3h3v3h3v-3h2.1A4 4 0 0115 7zM16 10h.01',
  games: 'M6 8h12a4 4 0 014 4v2a3 3 0 01-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 012 14v-2a4 4 0 014-4zM8 10v4M6 12h4M16 11h.01M18 13h.01',
  webhook: 'M10 14a4 4 0 107-2.6M14 10a4 4 0 10-7 2.6M9 17l-2 3M15 17l2 3M12 6V3',
  quiz: 'M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01M12 22a10 10 0 100-20 10 10 0 000 20z',
  palette: 'M12 22a10 10 0 1110-10c0 2.8-2.2 4-4 4h-2a2 2 0 00-1.4 3.4A1.6 1.6 0 0112 22zM7.5 10.5h.01M10.5 7h.01M15 7.5h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-2.9-1.2l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00-1.2-2.9H3a2 2 0 010-4h.1a1.7 1.7 0 001.2-2.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 002.9-1.2V3a2 2 0 014 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 001.2 2.9H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z',
  book: 'M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5zM4 19.5A2.5 2.5 0 006.5 22H20v-5',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M4.5 12.5l5 5L19.5 7',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  external: 'M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M17.9 17.9A10 10 0 0112 20c-7 0-11-8-11-8a18.5 18.5 0 015.1-5.9M9.9 4.2A9.1 9.1 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.2 3.2M14.1 14.1a3 3 0 11-4.2-4.2M1 1l22 22',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01',
  chevron: 'M9 5l7 7-7 7',
  chevronDown: 'M5 9l7 7 7-7',
  back: 'M15 5l-7 7 7 7',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  trophy: 'M8 4h8v5a4 4 0 01-8 0zM8 6H4a3 3 0 004 4M16 6h4a3 3 0 01-4 4M12 13v4M8 21h8M9 17h6v4H9z',
  refresh: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  team: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20a7 7 0 0114 0M16 4.5a3.5 3.5 0 010 6.5M18 14a6 6 0 014 6',
  phone: 'M7 2h10v20H7zM11 18h2',
  tablet: 'M5 2h14v20H5zM11 18.5h2',
  monitor: 'M2 4h20v13H2zM8 21h8M12 17v4',
  rotate: 'M3 9h12v12H3zM15 3a6 6 0 016 6v3M18.5 9.5L21 12l2-2.5',
  expand: 'M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6',
  download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The SageGames logo mark: four game tiles, one turned into a seed. Same as public/logo-mark.svg. */
export function BrandMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden focusable="false">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#6d5efc" />
      <circle cx="48" cy="16" r="14" fill="#22c3a6" />
      <rect x="2" y="34" width="28" height="28" rx="8" fill="#f6b23c" />
      <rect x="34" y="34" width="28" height="28" rx="8" fill="#ef5b7b" />
    </svg>
  );
}

/** The logo mark with the product name beside it. */
export function BrandLockup({ sub = 'Developers' }: { sub?: string }) {
  return (
    <>
      <span className="brand-mark"><BrandMark /></span>
      <span className="brand-name">
        <strong>SageGames</strong>
        {sub && <small>{sub}</small>}
      </span>
    </>
  );
}

/** A game's tile: its colour with its white line art. Unknown games get a plain tile with their initial. */
export function GameTile({ gameId, size = 40, radius, title }: { gameId: string; size?: number; radius?: number; title?: string }) {
  const meta = GAME_META[gameId];
  const r = radius ?? Math.round(size * 0.28);
  const art = Math.round(size * 0.66);
  return (
    <span
      className="game-tile"
      title={title}
      style={{ width: size, height: size, borderRadius: r, background: meta ? `linear-gradient(140deg, ${meta.color}, ${meta.shade})` : 'var(--surface-3)' }}
    >
      {meta ? (
        // A fixed drawing from games.ts, never user input.
        <svg width={art} height={art} viewBox="0 0 64 64" aria-hidden dangerouslySetInnerHTML={{ __html: meta.art }} />
      ) : (
        <span aria-hidden style={{ fontWeight: 700, fontSize: size * 0.4 }}>{(title ?? gameId).replace(/^game_/, '').slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}

/** A round initial, for the signed-in account. */
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span className="avatar" aria-hidden style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// ---------------------------------------------------------------- toasts

type Tone = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const push = useCallback((message: string, tone: Tone = 'success') => {
    const id = ++next.current;
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            <Icon name={t.tone === 'error' ? 'close' : 'check'} size={16} />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

// ---------------------------------------------------------------- modal

export function Modal({
  open,
  onClose,
  title,
  children,
  dismissable = true,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  dismissable?: boolean;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  // Callers pass inline handlers, so read the latest ones from a ref: re-running the focus effect on
  // every parent render would yank focus out of the field being typed in.
  const latest = useRef({ onClose, dismissable });
  latest.current = { onClose, dismissable };
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const root = dialog.current;
    (root?.querySelector<HTMLElement>('input, textarea, select') ?? root?.querySelector<HTMLElement>('button, [tabindex]'))?.focus();
    const onKey = (e: KeyboardEvent) => latest.current.dismissable && e.key === 'Escape' && latest.current.onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => dismissable && e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={dialog}>
        <div className="row between">
          <h2>{title}</h2>
          {dismissable && (
            <button className="icon-button" aria-label="Close" onClick={onClose}>
              <Icon name="close" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- controls

/** One choice out of a few, side by side. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string, IconName?])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="segmented">
      {options.map(([v, text, icon]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {icon && <Icon name={icon} size={15} />}
          {text}
        </button>
      ))}
    </div>
  );
}

/** An on/off setting with its explanation. */
export function Switch({ checked, onChange, label, children }: { checked: boolean; onChange: (on: boolean) => void; label: string; children?: ReactNode }) {
  return (
    <label className="switch">
      <span className="switch-text">
        <span>{label}</span>
        {children && <span className="hint">{children}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <i aria-hidden />
    </label>
  );
}

// ---------------------------------------------------------------- misc

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="ghost small"
      onClick={() =>
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })
      }
    >
      <Icon name={copied ? 'check' : 'copy'} size={14} />
      {copied ? 'Copied' : label}
    </button>
  );
}

/** Placeholder blocks while data loads. */
export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="stack" aria-busy="true">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton" style={{ width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

/** A tiny line chart (no chart library). */
export function Sparkline({ values, height = 44 }: { values: number[]; height?: number }) {
  const width = 200;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(height - 4 - (v / max) * (height - 8)).toFixed(1)}`).join(' ');
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
      {values.length > 0 && <polyline points={`0,${height} ${points} ${width},${height}`} className="spark-fill" />}
      {values.length > 0 && <polyline points={points} className="spark-line" />}
    </svg>
  );
}
