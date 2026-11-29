// Shared visual primitives for the light theme.
// Calm colours (emerald / teal / sky) by default; red and amber are kept
// for emergencies only (high-risk, overdue, delivery near, offline).
import { ui } from '../lib/i18n.js';

export const TONE = {
  normal: { border: 'border-l-teal-400', badge: 'bg-teal-50 text-teal-800 ring-teal-200', soft: 'bg-teal-50' },
  info: { border: 'border-l-sky-400', badge: 'bg-sky-50 text-sky-800 ring-sky-200', soft: 'bg-sky-50' },
  primary: { border: 'border-l-emerald-400', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200', soft: 'bg-emerald-50' },
  due: { border: 'border-l-amber-400', badge: 'bg-amber-50 text-amber-800 ring-amber-300', soft: 'bg-amber-50' },
  risk: { border: 'border-l-red-500', badge: 'bg-red-50 text-red-700 ring-red-200', soft: 'bg-red-50' },
  neutral: { border: 'border-l-slate-300', badge: 'bg-slate-100 text-slate-700 ring-slate-200', soft: 'bg-slate-50' },
};

export function Card({ tone, className = '', children, as: Tag = 'section', ...rest }) {
  const border = tone ? `border-l-4 ${TONE[tone].border}` : '';
  return (
    <Tag className={`rounded-2xl bg-white p-4 shadow-[0_2px_10px_rgba(15,118,110,0.07)] ring-1 ring-slate-100 ${border} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/** Devanagari heading with a small English subtitle underneath. */
export function Title({ lang, k, args = [], right, size = 'text-xl', className = '' }) {
  const main = ui(lang, k, ...args);
  const sub = ui('en', k, ...args);
  return (
    <div className={`flex items-start justify-between gap-2 ${className}`}>
      <div className="min-w-0">
        <h2 className={`${size} font-bold leading-snug text-slate-900`}>{main}</h2>
        {lang !== 'en' && sub !== main && <p className="text-xs font-normal uppercase tracking-wide text-slate-500">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${TONE[tone].badge} ${className}`}>
      {children}
    </span>
  );
}

const BTN = {
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  soft: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100',
  outline: 'bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50',
  info: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
  dangerSoft: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  amber: 'bg-amber-500 text-white hover:bg-amber-600 shadow-sm',
};

export function Btn({ variant = 'primary', className = '', children, as: Tag = 'button', ...rest }) {
  const props = Tag === 'button' ? { type: 'button', ...rest } : rest;
  return (
    <Tag
      className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-base font-medium transition active:scale-[0.98] disabled:opacity-40 ${BTN[variant]} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}

export const initials = (name) => String(name).split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export function Avatar({ name, tone = 'primary', size = 'h-11 w-11 text-base' }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-medium ${size} ${TONE[tone].badge} ring-1`} aria-hidden>
      {initials(name)}
    </span>
  );
}

export function ProgressBar({ percent, tone = 'primary' }) {
  const color = tone === 'risk' ? 'bg-red-400' : tone === 'due' ? 'bg-amber-400' : 'bg-gradient-to-r from-teal-400 to-emerald-500';
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

/** Animated waveform bars; flat when idle. */
export function Waveform({ active, level = 0, bars = 18, className = '' }) {
  return (
    <div className={`flex h-10 items-center justify-center gap-1 ${className}`} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className={`w-1.5 rounded-full ${active ? 'animate-wave bg-emerald-500' : 'bg-emerald-200'}`}
          style={{
            height: active ? `${30 + ((i * 37) % 70) * Math.max(0.4, level + 0.3)}%` : '20%',
            animationDelay: `${(i % 6) * 0.09}s`,
          }}
        />
      ))}
    </div>
  );
}
