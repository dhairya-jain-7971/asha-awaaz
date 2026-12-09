import { ui } from '../lib/i18n.js';
import { MicIcon, UsersIcon, SyringeIcon, DocIcon } from './Icons.jsx';

const TABS = [
  { id: 'awaaz', k: 'navAwaaz', Icon: MicIcon },
  { id: 'mareez', k: 'navMareez', Icon: UsersIcon },
  { id: 'teeka', k: 'navTeeka', Icon: SyringeIcon },
  { id: 'report', k: 'navReport', Icon: DocIcon },
];

export default function BottomNav({ active, onChange, lang, badges = {} }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[430px] border-t border-emerald-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      aria-label="Main"
    >
      <ul className="grid grid-cols-4">
        {TABS.map(({ id, k, Icon }) => {
          const on = active === id;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={on ? 'page' : undefined}
                className={`relative flex min-h-[64px] w-full flex-col items-center justify-center gap-0.5 text-xs font-medium ${on ? 'text-emerald-700' : 'text-slate-500'}`}
              >
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${on ? 'bg-emerald-100' : ''}`}>
                  <Icon className="h-6 w-6" />
                </span>
                {ui(lang, k)}
                {badges[id] > 0 && (
                  <span className="absolute right-[22%] top-1.5 min-w-[20px] rounded-full bg-red-600 px-1 text-xs font-medium leading-5 text-white">{badges[id]}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Small floating mic on the other tabs: jumps to Awaaz and starts listening. */
export function FloatingMic({ onClick, lang }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ui(lang, 'tapToTalk')}
      className="fixed bottom-[80px] right-[max(0.75rem,calc(50%-215px+0.75rem))] z-30 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 ring-4 ring-white active:scale-95"
    >
      <MicIcon className="h-6 w-6" />
    </button>
  );
}
