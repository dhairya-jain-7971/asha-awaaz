import { LANGS, ui } from '../lib/i18n.js';
import { CloudIcon, CloudOffIcon } from './Icons.jsx';
import { VILLAGE } from '../data/seed.js';

export function SyncBadge({ pending, online, syncing, lang }) {
  if (!online) {
    return (
      <span className="flex items-center gap-1 rounded-full bg-gray-800 px-3 py-1 text-sm font-bold text-white" title={ui(lang, 'offline')}>
        <CloudOffIcon /> {pending > 0 ? pending : ''} <span className="sr-only">{ui(lang, 'syncPending')}</span>
      </span>
    );
  }
  if (pending > 0 || syncing) {
    return (
      <span className="flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-black" title={ui(lang, 'syncPending')} aria-live="polite">
        <CloudIcon className="h-5 w-5 animate-pulse" /> {pending} <span className="sr-only">{ui(lang, 'syncPending')}</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 rounded-full bg-green-700 px-3 py-1 text-sm font-bold text-white" title={ui(lang, 'synced')}>
      <CloudIcon /> ✓
    </span>
  );
}

export default function Header({ lang, setLang, demo, setDemo, pending, online, syncing, onReport }) {
  return (
    <header className="sticky top-0 z-20 bg-saffron-700 text-white shadow-md">
      <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold leading-tight tracking-tight">Asha-Awaaz</h1>
          <p className="truncate text-xs text-orange-100">{ui(lang, 'village')}: {VILLAGE.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <SyncBadge pending={pending} online={online} syncing={syncing} lang={lang} />
          <button
            type="button"
            onClick={() => setDemo(!demo)}
            aria-pressed={demo}
            className={`rounded-full border-2 border-white px-3 py-1 text-sm font-bold ${demo ? 'bg-white text-saffron-700' : 'text-white'}`}
          >
            {ui(lang, 'demo')}
          </button>
        </div>
      </div>
      <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-3 pb-2">
        <div className="flex gap-1" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={`rounded-md px-2 py-1 text-sm font-semibold ${lang === l.code ? 'bg-white text-saffron-700' : 'bg-saffron-600 text-white'}`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onReport} className="rounded-md bg-saffron-900 px-3 py-1 text-sm font-semibold">
          ANM {ui(lang, 'report')}
        </button>
      </div>
    </header>
  );
}
