// Demo Mode: sample phrases run through the exact same pipeline as real speech.
import { ui } from '../lib/i18n.js';

export const DEMO_CHIPS = [
  { id: 'visit', label: 'Sunita Devi, 7th month, BP 140/90, pair mein soojan hai', text: 'Sunita Devi, 7th month, BP 140/90, pair mein soojan hai', confidence: 0.93 },
  { id: 'yes', label: 'haan', text: 'haan', confidence: 0.95, tone: 'green' },
  { id: 'no', label: 'nahi', text: 'nahi', confidence: 0.95, tone: 'red' },
  { id: 'fix', label: 'nahi, 130', text: 'nahi, 130', confidence: 0.92, tone: 'red' },
  { id: 'vacc', label: 'Aaj kiska teeka baaki hai?', text: 'Aaj kiska teeka baaki hai?', confidence: 0.9 },
  { id: 'last', label: 'Sunita Devi ki last visit kab thi?', text: 'Sunita Devi ki last visit kab thi?', confidence: 0.9 },
  { id: 'remind', label: 'Kal Rekha ko yaad dila dena, ANC checkup hai', text: 'Kal Rekha ko yaad dila dena, ANC checkup hai', confidence: 0.9 },
  { id: 'report', label: 'Is mahine ki report bana do', text: 'Is mahine ki report bana do', confidence: 0.92 },
  { id: 'noise', label: '🔊 Noise test', text: 'umm suneta debi… saat mahina… bp ek sau chalis by… nabbe', confidence: 0.38, tone: 'amber' },
  { id: 'mixed', label: '🔀 Mixed-language', text: 'Rekha ka checkup kiya, BP one twenty by eighty, paanchwa mahina, sir dard hai', confidence: 0.88, tone: 'blue' },
  { id: 'deva', label: 'देवनागरी: सुनीता देवी…', text: 'सुनीता देवी सातवां महीना बीपी 140/90 पैर में सूजन है', confidence: 0.9, tone: 'blue' },
  { id: 'silence', label: '🤫 Silence', text: '', confidence: 0, tone: 'amber' },
  { id: 'repeat', label: 'dobara bolo', text: 'dobara bolo', confidence: 0.9 },
  { id: 'cancel', label: 'cancel', text: 'cancel', confidence: 0.95 },
];

const TONES = {
  green: 'border-green-700 bg-green-50 text-green-900',
  red: 'border-red-700 bg-red-50 text-red-900',
  amber: 'border-amber-600 bg-amber-50 text-amber-900',
  blue: 'border-blue-700 bg-blue-50 text-blue-900',
  default: 'border-gray-800 bg-white text-gray-900',
};

export default function DemoPanel({ onSend, lang, offline, setOffline, onReset, voiceMissing }) {
  return (
    <section className="rounded-2xl border-2 border-dashed border-saffron-600 bg-orange-50 p-3">
      {voiceMissing && (
        <p className="mb-2 rounded-lg bg-gray-900 p-2 text-base font-bold text-white" role="alert">
          Voice not supported in this browser, use Demo Mode
        </p>
      )}
      <h2 className="mb-2 text-base font-bold text-gray-900">{ui(lang, 'demoTitle')}</h2>
      <div className="flex flex-wrap gap-2">
        {DEMO_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSend({ text: c.text, confidence: c.confidence, source: 'demo' })}
            className={`min-h-[44px] rounded-full border-2 px-3 py-1 text-left text-sm font-semibold active:scale-95 ${TONES[c.tone || 'default']}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-orange-200 pt-3">
        <label className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-3 text-sm font-semibold">
          <input type="checkbox" className="h-5 w-5" checked={offline} onChange={(e) => setOffline(e.target.checked)} />
          {ui(lang, 'simulateOffline')}
        </label>
        <button type="button" onClick={onReset} className="min-h-[44px] rounded-full bg-white px-3 text-sm font-semibold text-gray-700">
          ↺ Reset demo data
        </button>
      </div>
    </section>
  );
}
