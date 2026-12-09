// Web (desktop) layout chrome: left sidebar + slim top bar.
import { ui, localName } from '../lib/i18n.js';
import { VILLAGE } from '../data/seed.js';
import { MicIcon, UsersIcon, SyringeIcon, DocIcon, PinIcon, CloudIcon, CloudOffIcon } from './Icons.jsx';
import { initials } from './ui.jsx';
import { LogoutButton } from './Account.jsx';

const NAV = [
  { id: 'awaaz', k: 'navAwaaz', Icon: MicIcon },
  { id: 'mareez', k: 'navMareez', Icon: UsersIcon },
  { id: 'teeka', k: 'navTeeka', Icon: SyringeIcon },
  { id: 'report', k: 'navReport', Icon: DocIcon },
];
const LANGS = [{ code: 'hi', label: 'हिन्दी' }, { code: 'mr', label: 'मराठी' }, { code: 'en', label: 'English' }];

export function Sidebar({ lang, setLang, active, onNav, badges = {}, demo, setDemo, pending, online, syncing, listening, micDisabled, onMic, onLogout, children }) {
  return (
    <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-emerald-100 bg-white/90 p-4 backdrop-blur" aria-label={ui(lang, 'sideNav')}>
      <div>
        <p className="text-xl font-bold text-emerald-700">Asha-Awaaz</p>
        <p className="mt-1 flex items-center gap-1 text-base font-medium text-slate-800"><PinIcon className="h-4 w-4 text-emerald-700" /> {ui(lang, 'place')}</p>
      </div>

      <button
        type="button"
        onClick={onMic}
        disabled={micDisabled}
        aria-pressed={listening}
        className={`flex min-h-[52px] items-center gap-3 rounded-2xl px-3 text-left font-medium text-white shadow-sm transition disabled:opacity-40 ${listening ? 'bg-emerald-800' : 'bg-emerald-700 hover:bg-emerald-800'}`}
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><MicIcon className="h-5 w-5" /></span>
        <span className="leading-tight">
          <span className="block">{listening ? ui(lang, 'listening') : ui(lang, 'speakNow')}</span>
          <span className="block text-xs font-normal text-emerald-50">{ui(lang, 'shortcutHint')}</span>
        </span>
      </button>

      <nav aria-label={ui(lang, 'sideNav')}>
        <ul className="flex flex-col gap-1">
          {NAV.map(({ id, k, Icon }) => {
            const on = active === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onNav(id)}
                  aria-current={on ? 'page' : undefined}
                  className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-base font-medium transition ${on ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="flex-1">{ui(lang, k)}</span>
                  {badges[id] > 0 && <span className="min-w-[22px] rounded-full bg-red-500 px-1.5 text-center text-xs font-medium leading-[22px] text-white">{badges[id]}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex flex-col gap-2 border-t border-slate-100 pt-4">
        <div className="flex rounded-full bg-slate-100 p-0.5" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={`min-h-[44px] flex-1 rounded-full text-sm font-medium ${lang === l.code ? 'bg-white text-emerald-800 shadow' : 'text-slate-700 hover:text-slate-900'}`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <span
          className={`flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ${online ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-amber-100 text-amber-900 ring-amber-300'}`}
          aria-live="polite"
        >
          {online ? <CloudIcon className={`h-4 w-4 ${syncing ? 'animate-pulse' : ''}`} /> : <CloudOffIcon className="h-4 w-4" />}
          {online ? ui(lang, 'statusOnline', pending) : ui(lang, 'statusOffline', pending)}
        </span>
        <button
          type="button"
          onClick={() => setDemo(!demo)}
          aria-pressed={demo}
          className={`flex min-h-[40px] items-center justify-center gap-2 rounded-full px-3 text-sm font-medium ring-1 ${demo ? 'bg-emerald-700 text-white ring-emerald-700' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}
        >
          <span className={`relative h-3.5 w-6 rounded-full ${demo ? 'bg-white/40' : 'bg-slate-300'}`}>
            <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${demo ? 'left-3' : 'left-0.5'}`} />
          </span>
          {ui(lang, 'demo')}
        </button>
      </div>

      <div className="mt-auto space-y-3 pt-2">
        {children}
        <LogoutButton lang={lang} onClick={onLogout} className="w-full" />
      </div>
    </aside>
  );
}

export function WebTopBar({ lang, title, right }) {
  return (
    <header className="sticky top-0 z-30 flex min-h-[56px] items-center justify-between gap-3 border-b border-emerald-100 bg-white/90 px-6 backdrop-blur">
      <h1 className="text-lg font-bold text-slate-900">{title}</h1>
      <div className="flex items-center gap-2">
        {right}
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-700 text-sm font-medium text-white" aria-label={`${ui(lang, 'avatar')}: ${VILLAGE.ashaName}`}>
          {initials(localName(lang, VILLAGE.ashaName))}
        </span>
      </div>
    </header>
  );
}
