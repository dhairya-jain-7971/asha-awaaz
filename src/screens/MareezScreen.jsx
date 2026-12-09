// Screen 3: Mareez – the village roster of pregnant women.
import { ui, monthLabel, shortDate, localName } from '../lib/i18n.js';
import { filterRoster, rosterStats, progressPercent, weeksFromMonth, patientStatus, isNearDelivery, lastVisitInfo, isBpRising, ROSTER_FILTERS } from '../lib/roster.js';
import { isHighBP } from '../lib/risk.js';
import { formatBP } from '../lib/normalize.js';
import { VILLAGE } from '../data/seed.js';
import { Card, Title, Badge, Btn, Avatar, ProgressBar } from '../components/ui.jsx';
import { MicIcon, SearchIcon, AlertIcon, InfoIcon, CloseIcon, AmbulanceIcon, CalendarIcon } from '../components/Icons.jsx';

const FILTER_LABEL = { all: 'filterAll', high_risk: 'filterHigh', third_trimester: 'filterThird' };
const STATUS_TONE = { high_risk: 'risk', due_soon: 'due', normal: 'normal', delivered: 'normal' };

export function reasonLabel(lang, r, p) {
  return r === 'low_hb' ? ui(lang, 'reason_low_hb', p?.hb) : ui(lang, `reason_${r}`);
}

function Stat({ value, label, tone }) {
  const cls = { risk: 'bg-red-50 text-red-700 ring-red-100', info: 'bg-sky-50 text-sky-800 ring-sky-100', primary: 'bg-emerald-50 text-emerald-800 ring-emerald-100' }[tone];
  return (
    <div className={`rounded-2xl p-3 text-center ring-1 ${cls}`}>
      <p className="text-3xl font-bold leading-none">{value}</p>
      <p className="mt-1 text-xs font-medium leading-tight">{label}</p>
    </div>
  );
}

function PatientCard({ p, visits, lang, onVisit, onProfile, wide }) {
  const status = patientStatus(p);
  const tone = STATUS_TONE[status];
  const last = lastVisitInfo(p.id, visits);
  const pct = p.delivered ? 100 : progressPercent(p.pregnancyMonth);
  const note = p.delivered && !p.highRisk ? `${ui(lang, 'statusDelivered')}: ${shortDate(p.deliveredOn, lang)}` : p.highRisk ? ui(lang, 'noteHigh', localName(lang, VILLAGE.anm.split(' ')[0])) : isNearDelivery(p) ? ui(lang, 'noteDue') : ui(lang, 'noteNormal', shortDate(p.nextANC, lang));
  return (
    <Card as="li" tone={tone} className={wide ? 'flex flex-col transition hover:shadow-lg hover:ring-emerald-200' : ''}>
      <div className="flex items-start gap-3">
        <Avatar name={localName(lang, p.name)} tone={tone === 'normal' ? 'primary' : tone} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold leading-tight text-slate-900">{localName(lang, p.name)}</p>
          <p className="text-sm text-slate-500">{ui(lang, 'age', p.age)} · {p.delivered ? ui(lang, 'statusDelivered') : monthLabel(lang, p.pregnancyMonth)}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {p.delivered && <Badge tone="primary">{ui(lang, 'statusDelivered')}</Badge>}
        {p.highRisk && <Badge tone="risk"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, 'statusHigh')}</Badge>}
        {isNearDelivery(p) && <Badge tone="due">{ui(lang, 'statusDueSoon')}</Badge>}
        {!p.highRisk && !p.delivered && !isNearDelivery(p) && <Badge tone="normal">{ui(lang, 'statusNormal')}</Badge>}
        {(p.riskReasons || []).map((r) => <Badge key={r} tone="risk">{reasonLabel(lang, r, p)}</Badge>)}
      </div>

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs font-normal text-slate-500">
          <span>~{ui(lang, 'weeks', weeksFromMonth(p.pregnancyMonth))}</span>
          <span>{ui(lang, 'progress', pct)}</span>
        </div>
        <ProgressBar percent={pct} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-slate-50 p-2">
          <dt className="text-xs text-slate-500">{ui(lang, 'lastVisitL')}</dt>
          <dd className="font-bold">{last.date ? shortDate(last.date, lang) : '—'}</dd>
          {last.bp && <dd className={`text-xs font-normal ${isHighBP(last.bp) ? 'text-red-600' : 'text-slate-600'}`}>BP {formatBP(last.bp)}</dd>}
          {isBpRising(p.id, visits) && <dd className="mt-1"><Badge tone="due">↑ {ui(lang, 'bpRising')}</Badge></dd>}
        </div>
        <div className="rounded-xl bg-slate-50 p-2">
          <dt className="text-xs text-slate-500">{ui(lang, 'nextAnc')}</dt>
          <dd className="flex items-center gap-1 font-bold"><CalendarIcon className="h-4 w-4 text-sky-600" /> {p.nextANC ? shortDate(p.nextANC, lang) : '—'}</dd>
        </div>
      </dl>

      <p className={`mt-2 flex items-start gap-1.5 text-sm ${p.highRisk ? 'text-red-700' : isNearDelivery(p) ? 'text-amber-800' : 'text-slate-600'}`}>
        {isNearDelivery(p) && !p.highRisk ? <AmbulanceIcon className="mt-0.5 h-4 w-4 shrink-0" /> : <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />}
        {note}
      </p>

      <div className={`mt-3 grid grid-cols-2 gap-2 ${wide ? 'mt-auto pt-3' : ''}`}>
        <Btn variant="primary" className="px-2 text-sm" onClick={() => onVisit(p)}><MicIcon className="h-5 w-5" /> {ui(lang, 'boliyeVisit')}</Btn>
        <Btn variant="outline" className="px-2 text-sm" onClick={() => onProfile(p)}>{ui(lang, 'profile')}</Btn>
      </div>
    </Card>
  );
}

