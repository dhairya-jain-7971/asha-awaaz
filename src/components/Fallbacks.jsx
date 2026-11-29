// Large tap-buttons so she is never stuck when voice fails.
// Every button sends text through the SAME pipeline as speech.
import { useState } from 'react';
import { ui, monthLabel } from '../lib/i18n.js';
import { BackspaceIcon } from './Icons.jsx';

const big = 'min-h-[56px] rounded-xl text-xl font-bold shadow active:scale-95 transition';

export function YesNo({ onSend, lang }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" className={`${big} bg-green-700 text-white`} onClick={() => onSend('haan')}>✓ {ui(lang, 'yes')}</button>
      <button type="button" className={`${big} bg-red-700 text-white`} onClick={() => onSend('nahi')}>✗ {ui(lang, 'no')}</button>
    </div>
  );
}

export function NamePicker({ people, onSend, lang }) {
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'namesTitle')}</h3>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1">
        {people.map((p) => (
          <button key={p.id} type="button" className={`${big} border-2 border-gray-800 bg-white px-2 text-lg text-gray-900`} onClick={() => onSend(p.name)}>
            {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BPPad({ onSend, lang }) {
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const [part, setPart] = useState('sys');
  const value = part === 'sys' ? sys : dia;
  const setValue = part === 'sys' ? setSys : setDia;
  const press = (d) => { if (value.length < 3) setValue(value + d); };
  const back = () => {
    if (value) setValue(value.slice(0, -1));
    else if (part === 'dia') setPart('sys');
  };
  const next = () => {
    if (part === 'sys' && sys.length >= 2) { setPart('dia'); return; }
    if (part === 'dia' && dia.length >= 2) onSend(`BP ${sys}/${dia}`);
  };
  const box = (active, v, ph) => (
    <span className={`inline-block min-w-[4.5rem] rounded-lg border-4 px-2 text-center ${active ? 'border-saffron-600 bg-orange-50' : 'border-gray-300'}`}>
      {v || <span className="text-gray-300">{ph}</span>}
    </span>
  );
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'bpTitle')}</h3>
      <div className="mb-3 flex items-center justify-center gap-2 text-4xl font-extrabold" aria-live="polite">
        <button type="button" onClick={() => setPart('sys')}>{box(part === 'sys', sys, '140')}</button>
        <span>/</span>
        <button type="button" onClick={() => setPart('dia')}>{box(part === 'dia', dia, '90')}</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={`${big} bg-gray-100 text-3xl text-gray-900`} onClick={() => press(d)}>{d}</button>
        ))}
        <button type="button" aria-label="Backspace" className={`${big} flex items-center justify-center bg-gray-300 text-gray-900`} onClick={back}><BackspaceIcon /></button>
        <button type="button" className={`${big} bg-gray-100 text-3xl text-gray-900`} onClick={() => press('0')}>0</button>
        <button type="button" className={`${big} bg-green-700 text-white`} onClick={next}>{part === 'sys' ? '→' : ui(lang, 'ok')}</button>
      </div>
    </div>
  );
}

export function MonthPicker({ onSend, lang }) {
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'monthTitle')}</h3>
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => (
          <button key={m} type="button" className={`${big} bg-gray-100 text-gray-900`} onClick={() => onSend(`${m} mahina`)}>
            <span className="block text-3xl">{m}</span>
            <span className="block text-xs font-semibold text-gray-600">{monthLabel(lang, m)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function DatePicker({ onSend, lang }) {
  const opts = lang === 'mr' ? [['aaj', 'Aaj'], ['udya', 'Udya'], ['parva', 'Parva']]
    : lang === 'en' ? [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['next week', 'Next week']]
      : [['aaj', 'Aaj'], ['kal', 'Kal'], ['parso', 'Parso']];
  return (
    <div className="grid grid-cols-3 gap-2">
      {opts.map(([v, label]) => (
        <button key={v} type="button" className={`${big} bg-gray-100 text-gray-900`} onClick={() => onSend(v)}>{label}</button>
      ))}
    </div>
  );
}

export function QuickActions({ onAction, lang }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <button type="button" className={`${big} bg-saffron-600 px-1 text-base text-white`} onClick={() => onAction('start_visit')}>{ui(lang, 'quickVisit')}</button>
      <button type="button" className={`${big} bg-blue-700 px-1 text-base text-white`} onClick={() => onAction('ask_vaccines')}>{ui(lang, 'quickVaccine')}</button>
      <button type="button" className={`${big} bg-gray-800 px-1 text-base text-white`} onClick={() => onAction('report')}>{ui(lang, 'quickReport')}</button>
    </div>
  );
}

/** Pick the right panel for the conversation's fallback hint. */
export default function Fallback({ kind, onSend, onAction, people, lang }) {
  if (!kind) return null;
  const body = {
    yesno: <YesNo onSend={onSend} lang={lang} />,
    name: <NamePicker people={people} onSend={onSend} lang={lang} />,
    bp: <BPPad onSend={onSend} lang={lang} />,
    month: <MonthPicker onSend={onSend} lang={lang} />,
    date: <DatePicker onSend={onSend} lang={lang} />,
    quick: <QuickActions onAction={onAction} lang={lang} />,
  }[kind];
  return <section className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-gray-200">{body}</section>;
}
