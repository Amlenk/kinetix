import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/* Icons on a 20-unit grid. */
const Icon = ({ children, size = 20 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    {children}
  </svg>
);
export const ScanIcon = () => <Icon><path d="M3 6.5V4.5A1.5 1.5 0 0 1 4.5 3h2M13.5 3h2A1.5 1.5 0 0 1 17 4.5v2M17 13.5v2a1.5 1.5 0 0 1-1.5 1.5h-2M6.5 17h-2A1.5 1.5 0 0 1 3 15.5v-2M6.5 7v6M9 7v6M11 7v6M13.5 7v6" /></Icon>;
export const TorchIcon = () => <Icon><path d="M11 2.5 4.5 11.5H10l-1 6 6.5-9H10z" /></Icon>;
export const SearchIcon = () => <Icon><circle cx="8.8" cy="8.8" r="5.3" /><path d="m12.8 12.8 4 4" /></Icon>;
export const GearIcon = () => <Icon><circle cx="10" cy="10" r="2.6" /><path d="M10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M15.7 4.3l-1.6 1.6M5.9 14.1l-1.6 1.6" /></Icon>;
export const CloseIcon = () => <Icon><path d="m5 5 10 10M15 5 5 15" /></Icon>;
export const PlusIcon = () => <Icon><path d="M10 4v12M4 10h12" /></Icon>;
export const MinusIcon = () => <Icon><path d="M4 10h12" /></Icon>;
export const SwapIcon = () => <Icon size={18}><path d="M4 7h11m-3-3 3 3-3 3M16 13H5m3 3-3-3 3-3" /></Icon>;
export const CheckIcon = () => <Icon><path d="m4.5 10.5 3.7 3.7 7.3-8" strokeWidth="2.2" /></Icon>;
export const PlayIcon = () => <Icon size={18}><path d="M6.5 4.5v11l9-5.5z" fill="currentColor" /></Icon>;
export const PauseIcon = () => <Icon size={18}><path d="M7 5v10M13 5v10" strokeWidth="2.4" /></Icon>;
export const SoundIcon = ({ on }: { on: boolean }) => <Icon size={18}><path d="M4 8v4h2.5L10 15V5L6.5 8Z" />{on ? <path d="M12.5 7.5a3.5 3.5 0 0 1 0 5M14.8 5.5a6.5 6.5 0 0 1 0 9" /> : <path d="m13 8 4 4M17 8l-4 4" />}</Icon>;
export const Chevron = ({ turn = 0 }: { turn?: 0 | 90 | 180 | 270 }) => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 transition-transform" style={{ rotate: `${turn}deg` }}><path d="m7 4 6 6-6 6" /></svg>
);

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; name?: string }[];
  onChange: (value: T) => void;
  className?: string;
}
export function Segmented<T extends string | number>({ label, value, options, onChange, className = '' }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-full bg-raised p-1 ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.name}
          onClick={() => onChange(o.value)}
          className={`min-h-8 flex-1 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors ${o.value === value ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface UnderlineTabsProps<T extends string> {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
  small?: boolean;
}
export function UnderlineTabs<T extends string>({ label, value, options, onChange, small }: UnderlineTabsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-5 overflow-x-auto no-scrollbar">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`shrink-0 border-b-2 whitespace-nowrap transition-colors ${small ? 'min-h-10 text-sm' : 'min-h-11 font-semibold'} ${o.id === value ? 'border-coral text-ink' : 'border-transparent text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="inline-flex min-h-10 items-center gap-2 px-2 text-sm font-medium">
      <span className={`flex h-5 w-9 rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-coral' : 'bg-edge'}`}><span className="size-4 rounded-full bg-white" /></span>
      {label}
    </button>
  );
}

interface NumberFieldProps {
  id?: string;
  label: string;
  value: string;
  onCommit: (n: number) => void;
  /** Lets the field be emptied to zero, for unloaded lifts. */
  allowZero?: boolean;
  /** Shown in muted ink while the field is empty. */
  placeholder?: string;
  /** Called when the field is emptied. Without it, an emptied field goes back to its value. */
  onClear?: () => void;
  className?: string;
}
/** Keeps the reader's keystrokes while focused, so rounding never fights the cursor. */
export function NumberField({ id, label, value, onCommit, allowZero, placeholder, onClear, className = '' }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const fresh = useRef(false);
  return (
    <input
      id={id}
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      className={`field num px-2 text-center placeholder:text-muted ${className}`}
      placeholder={placeholder}
      value={draft ?? value}
      onFocus={(e) => {
        setDraft(value);
        e.currentTarget.select();
        fresh.current = true;
      }}
      onClick={(e) => {
        if (fresh.current) e.currentTarget.select();
        fresh.current = false;
      }}
      onChange={(e) => {
        const text = e.target.value.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 7);
        setDraft(text);
        if (text === '') return onClear?.();
        const n = Number(text);
        if (Number.isFinite(n) && (n > 0 || (allowZero && n === 0))) onCommit(n);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => setDraft(null)}
    />
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  text: string;
  onChange: (n: number) => void;
  fill?: string;
  id?: string;
}
export function Slider({ label, value, min, max, step, text, onChange, fill, id }: SliderProps) {
  const at = ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100;
  return (
    <input id={id} type="range" aria-label={label} aria-valuetext={text} className="slide block" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--at': `${at}%`, ...(fill && { '--fill': fill }) } as CSSProperties} />
  );
}

export function Stepper({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  const button = 'grid size-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink disabled:opacity-40';
  return (
    <div className="flex items-center" role="group" aria-label={label}>
      <button type="button" className={button} aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}><MinusIcon /></button>
      <span className="num w-8 text-center font-medium">{value}</span>
      <button type="button" className={button} aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}><PlusIcon /></button>
    </div>
  );
}

/** Two clicks for anything destructive, without a pop-up. */
export function ConfirmButton({ children, confirm, onConfirm, className = 'pill pill-line' }: { children: ReactNode; confirm: string; onConfirm: () => void; className?: string }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => setAsking(false), 6000);
    return () => clearTimeout(t);
  }, [asking]);
  if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{children}</button>;
  return (
    <span className="inline-flex flex-wrap gap-2">
      <button type="button" autoFocus className="pill bg-coral text-canvas hover:bg-coral-text" onClick={() => { setAsking(false); onConfirm(); }}>{confirm}</button>
      <button type="button" className="pill pill-line" onClick={() => setAsking(false)}>Keep it</button>
    </span>
  );
}

/** Native modal dialog. Content mounts only while open, so it always starts fresh. */
export function Modal({ open, onClose, label, children, className = '' }: { open: boolean; onClose: () => void; label: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const wanted = useRef(open);
  useLayoutEffect(() => {
    wanted.current = open;
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    if (!open && el?.open) el.close();
  }, [open]);
  // The browser reports a close a moment later. By then the next sheet may be open, and it must stay open.
  const closed = () => {
    if (wanted.current && !ref.current?.open) onClose();
  };
  return (
    <dialog ref={ref} aria-label={label} onClose={closed} onClick={(e) => e.target === e.currentTarget && onClose()} className={`m-auto max-h-[88dvh] w-[min(38rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-edge/60 bg-card p-0 ${className}`}>
      {open && children}
    </dialog>
  );
}

export function PageTitle({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        <h1 className="text-4xl leading-tight font-semibold md:text-5xl">{title}</h1>
        {children && <p className="mt-2 text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
