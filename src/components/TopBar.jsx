import { ui, localName } from '../lib/i18n.js';
import { VILLAGE } from '../data/seed.js';
import { PinIcon, CloudIcon, CloudOffIcon } from './Icons.jsx';
import { initials } from './ui.jsx';

const LANG_BTNS = [
  { code: 'hi', label: 'हिं' },
  { code: 'mr', label: 'MR' },
  { code: 'en', label: 'EN' },
];

export default function TopBar({ lang, setLang, demo, setDemo, pending, online, syncing, extra = null }) {
  const pillClass = online
    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
    : 'bg-amber-100 text-amber-900 ring-amber-300';
  return (
    <header className="sticky top-0 z-30 border-b border-emerald-100 bg-white/95 backdrop-blur">
      <div className="flex items-center justify-between gap-2 px-4 pb-1.5 pt-3">
        <div className="flex min-w-0 items-center">
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-emerald-700">{ui(lang, 'fieldUnit')}</p>
            <p className="flex items-center gap-0.5 text-[15px] font-bold text-slate-900">
              <PinIcon className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="whitespace-nowrap">{ui(lang, 'place')}</span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex rounded-full bg-slate-100 p-0.5" role="group" aria-label="Language">
            {LANG_BTNS.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                aria-pressed={lang === l.code}
                className={`min-h-[36px] min-w-[32px] rounded-full px-1 text-xs font-medium ${lang === l.code ? 'bg-white text-emerald-700 shadow' : 'text-slate-600'}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 text-sm font-medium text-white shadow"
          title={ui(lang, 'avatar')}
          aria-label={`${ui(lang, 'avatar')}: ${VILLAGE.ashaName}`}
        >
          {initials(localName(lang, VILLAGE.ashaName))}
        </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-2.5">
        <span
          className={`flex min-h-[36px] min-w-0 flex-1 items-center gap-1.5 truncate rounded-full px-3 text-xs font-medium ring-1 ${pillClass}`}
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
            className={`flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ${demo ? 'bg-cyan-600 text-white ring-cyan-600' : 'bg-white text-slate-700 ring-slate-300'}`}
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
