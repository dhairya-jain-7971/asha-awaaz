// Demo Mode: sample phrases run through the exact same pipeline as real speech.
import { ui, demoChips } from '../lib/i18n.js';


const TONES = {
  green: 'bg-emerald-700 text-white ring-emerald-700',
  cyan: 'bg-cyan-50 text-cyan-900 ring-cyan-300',
  neutral: 'bg-slate-50 text-slate-700 ring-slate-300',
  default: 'bg-white text-slate-900 ring-emerald-200',
};

export default function DemoPanel({ onSend, lang, offline, setOffline, onReset }) {
  return (
    <section className="rounded-2xl bg-white/80 p-4 border-2 border-dashed border-cyan-300">
      <h2 className="text-base font-bold text-slate-900">{ui(lang, 'demoTitle')}</h2>
      <p className="mb-3 text-sm text-slate-500">{ui(lang, 'demoHint')}</p>
      <div className="flex flex-wrap gap-2">
        {demoChips(lang).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSend({ text: c.text, confidence: c.confidence, source: 'demo' })}
            className={`min-h-[44px] rounded-full px-3 py-1.5 text-left text-sm font-medium ring-1 transition active:scale-95 ${TONES[c.tone || 'default']}`}
          >
            {c.label || c.text}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-slate-50 px-3 text-sm font-medium ring-1 ring-slate-200">
          <input type="checkbox" className="h-5 w-5 accent-amber-500" checked={offline} onChange={(e) => setOffline(e.target.checked)} />
          {ui(lang, 'simulateOffline')}
        </label>
        <button type="button" onClick={onReset} className="min-h-[44px] rounded-full bg-slate-50 px-3 text-sm font-medium text-slate-600 ring-1 ring-slate-200">
          ↺ {ui(lang, 'resetDemo')}
        </button>
      </div>
    </section>
  );
}
