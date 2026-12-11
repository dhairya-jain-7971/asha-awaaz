// Large tap-buttons so she is never stuck when voice fails.
// Every button sends text through the SAME pipeline as speech.
import { useState } from 'react';
import { ui, monthLabel, localName, stockLabel } from '../lib/i18n.js';
import { STOCK_ITEMS } from '../lib/stock.js';
import { BackspaceIcon } from './Icons.jsx';
import { Card, Btn, Avatar } from './ui.jsx';
import { ConfirmButtons } from './Conversation.jsx';

const key = 'min-h-[56px] rounded-xl text-2xl font-medium transition active:scale-95';

export function NamePicker({ people, onPick, lang }) {
  // Last resort when voice keeps mishearing a name: type it. The list narrows as she types, and
  // "use this name" sends the typed text through the same pipeline as speech.
  const [typed, setTyped] = useState('');
  const q = typed.trim().toLowerCase();
  const shown = q ? people.filter((p) => `${p.name} ${localName(lang, p.name)}`.toLowerCase().includes(q)) : people;
  const submit = () => { if (q) onPick(typed.trim()); };
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'namesTitle')}</h3>
      <div className="mb-2 flex gap-2">
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          placeholder={ui(lang, 'typeNameHint')}
          aria-label={ui(lang, 'typeNameHint')}
          autoComplete="off"
          className="min-h-[48px] min-w-0 flex-1 rounded-xl bg-white px-3 text-lg text-slate-900 ring-1 ring-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        <button type="button" onClick={submit} disabled={!q} className="min-h-[48px] rounded-xl bg-emerald-600 px-3 text-base font-bold text-white disabled:opacity-40 active:scale-95">
          {ui(lang, 'useTypedName')}
        </button>
      </div>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1">
        {shown.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(localName(lang, p.name))}
            className="flex min-h-[56px] items-center gap-2 rounded-xl bg-white px-2 text-left text-base font-medium text-slate-900 ring-1 ring-slate-200 active:scale-95"
          >
            <Avatar name={localName(lang, p.name)} size="h-8 w-8 text-xs" tone={p.highRisk ? 'risk' : 'primary'} />
            <span className="leading-tight">{localName(lang, p.name)}</span>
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
      <div className="mb-3 flex items-center justify-center gap-2 text-4xl font-bold" aria-live="polite">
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
          <button key={m} type="button" className="min-h-[64px] rounded-xl bg-slate-50 text-slate-900 ring-1 ring-slate-200 active:scale-95" onClick={() => onSend(ui(lang, 'monthPhrase', m))}>
            <span className="block text-2xl font-medium">{m}</span>
            <span className="block text-xs font-normal text-slate-500">{monthLabel(lang, m)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function DatePicker({ onSend, lang }) {
  const opts = ui(lang, 'quickDates');
  return (
    <div className="grid grid-cols-3 gap-2">
      {opts.map(([v, label]) => <Btn key={v} variant="soft" onClick={() => onSend(v)}>{label}</Btn>)}
    </div>
  );
}

export function SexPicker({ onSend, lang }) {
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'sexTitle')}</h3>
      <div className="grid grid-cols-2 gap-2">
        <Btn variant="soft" className="min-h-[64px] text-xl" onClick={() => onSend(ui(lang, 'sexBoy'))}>{ui(lang, 'sexBoy')}</Btn>
        <Btn variant="soft" className="min-h-[64px] text-xl" onClick={() => onSend(ui(lang, 'sexGirl'))}>{ui(lang, 'sexGirl')}</Btn>
      </div>
    </div>
  );
}

export const WEIGHT_CHOICES = [1.5, 1.8, 2, 2.2, 2.5, 2.8, 3, 3.3, 3.6];

export function WeightPicker({ onSend, lang }) {
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'weightTitle')}</h3>
      <div className="grid grid-cols-3 gap-2">
        {WEIGHT_CHOICES.map((w) => (
          <button key={w} type="button" className="min-h-[56px] rounded-xl bg-slate-50 text-xl font-medium text-slate-900 ring-1 ring-slate-200 active:scale-95" onClick={() => onSend(ui(lang, 'weightKg', w))}>
            {ui(lang, 'weightKg', w)}
          </button>
        ))}
      </div>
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

/** Which medicine (stock received / given) – sends its name, like speech. */
export function StockPicker({ onSend, lang }) {
  return (
    <div>
      <h3 className="mb-2 text-lg font-bold">{ui(lang, 'stockPick')}</h3>
      <div className="grid grid-cols-2 gap-2">
        {STOCK_ITEMS.map((item) => (
          <Btn key={item} variant="outline" className="min-h-[56px] text-base" onClick={() => onSend(stockLabel(lang, item))}>{stockLabel(lang, item)}</Btn>
        ))}
      </div>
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
    sex: <SexPicker onSend={onSend} lang={lang} />,
    weight: <WeightPicker onSend={onSend} lang={lang} />,
    quick: <QuickActions onAction={onAction} lang={lang} />,
    stock: <StockPicker onSend={onSend} lang={lang} />,
  }[kind];
  return <Card>{body}</Card>;
}
