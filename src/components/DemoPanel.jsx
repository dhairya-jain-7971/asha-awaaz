// Demo Mode: sample phrases run through the exact same pipeline as real speech.
import { ui } from '../lib/i18n.js';

export const DEMO_CHIPS = [
  { id: 'visit', label: 'Sunita Devi, 7th month, BP 140/90, pair mein soojan hai', text: 'Sunita Devi, 7th month, BP 140/90, pair mein soojan hai', confidence: 0.93 },
  { id: 'yes', label: 'haan', text: 'haan', confidence: 0.95, tone: 'green' },
  { id: 'no', label: 'nahi', text: 'nahi', confidence: 0.95, tone: 'neutral' },
  { id: 'fix', label: 'nahi, 130', text: 'nahi, 130', confidence: 0.92, tone: 'neutral' },
  { id: 'vacc', label: 'Aaj kiska teeka baaki hai?', text: 'Aaj kiska teeka baaki hai?', confidence: 0.9 },
  { id: 'last', label: 'Sunita Devi ki last visit kab thi?', text: 'Sunita Devi ki last visit kab thi?', confidence: 0.9 },
  { id: 'remind', label: 'Kal Rekha ko yaad dila dena, ANC checkup hai', text: 'Kal Rekha ko yaad dila dena, ANC checkup hai', confidence: 0.9 },
  { id: 'report', label: 'Is mahine ki report bana do', text: 'Is mahine ki report bana do', confidence: 0.92 },
  { id: 'share', label: 'Report WhatsApp par bhejo', text: 'Report WhatsApp par bhejo', confidence: 0.9 },
  { id: 'noise', label: '🔊 Noise test', text: 'umm suneta debi… saat mahina… bp ek sau chalis by… nabbe', confidence: 0.38, tone: 'cyan' },
  { id: 'mixed', label: '🔀 Mixed-language', text: 'Rekha ka checkup kiya, BP one twenty by eighty, paanchwa mahina, sir dard hai', confidence: 0.88, tone: 'cyan' },
  { id: 'deva', label: 'देवनागरी: सुनीता देवी…', text: 'सुनीता देवी सातवां महीना बीपी 140/90 पैर में सूजन है', confidence: 0.9, tone: 'cyan' },
  { id: 'silence', label: '🤫 Silence', text: '', confidence: 0, tone: 'neutral' },
  { id: 'repeat', label: 'dobara bolo', text: 'dobara bolo', confidence: 0.9, tone: 'neutral' },
  { id: 'cancel', label: 'cancel', text: 'cancel', confidence: 0.95, tone: 'neutral' },
];

const TONES = {
  green: 'bg-emerald-600 text-white ring-emerald-600',
  cyan: 'bg-cyan-50 text-cyan-900 ring-cyan-300',
  neutral: 'bg-slate-50 text-slate-700 ring-slate-300',
  default: 'bg-white text-slate-900 ring-emerald-200',
};

export default function DemoPanel({ onSend, lang, offline, setOffline, onReset }) {
  return (
    <section className="rounded-2xl bg-white/80 p-4 border-2 border-dashed border-cyan-300">
      <h2 className="mb-3 text-base font-bold text-slate-900">{ui(lang, 'demoTitle')}</h2>
      <div className="flex flex-wrap gap-2">
        {DEMO_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSend({ text: c.text, confidence: c.confidence, source: 'demo' })}
            className={`min-h-[44px] rounded-full px-3 py-1.5 text-left text-sm font-semibold ring-1 transition active:scale-95 ${TONES[c.tone || 'default']}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-slate-50 px-3 text-sm font-semibold ring-1 ring-slate-200">
          <input type="checkbox" className="h-5 w-5 accent-amber-500" checked={offline} onChange={(e) => setOffline(e.target.checked)} />
          {ui(lang, 'simulateOffline')}
        </label>
        <button type="button" onClick={onReset} className="min-h-[44px] rounded-full bg-slate-50 px-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">
          ↺ {ui(lang, 'resetDemo')}
        </button>
      </div>
    </section>
  );
}
