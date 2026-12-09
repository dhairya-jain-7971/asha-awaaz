// Conversation pieces shared by the Awaaz, Session and Teeka screens.
import { ui, monthLabel, symptomLabel, shortDate, purposeLabel, localName, sexLabel, weightText } from '../lib/i18n.js';
import { isHighBP, RISK_CONFIG } from '../lib/risk.js';
import { formatBP } from '../lib/normalize.js';
import { Card, Badge, Btn } from './ui.jsx';
import { SpeakerIcon, CheckIcon, AlertIcon, CloseIcon, SmsIcon, CalendarIcon, UsersIcon } from './Icons.jsx';

/** What the app said: same words as spoken, replay button, green tick / red badge. */
export function ReplyCard({ reply, onReplay, lang, compact = false }) {
  if (!reply) return null;
  const tone = reply.risk ? 'border-red-300 bg-red-50' : reply.watch ? 'border-amber-300 bg-amber-50' : reply.saved ? 'border-emerald-300 bg-emerald-50' : 'border-cyan-200 bg-cyan-50/60';
  return (
    <div className={`rounded-2xl border-2 ${tone} ${compact ? 'p-3' : 'p-4'}`} aria-live="assertive">
      {(reply.saved || reply.risk || reply.watch) && (
        <div className="mb-2 flex flex-wrap gap-2">
          {reply.saved && <Badge tone="primary"><CheckIcon className="h-4 w-4" strokeWidth={3} /> {ui(lang, 'saved')}</Badge>}
          {reply.risk && <Badge tone="risk"><AlertIcon className="h-4 w-4" /> {ui(lang, 'highRisk')}</Badge>}
          {reply.watch && <Badge tone="due"><AlertIcon className="h-4 w-4" /> {ui(lang, 'bpRising')}</Badge>}
        </div>
      )}
      <div className="flex items-start gap-3">
        <p className={`flex-1 font-bold leading-snug text-slate-900 ${compact ? 'text-lg' : 'text-2xl'}`}>{reply.text}</p>
        <button
          type="button"
          onClick={onReplay}
          aria-label={ui(lang, 'replay')}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700 shadow ring-1 ring-emerald-200 active:scale-95"
        >
          <SpeakerIcon className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}

/** Chips for the fields pulled out of her sentence. */
export function ExtractedChips({ draft, lang }) {
  if (!draft) return null;
  const high = isHighBP(draft.bp);
  const chips = [];
  if (draft.name) chips.push(<Badge key="n" tone="info" className="text-sm"><UsersIcon className="h-4 w-4" /> {localName(lang, draft.name)}</Badge>);
  if (draft.month) chips.push(<Badge key="m" tone="normal" className="text-sm">{monthLabel(lang, draft.month)}</Badge>);
  if (draft.bp) {
    chips.push(
      <Badge key="b" tone={high ? 'risk' : 'normal'} className="text-sm">
        BP {formatBP(draft.bp)} {high && <span className="rounded bg-red-600 px-1 text-xs text-white">{ui(lang, 'high')}</span>}
      </Badge>,
    );
  }
  for (const s of draft.symptoms || []) {
    const danger = RISK_CONFIG.dangerSymptoms.includes(s);
    chips.push(<Badge key={s} tone={danger ? 'risk' : 'neutral'} className="text-sm">{symptomLabel(lang, s, draft.feet)}</Badge>);
  }
  if (!chips.length) return null;
  return <div className="flex flex-wrap gap-2">{chips}</div>;
}

/** "सही है ✓" / "ठीक करें": exactly the same as saying "haan" / "nahi". */
export function ConfirmButtons({ onSend, lang }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Btn variant="primary" className="min-h-[56px] text-lg" onClick={() => onSend(ui(lang, 'yesWord'))}>{ui(lang, 'confirmBtn')}</Btn>
      <Btn variant="outline" className="min-h-[56px] text-lg" onClick={() => onSend(ui(lang, 'noWord'))}>{ui(lang, 'correctBtn')}</Btn>
    </div>
  );
}

function Closable({ title, onClose, lang, children, tone }) {
  return (
    <Card tone={tone}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        <button type="button" onClick={onClose} aria-label={ui(lang, 'close')} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
      {children}
    </Card>
  );
}

