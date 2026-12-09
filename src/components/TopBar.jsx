import { ui, localName } from '../lib/i18n.js';
import { VILLAGE } from '../data/seed.js';
import { PinIcon, CloudIcon, CloudOffIcon } from './Icons.jsx';
import { initials } from './ui.jsx';

const LANG_BTNS = [
  { code: 'hi', label: 'हिन्दी' },
  { code: 'mr', label: 'मराठी' },
  { code: 'en', label: 'English' },
];

export default function TopBar({ lang, setLang, demo, setDemo, pending, online, syncing, extra = null }) {
  const pillClass = online
    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
    : 'bg-amber-100 text-amber-900 ring-amber-300';
  return (
    <header className="sticky top-0 z-30 border-b border-emerald-100 bg-white/95 backdrop-blur">
      <div className="flex items-center justify-between gap-2 px-4 pb-1.5 pt-3">
        <div className="flex min-w-0 items-center">
          <p className="flex items-center gap-1 text-base font-bold text-slate-900">
            <PinIcon className="h-5 w-5 shrink-0 text-emerald-700" />
            <span className="whitespace-nowrap">{ui(lang, 'place')}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex rounded-full bg-slate-100 p-0.5" role="group" aria-label="Language">
            {LANG_BTNS.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                aria-pressed={lang === l.code}
                className={`min-h-[44px] rounded-full px-2.5 text-sm font-medium ${lang === l.code ? 'bg-white text-emerald-800 shadow' : 'text-slate-700'}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-sm font-medium text-white"
          title={ui(lang, 'avatar')}
          aria-label={`${ui(lang, 'avatar')}: ${VILLAGE.ashaName}`}
        >
          {initials(localName(lang, VILLAGE.ashaName))}
        </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-2.5">
        <span
          className={`flex min-h-[40px] min-w-0 flex-1 items-center gap-1.5 truncate rounded-full px-3 text-sm font-medium ring-1 ${pillClass}`}
          aria-live="polite"
        >
          {online ? <CloudIcon className={`h-4 w-4 shrink-0 ${syncing ? 'animate-pulse' : ''}`} /> : <CloudOffIcon className="h-4 w-4 shrink-0" />}
          <span className="truncate">{online ? ui(lang, 'statusOnline', pending) : ui(lang, 'statusOffline', pending)}</span>
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {extra}
          <button
            type="button"
            onClick={() => setDemo(!demo)}
            aria-pressed={demo}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ${demo ? 'bg-emerald-700 text-white ring-emerald-700' : 'bg-white text-slate-700 ring-slate-300'}`}
          >
            <span className={`relative h-3.5 w-6 rounded-full ${demo ? 'bg-white/40' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${demo ? 'left-3' : 'left-0.5'}`} />
            </span>
            {ui(lang, 'demo')}
          </button>
        </div>
      </div>
    </header>
  );
}
