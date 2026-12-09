// Patient profile bottom sheet: details, visit history, Ambulance 108,
// birth-kit checklist and a simulated referral summary. Flags only, no diagnosis.
import { useState } from 'react';
import { ui, monthLabel, shortDate, symptomLabel, localName, weightText } from '../lib/i18n.js';
import { isNearDelivery, weeksFromMonth, progressPercent } from '../lib/roster.js';
import BPTrendChart from '../components/BPTrendChart.jsx';
import { isHighBP, isLowHb } from '../lib/risk.js';
import { pendingPnc } from '../lib/newborn.js';
import { toISODate } from '../lib/records.js';
import { formatBP } from '../lib/normalize.js';
import { VILLAGE } from '../data/seed.js';
import { Badge, Btn, Avatar, ProgressBar } from '../components/ui.jsx';
import { CloseIcon, PhoneIcon, AmbulanceIcon, DocIcon, AlertIcon, MicIcon, CheckIcon } from '../components/Icons.jsx';
import { reasonLabel } from './MareezScreen.jsx';

const kitKey = (id) => `aa.kit.${id}`;
const readKit = (id) => { try { return JSON.parse(localStorage.getItem(kitKey(id)) || '[]'); } catch { return []; } };
const writeKit = (id, v) => { try { localStorage.setItem(kitKey(id), JSON.stringify(v)); } catch { /* ignore */ } };

function Row({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-right font-bold text-slate-900">{children}</span>
    </div>
  );
}

function Referral({ p, visits, lang, onClose }) {
  const last = visits.filter((v) => v.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-200">
        <p className="text-xs font-medium uppercase tracking-wide text-sky-700">{ui(lang, 'referralTitle')}</p>
        <p className="mt-1 text-sm font-normal text-slate-700">{ui(lang, 'referralTo', localName(lang, VILLAGE.phc), localName(lang, VILLAGE.anm))}</p>
      </div>
      <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
        <Row label={ui(lang, 'patient')}>{localName(lang, p.name)}</Row>
        <Row label={ui(lang, 'age', '').trim()}>{p.age}</Row>
        <Row label={ui(lang, 'month')}>{monthLabel(lang, p.pregnancyMonth)}</Row>
        <Row label="BP">{last ? `${formatBP(last.bp)} (${shortDate(last.date, lang)})` : '—'}</Row>
        <Row label={ui(lang, 'hb')}>{p.hb ?? '—'}</Row>
        <Row label={ui(lang, 'flags')}>
          <span className="flex flex-wrap justify-end gap-1">{(p.riskReasons || []).map((r) => <Badge key={r} tone="risk">{reasonLabel(lang, r, p)}</Badge>)}</span>
        </Row>
        <Row label={ui(lang, 'symptoms')}>{last?.symptoms?.length ? last.symptoms.map((s) => symptomLabel(lang, s)).join(', ') : '—'}</Row>
      </div>
      <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{ui(lang, 'referralNote')}</p>
      <p className="text-center text-xs font-normal text-slate-500">{ui(lang, 'simulated')}</p>
      <Btn variant="outline" onClick={onClose}>{ui(lang, 'back')}</Btn>
    </div>
  );
}