export default function MareezScreen({
  lang, patients, visits, filter, setFilter, query, setQuery, onVoiceSearch, searching, interim, onVisit, onProfile, demo, wide = false,
}) {
  const stats = rosterStats(patients);
  const list = filterRoster(patients, { filter, query });
  return (
    <div className="flex flex-col gap-4">
      <div className="px-1">
        <Title lang={lang} k="rosterTitle" size="text-2xl" />
        <p className="mt-0.5 text-sm font-normal text-slate-500">{ui(lang, 'rosterSub', stats.total, ui(lang, 'villageName'))}</p>
      </div>
      <div className={`grid grid-cols-3 gap-2 ${wide ? 'max-w-2xl gap-3' : ''}`}>
        <Stat value={stats.total} label={ui(lang, 'statTotal')} tone="primary" />
        <Stat value={stats.highRisk} label={ui(lang, 'statHigh')} tone="risk" />
        <Stat value={stats.dueThisWeek} label={ui(lang, 'statDue')} tone="info" />
      </div>

      <button
        type="button"
        onClick={onVoiceSearch}
        className={`flex min-h-[64px] w-full ${wide ? 'max-w-2xl' : ''} items-center gap-3 rounded-2xl p-3 text-left shadow-sm ring-1 transition ${searching ? 'bg-emerald-50 ring-emerald-300' : 'bg-white ring-slate-200'}`}
      >
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${searching ? 'animate-pulse bg-teal-600' : 'bg-emerald-600'}`}><MicIcon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-medium text-slate-900">{searching ? (interim || ui(lang, 'listening')) : ui(lang, 'voiceSearch')}</span>
          <span className="block text-xs text-slate-500">{ui(lang, 'voiceSearchSub')}</span>
        </span>
        <SearchIcon className="h-5 w-5 shrink-0 text-slate-400" />
      </button>

      {demo && !query && (
        <div className="flex flex-wrap gap-2">
          {ui(lang, 'searchChips').map((q) => (
            <button key={q} type="button" onClick={() => setQuery(q)} className="min-h-[40px] rounded-full bg-cyan-50 px-3 text-sm font-medium text-cyan-800 ring-1 ring-cyan-200">🔎 {q}</button>
          ))}
        </div>
      )}

      {query && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-cyan-50 px-3 py-2 ring-1 ring-cyan-200">
          <span className="truncate text-sm font-normal text-cyan-900">{ui(lang, 'searchFor', query)}</span>
          <button type="button" onClick={() => setQuery('')} className="flex min-h-[40px] items-center gap-1 rounded-lg px-2 text-sm font-medium text-cyan-800">
            <CloseIcon className="h-4 w-4" /> {ui(lang, 'clearSearch')}
          </button>
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {ROSTER_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-medium ring-1 ${filter === f ? 'bg-emerald-700 text-white ring-emerald-700' : 'bg-white text-slate-700 ring-slate-200'}`}
          >
            {ui(lang, FILTER_LABEL[f])}
          </button>
        ))}
      </div>

      {!list.length && <p className="rounded-xl bg-white p-4 text-center text-slate-500">{ui(lang, 'noMatch')}</p>}
      <ul className={wide ? 'grid grid-cols-1 gap-4 lg:grid-cols-2 min-[1600px]:grid-cols-3' : 'flex flex-col gap-3'}>
        {list.map((p) => <PatientCard key={p.id} p={p} visits={visits} lang={lang} onVisit={onVisit} onProfile={onProfile} wide={wide} />)}
      </ul>
    </div>
  );
}