export function SmsCard({ reminder, person, onClose, lang }) {
  return (
    <Closable title={ui(lang, 'smsTitle')} onClose={onClose} lang={lang} tone="info">
      <p className="mb-2 flex items-center gap-1 text-sm font-normal text-slate-600"><SmsIcon className="h-4 w-4" /> {ui(lang, 'smsTo')}: {localName(lang, reminder.name)}{person?.phone || person?.motherPhone ? ` (${person.phone || person.motherPhone})` : ''}</p>
      <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-emerald-100 p-3 text-base text-emerald-950 shadow-sm">{reminder.sms}</div>
      <p className="mt-2 flex items-center justify-end gap-1 text-xs text-slate-500"><CalendarIcon className="h-4 w-4" /> {shortDate(reminder.date, lang)} · {purposeLabel(lang, reminder.purpose)}</p>
      <p className="mt-2 text-xs text-slate-500">{ui(lang, 'simulated')}</p>
    </Closable>
  );
}

export function LastVisitCard({ visit, patient, onClose, lang }) {
  return (
    <Closable title={localName(lang, visit.name)} onClose={onClose} lang={lang} tone={patient?.highRisk ? 'risk' : 'normal'}>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-base">
        <dt className="text-slate-500">{ui(lang, 'date')}</dt><dd className="font-bold">{shortDate(visit.date, lang)}</dd>
        <dt className="text-slate-500">BP</dt><dd className="font-bold">{formatBP(visit.bp)}</dd>
        <dt className="text-slate-500">{ui(lang, 'month')}</dt><dd className="font-bold">{monthLabel(lang, visit.month)}</dd>
        <dt className="text-slate-500">{ui(lang, 'symptoms')}</dt><dd className="font-bold">{(visit.symptoms || []).map((s) => symptomLabel(lang, s)).join(', ') || '—'}</dd>
      </dl>
    </Closable>
  );
}

/** After a birth is saved: the baby, birth weight, and the newborn visit + vaccine dates. */
export function BirthCard({ child, onClose, lang }) {
  return (
    <Closable title={ui(lang, 'birthTitle')} onClose={onClose} lang={lang} tone={child.lowBirthWeight ? 'risk' : 'primary'}>
      <p className="text-lg font-bold text-slate-900">{localName(lang, child.name)}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        <Badge tone="info">{sexLabel(lang, child.sex)}</Badge>
        <Badge tone={child.lowBirthWeight ? 'risk' : 'normal'}>{ui(lang, 'birthWeight')}: {weightText(lang, child.birthWeight)}</Badge>
        {child.lowBirthWeight && <Badge tone="risk"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, 'lowBirthWeight')}</Badge>}
      </div>
      <h4 className="mt-3 text-sm font-medium text-slate-500">{ui(lang, 'hbncTitle')}</h4>
      <ul className="mt-1 grid grid-cols-4 gap-1.5 text-center">
        {(child.hbnc || []).map((h) => (
          <li key={h.day} className="rounded-lg bg-slate-50 px-1 py-1.5 ring-1 ring-slate-100">
            <p className="text-xs font-medium text-slate-600">{ui(lang, 'hbncDay', h.day)}</p>
            <p className="text-sm font-bold text-slate-900">{shortDate(h.due, lang)}</p>
          </li>
        ))}
      </ul>
      {child.vaccines?.[0] && (
        <p className="mt-3 flex items-center gap-1 text-sm text-slate-600"><CalendarIcon className="h-4 w-4" /> {child.vaccines[0].name} · {shortDate(child.vaccines[0].due, lang)}</p>
      )}
    </Closable>
  );
}

export function VaccineListCard({ list, onClose, lang, todayISO }) {
  return (
    <Closable title={ui(lang, 'vaccineList')} onClose={onClose} lang={lang} tone="info">
      <ul className="divide-y divide-slate-100">
        {list.map((v) => (
          <li key={v.childId + v.vaccine} className="flex items-start justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="font-bold">{localName(lang, v.childName)}</p>
              <p className="text-sm text-slate-600">{v.vaccine}</p>
            </div>
            <Badge tone={v.due < todayISO ? 'risk' : v.due === todayISO ? 'due' : 'info'}>{shortDate(v.due, lang)}</Badge>
          </li>
        ))}
      </ul>
    </Closable>
  );
}