export default function PatientProfile({ patient: p, visits, lang, onClose, onVisit, wide = false }) {
  const [view, setView] = useState('profile');
  const [kit, setKit] = useState(() => readKit(p.id));
  const near = isNearDelivery(p);
  // the PNC check due now (a missed one is overtaken), else the next upcoming one
  const todayISO = toISODate(new Date());
  const nextPnc = p.delivered ? pendingPnc(p) || (p.pnc || []).find((x) => !x.done && x.due > todayISO) : null;
  const history = visits.filter((v) => v.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const items = ui(lang, 'kitItems');
  const toggle = (i) => {
    const next = kit.includes(i) ? kit.filter((x) => x !== i) : [...kit, i];
    setKit(next);
    writeKit(p.id, next);
  };

  return (
    <div className={`fixed inset-0 z-40 flex justify-center bg-slate-900/40 ${wide ? 'items-center p-6' : 'items-end'}`} role="dialog" aria-modal="true" aria-label={localName(lang, p.name)} onClick={onClose}>
      <div className={`max-h-[90%] w-full overflow-y-auto bg-[#f7fbfa] p-4 pb-8 shadow-2xl ${wide ? 'max-w-xl rounded-3xl' : 'max-w-[430px] rounded-t-3xl'}`} onClick={(e) => e.stopPropagation()}>
        {!wide && <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" aria-hidden />}
        <div className="mb-3 flex items-start gap-3">
          <Avatar name={localName(lang, p.name)} tone={p.highRisk ? 'risk' : near ? 'due' : 'primary'} size="h-14 w-14 text-lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight">{localName(lang, p.name)}</h2>
            <p className="text-sm text-slate-500">{ui(lang, 'age', p.age)} · {p.delivered ? ui(lang, 'statusDelivered') : monthLabel(lang, p.pregnancyMonth)}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {p.delivered && <Badge tone="primary">{ui(lang, 'statusDelivered')}</Badge>}
              {p.highRisk && <Badge tone="risk"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, 'statusHigh')}</Badge>}
              {near && <Badge tone="due">{ui(lang, 'statusDueSoon')}</Badge>}
              {!p.highRisk && !near && !p.delivered && <Badge tone="normal">{ui(lang, 'statusNormal')}</Badge>}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={ui(lang, 'close')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 ring-1 ring-slate-200">
            <CloseIcon />
          </button>
        </div>

        {view === 'referral' ? <Referral p={p} visits={visits} lang={lang} onClose={() => setView('profile')} /> : (
          <div className="flex flex-col gap-3">
            {near && (
              <div className="rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-amber-700 ring-1 ring-amber-200"><AmbulanceIcon className="h-6 w-6" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-amber-900">{ui(lang, 'ambulance')}</p>
                    <p className="text-sm text-amber-800">{ui(lang, 'ambulanceSub')}</p>
                  </div>
                </div>
                <Btn as="a" href="tel:108" variant="amber" className="mt-3 w-full text-lg"><PhoneIcon className="h-5 w-5" /> {ui(lang, 'dial108')}</Btn>
              </div>
            )}

            <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
              {!p.delivered && (
                <>
                  <div className="mb-1 flex justify-between text-xs font-normal text-slate-500">
                    <span>~{ui(lang, 'weeks', weeksFromMonth(p.pregnancyMonth))}</span><span>{ui(lang, 'progress', progressPercent(p.pregnancyMonth))}</span>
                  </div>
                  <ProgressBar percent={progressPercent(p.pregnancyMonth)} />
                </>
              )}
              <div className="mt-2">
                <Row label={ui(lang, 'husband')}>{localName(lang, p.husband)}</Row>
                <Row label={ui(lang, 'phone')}><a href={`tel:${p.phone}`} className="inline-flex min-h-[44px] items-center gap-1 text-emerald-700"><PhoneIcon className="h-4 w-4" /> {ui(lang, 'call')}</a></Row>
                <Row label={ui(lang, 'hb')}><span className={isLowHb(p.hb) ? 'text-red-600' : ''}>{p.hb ?? '—'}</span></Row>
                {p.weight && <Row label={ui(lang, 'motherWeight')}>{weightText(lang, p.weight)}</Row>}
                {p.lastANC && <Row label={ui(lang, 'lastAnc')}>{shortDate(p.lastANC, lang)}</Row>}
                {p.lmp && <Row label={ui(lang, 'lmp')}>{shortDate(p.lmp, lang)}</Row>}
                {p.edd && !p.delivered && <Row label={ui(lang, 'edd')}>{shortDate(p.edd, lang)}</Row>}
                {nextPnc && <Row label={ui(lang, 'postnatal')}>{ui(lang, 'hbncDay', nextPnc.day)} · {shortDate(nextPnc.due, lang)}</Row>}
                {!p.delivered && <Row label={ui(lang, 'nextAnc')}>{p.nextANC ? shortDate(p.nextANC, lang) : '—'}</Row>}
              </div>
            </div>

            {p.highRisk && (
              <div className="rounded-2xl bg-red-50 p-3 ring-1 ring-red-200">
                <p className="text-sm font-bold text-red-800">{ui(lang, 'flags')}</p>
                <div className="mt-1 flex flex-wrap gap-1">{(p.riskReasons || []).map((r) => <Badge key={r} tone="risk">{reasonLabel(lang, r, p)}</Badge>)}</div>
                <p className="mt-2 text-sm text-red-800">{ui(lang, 'noteHigh', localName(lang, VILLAGE.anm.split(' ')[0]))}</p>
                <Btn variant="outline" className="mt-3 w-full" onClick={() => setView('referral')}><DocIcon className="h-5 w-5" /> {ui(lang, 'referral')}</Btn>
              </div>
            )}

            {near && (
              <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
                <p className="mb-2 font-bold">{ui(lang, 'birthKit')} <span className="text-sm font-normal text-slate-500">({kit.length}/{items.length})</span></p>
                <ul className="grid grid-cols-1 gap-1">
                  {items.map((it, i) => (
                    <li key={it}>
                      <button type="button" onClick={() => toggle(i)} aria-pressed={kit.includes(i)} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-50">
                        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ring-2 ${kit.includes(i) ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white ring-slate-300'}`}>
                          {kit.includes(i) && <CheckIcon className="h-4 w-4" strokeWidth={3} />}
                        </span>
                        <span className="text-base font-medium">{it}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <BPTrendChart visits={history} lang={lang} />

            <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
              <p className="mb-1 font-bold">{ui(lang, 'history')}</p>
              {!history.length && <p className="text-sm text-slate-500">—</p>}
              <ul className="divide-y divide-slate-100">
                {history.slice(0, 5).map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-normal">{shortDate(v.date, lang)}{v.postnatal && <span className="block text-xs text-slate-500">{ui(lang, 'postnatal')}</span>}</span>
                    <span className={isHighBP(v.bp) ? 'font-bold text-red-600' : 'text-slate-700'}>
                      BP {formatBP(v.bp)}{typeof v.hb === 'number' && <span className={isLowHb(v.hb) ? ' font-bold text-red-600' : ''}> · Hb {v.hb}</span>}
                    </span>
                    <span className="truncate text-slate-500">{(v.symptoms || []).map((s) => symptomLabel(lang, s)).join(', ') || '—'}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Btn variant="primary" className="w-full text-lg" onClick={() => onVisit(p)}><MicIcon className="h-5 w-5" /> {ui(lang, 'boliyeVisit')}</Btn>
          </div>
        )}
      </div>
    </div>
  );
}
