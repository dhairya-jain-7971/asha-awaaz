// "आज का प्लान" – today's home visits, most urgent first (see lib/plan.js).
import { useState } from 'react';
import { ui, localName, monthLabel, purposeLabel, weightText } from '../lib/i18n.js';
import { Card, Badge, Btn, Avatar } from './ui.jsx';
import { SpeakerIcon, MicIcon, SyringeIcon, CalendarIcon } from './Icons.jsx';

// Red only for high-risk and overdue; amber only for time-critical.
const REASON_TONE = {
  high_risk: 'risk', low_birth_weight: 'risk', anc_late: 'risk', vaccine_late: 'risk', hbnc_late: 'risk',
  near_delivery: 'due', anc_today: 'due', vaccine_today: 'due', hbnc_today: 'due', reminder: 'info',
  pnc_late: 'risk', pnc_today: 'due', severe_underweight: 'risk', underweight: 'due',
};

function reasonLabel(lang, r) {
  switch (r.type) {
    case 'high_risk': return ui(lang, 'statusHigh');
    case 'near_delivery': return ui(lang, 'statusDueSoon');
    case 'anc_late': return ui(lang, 'planAncLate', r.days);
    case 'anc_today': return ui(lang, 'planAncToday');
    case 'vaccine_late': return `${ui(lang, 'planVaccine')} · ${ui(lang, 'badgeLate', r.days)}`;
    case 'vaccine_today': return `${ui(lang, 'planVaccine')} · ${ui(lang, 'badgeToday')}`;
    case 'reminder': return purposeLabel(lang, r.purpose);
    case 'low_birth_weight': return `${ui(lang, 'lowBirthWeight')} · ${weightText(lang, r.weight)}`;
    case 'hbnc_late': return `${ui(lang, 'hbncShort')} · ${ui(lang, 'hbncDay', r.day)} · ${ui(lang, 'badgeLate', r.days)}`;
    case 'pnc_late': return `${ui(lang, 'planPnc')} · ${ui(lang, 'hbncDay', r.day)} · ${ui(lang, 'badgeLate', r.days)}`;
    case 'pnc_today': return `${ui(lang, 'planPnc')} · ${ui(lang, 'hbncDay', r.day)} · ${ui(lang, 'badgeToday')}`;
    case 'underweight': return `${ui(lang, 'underweight')} · ${weightText(lang, r.weight)}`;
    case 'severe_underweight': return `${ui(lang, 'severeUnderweight')} · ${weightText(lang, r.weight)}`;
    case 'hbnc_today': return `${ui(lang, 'hbncShort')} · ${ui(lang, 'hbncDay', r.day)} · ${ui(lang, 'badgeToday')}`;
    default: return r.type;
  }
}

function PlanRow({ item, patient, lang, onVisit, onVaccines, onHbncDone, onPncDone }) {
  const [confirming, setConfirming] = useState(false);
  const hbnc = item.reasons.find((r) => r.type === 'hbnc_late' || r.type === 'hbnc_today');
  const pnc = item.reasons.find((r) => r.type === 'pnc_late' || r.type === 'pnc_today');
  const doneTask = hbnc ? () => onHbncDone(item.personId, hbnc.day) : pnc ? () => onPncDone(item.personId, pnc.day) : null;
  const isChild = item.kind === 'child';
  const sub = isChild
    ? ui(lang, 'mother', localName(lang, item.motherName || ''))
    : patient?.delivered ? ui(lang, 'statusDelivered') : patient?.pregnancyMonth ? monthLabel(lang, patient.pregnancyMonth) : '';
  return (
    <li className="flex items-start gap-3 py-3">
      <Avatar name={localName(lang, item.name)} tone="neutral" size="h-10 w-10 text-sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-bold text-slate-900">{localName(lang, item.name)}</p>
        {sub && <p className="truncate text-sm text-slate-600">{sub}</p>}
        <div className="mt-1 flex flex-wrap gap-1.5">
          {item.reasons.map((r, i) => (
            <Badge key={i} tone={REASON_TONE[r.type] || 'neutral'}>
              {r.type === 'reminder' && <CalendarIcon className="h-3.5 w-3.5" />}
              {reasonLabel(lang, r)}
            </Badge>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {doneTask && (
            <Btn
              variant={confirming ? 'primary' : 'outline'} className="!px-3 text-base"
              onClick={() => { if (confirming) { setConfirming(false); doneTask(); } else setConfirming(true); }}
            >
              {confirming ? ui(lang, 'confirmGiven') : ui(lang, 'hbncDone')}
            </Btn>
          )}
          {isChild ? (
            <Btn variant="quiet" className="-ml-2 !px-2 text-base" onClick={onVaccines}>
              <SyringeIcon className="h-5 w-5" /> {ui(lang, 'seeVaccines')}
            </Btn>
          ) : patient ? (
            <Btn variant="quiet" className="-ml-2 !px-2 text-base" onClick={() => onVisit(patient)}>
              <MicIcon className="h-5 w-5" /> {ui(lang, 'boliyeVisit')}
            </Btn>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const VISIBLE = 3;

export default function TodayPlanCard({ plan, patients, lang, onHear, onVisit, onVaccines, onHbncDone, onPncDone }) {
  const [all, setAll] = useState(false);
  const shown = all ? plan : plan.slice(0, VISIBLE);
  const hidden = plan.length - shown.length;
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug text-slate-900">{ui(lang, 'planTitle')}</h2>
          <p className="text-sm text-slate-600">{plan.length ? ui(lang, 'planSub', plan.length) : ui(lang, 'planNone')}</p>
        </div>
        {plan.length > 0 && (
          <Btn variant="quiet" className="shrink-0 !px-3 text-base" onClick={onHear}>
            <SpeakerIcon className="h-5 w-5" /> {ui(lang, 'planHear')}
          </Btn>
        )}
      </div>
      {plan.length > 0 && (
        <ul className="mt-1 divide-y divide-slate-100">
          {shown.map((item) => (
            <PlanRow
              key={item.personId} item={item} lang={lang} onVisit={onVisit} onVaccines={onVaccines} onHbncDone={onHbncDone} onPncDone={onPncDone}
              patient={item.kind === 'patient' ? patients.find((p) => p.id === item.personId) : null}
            />
          ))}
        </ul>
      )}
      {plan.length > VISIBLE && (
        <Btn variant="quiet" className="mt-1 w-full text-base" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? ui(lang, 'planLess') : ui(lang, 'planMore', hidden)}
        </Btn>
      )}
    </Card>
  );
}
