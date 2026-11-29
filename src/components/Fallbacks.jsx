// Large tap-buttons so she is never stuck when voice fails.
// Every button sends text through the SAME pipeline as speech.
import { useState } from 'react';
import { ui, monthLabel } from '../lib/i18n.js';
import { BackspaceIcon } from './Icons.jsx';
import { Card, Btn, Avatar } from './ui.jsx';
import { ConfirmButtons } from './Conversation.jsx';

const key = 'min-h-[56px] rounded-xl text-2xl font-bold transition active:scale-95';

export function NamePicker({ people, onPick, lang }) {
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'namesTitle')}</h3>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1">
        {people.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(p.name)}
            className="flex min-h-[56px] items-center gap-2 rounded-xl bg-white px-2 text-left text-base font-bold text-slate-900 ring-1 ring-slate-200 active:scale-95"
          >
            <Avatar name={p.name} size="h-8 w-8 text-xs" tone={p.highRisk ? 'risk' : 'primary'} />
            <span className="leading-tight">{p.name}</span>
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
    <span className={`inline-block min-w-[5rem] rounded-xl border-2 px-2 py-1 text-center ${active ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
      {v || <span className="text-slate-300">{ph}</span>}
    </span>
  );
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'bpTitle')}</h3>
      <div className="mb-3 flex items-center justify-center gap-2 text-4xl font-extrabold" aria-live="polite">
        <button type="button" onClick={() => setPart('sys')}>{box(part === 'sys', sys, '140')}</button>
        <span className="text-slate-400">/</span>
        <button type="button" onClick={() => setPart('dia')}>{box(part === 'dia', dia, '90')}</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={`${key} bg-slate-50 text-slate-900 ring-1 ring-slate-200`} onClick={() => press(d)}>{d}</button>
        ))}
        <button type="button" aria-label="Backspace" className={`${key} flex items-center justify-center bg-slate-100 text-slate-700`} onClick={back}><BackspaceIcon className="h-7 w-7" /></button>
        <button type="button" className={`${key} bg-slate-50 text-slate-900 ring-1 ring-slate-200`} onClick={() => press('0')}>0</button>
        <button type="button" className={`${key} bg-emerald-600 text-lg text-white`} onClick={next}>{part === 'sys' ? '→' : ui(lang, 'ok')}</button>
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
          <button key={m} type="button" className="min-h-[64px] rounded-xl bg-slate-50 text-slate-900 ring-1 ring-slate-200 active:scale-95" onClick={() => onSend(`${m} mahina`)}>
            <span className="block text-2xl font-bold">{m}</span>
            <span className="block text-xs font-semibold text-slate-500">{monthLabel(lang, m)}</span>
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
      {opts.map(([v, label]) => <Btn key={v} variant="soft" onClick={() => onSend(v)}>{label}</Btn>)}
    </div>
  );
}

export function QuickActions({ onAction, lang }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <Btn variant="primary" className="px-1 text-sm" onClick={() => onAction('start_visit')}>{ui(lang, 'quickVisit')}</Btn>
      <Btn variant="info" className="px-1 text-sm" onClick={() => onAction('ask_vaccines')}>{ui(lang, 'quickVaccine')}</Btn>
      <Btn variant="soft" className="px-1 text-sm" onClick={() => onAction('report')}>{ui(lang, 'quickReport')}</Btn>
    </div>
  );
}

/** Pick the right panel for the conversation's fallback hint. */
export default function Fallback({ kind, onSend, onAction, people, lang, pickNameText = (n) => n }) {
  if (!kind) return null;
  const body = {
    yesno: <ConfirmButtons onSend={onSend} lang={lang} />,
    name: <NamePicker people={people} onPick={(n) => onSend(pickNameText(n))} lang={lang} />,
    bp: <BPPad onSend={onSend} lang={lang} />,
    month: <MonthPicker onSend={onSend} lang={lang} />,
    date: <DatePicker onSend={onSend} lang={lang} />,
    quick: <QuickActions onAction={onAction} lang={lang} />,
  }[kind];
  return <Card>{body}</Card>;
}
