// Result cards: last entries, vaccination list, SMS preview, last visit, monthly report.
import { ui, shortDate, symptomLabel, monthLabel, purposeLabel } from '../lib/i18n.js';
import { reportToCSV } from '../lib/records.js';
import { formatBP } from '../lib/normalize.js';
import { CheckIcon, AlertIcon, CloudIcon, CloseIcon, DownloadIcon } from './Icons.jsx';

const RiskBadge = ({ lang }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2 py-0.5 text-xs font-extrabold text-white">
    <AlertIcon className="h-4 w-4" /> {ui(lang, 'highRisk')}
  </span>
);

const SyncMark = ({ synced, lang }) => (synced
  ? <span className="text-green-700" title={ui(lang, 'synced')}><CheckIcon className="h-6 w-6" /></span>
  : <span className="text-amber-600" title={ui(lang, 'syncPending')}><CloudIcon className="h-6 w-6 animate-pulse" /></span>);

export function LastEntries({ entries, patients, lang }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold text-gray-900">{ui(lang, 'lastEntries')}</h2>
      {!entries.length && <p className="text-gray-600">{ui(lang, 'noEntries')}</p>}
      <ul className="space-y-2">
        {entries.map((e) => {
          const p = patients.find((x) => x.id === (e.patientId || e.personId));
          const risky = e.kind === 'visit' && (e.highRiskMarked || (e.flagged && p?.highRisk));
          return (
            <li key={e.id} className={`flex items-center gap-3 rounded-xl border-2 bg-white p-3 ${risky ? 'border-red-600' : 'border-gray-200'}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-lg font-bold text-gray-900">{e.name}</span>
                  {risky && <RiskBadge lang={lang} />}
                </div>
                <p className="text-base text-gray-700">
                  {shortDate(e.date)} ·{' '}
                  {e.kind === 'visit'
                    ? <>BP {formatBP(e.bp)}{e.month ? ` · ${monthLabel(lang, e.month)}` : ''}</>
                    : <>⏰ {ui(lang, 'reminder')}: {purposeLabel(lang, e.purpose)}</>}
                </p>
              </div>
              <SyncMark synced={e.synced} lang={lang} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Sheet({ title, onClose, children, lang, inline = false }) {
  if (inline) {
    return (
      <section className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-gray-200" aria-label={title}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label={ui(lang, 'close')} className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-200 text-gray-900">
            <CloseIcon />
          </button>
        </div>
        {children}
      </section>
    );
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label={ui(lang, 'close')} className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-200 text-gray-900">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function VaccineCard({ list, today, onClose, lang }) {
  const todayISO = today;
  return (
    <Sheet inline title={ui(lang, 'vaccineList')} onClose={onClose} lang={lang}>
      <ul className="space-y-2">
        {list.map((v) => (
          <li key={v.childId + v.vaccine} className={`rounded-xl border-2 p-3 ${v.due < todayISO ? 'border-red-600 bg-red-50' : 'border-gray-200'}`}>
            <div className="flex justify-between gap-2">
              <span className="text-lg font-bold">{v.childName}</span>
              <span className={`font-bold ${v.due < todayISO ? 'text-red-700' : 'text-gray-800'}`}>{shortDate(v.due)}</span>
            </div>
            <p className="text-sm text-gray-700">{v.vaccine}</p>
            <p className="text-sm text-gray-600">Maa: {v.motherName}</p>
          </li>
        ))}
        {!list.length && <p className="text-gray-700">—</p>}
      </ul>
    </Sheet>
  );
}

export function SmsCard({ reminder, person, onClose, lang }) {
  return (
    <Sheet inline title={ui(lang, 'smsTitle')} onClose={onClose} lang={lang}>
      <div className="rounded-2xl bg-gray-100 p-3">
        <p className="mb-2 text-sm font-semibold text-gray-700">To: {reminder.name} {person?.phone ? `(${person.phone})` : ''}</p>
        <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-green-600 p-3 text-lg text-white shadow">{reminder.sms}</div>
        <p className="mt-2 text-right text-xs text-gray-600">{shortDate(reminder.date)} · {purposeLabel(lang, reminder.purpose)}</p>
      </div>
      <p className="mt-3 text-sm text-gray-600">Simulated — no SMS is actually sent in this prototype.</p>
    </Sheet>
  );
}

export function LastVisitCard({ visit, patient, onClose, lang }) {
  return (
    <Sheet inline title={visit.name} onClose={onClose} lang={lang}>
      <dl className="grid grid-cols-2 gap-2 text-lg">
        <dt className="font-semibold text-gray-600">{ui(lang, 'date')}</dt><dd className="font-bold">{shortDate(visit.date)}</dd>
        <dt className="font-semibold text-gray-600">{ui(lang, 'bp')}</dt><dd className="font-bold">{formatBP(visit.bp)}</dd>
        <dt className="font-semibold text-gray-600">{ui(lang, 'month')}</dt><dd className="font-bold">{monthLabel(lang, visit.month)}</dd>
        <dt className="font-semibold text-gray-600">{ui(lang, 'symptoms')}</dt>
        <dd className="font-bold">{(visit.symptoms || []).map((s) => symptomLabel(lang, s)).join(', ') || '—'}</dd>
      </dl>
      {patient?.highRisk && <div className="mt-3"><RiskBadge lang={lang} /></div>}
    </Sheet>
  );
}

export function ReportCard({ report, onClose, lang }) {
  const download = () => {
    const blob = new Blob([`﻿${reportToCSV(report)}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `asha-awaaz-report-${report.period}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const tile = (label, value, cls) => (
    <div className={`rounded-xl p-3 text-center ${cls}`}>
      <div className="text-3xl font-extrabold">{value}</div>
      <div className="text-sm font-semibold">{label}</div>
    </div>
  );
  return (
    <Sheet title={`${ui(lang, 'reportTitle')} · ${report.period}`} onClose={onClose} lang={lang}>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {tile(ui(lang, 'visits'), report.visitCount, 'bg-gray-100 text-gray-900')}
        {tile(ui(lang, 'highRiskCases'), report.highRiskCount, 'bg-red-100 text-red-800')}
        {tile(ui(lang, 'vaccinesDue'), report.vaccinesDueCount, 'bg-blue-100 text-blue-900')}
      </div>
      {report.highRiskNames.length > 0 && (
        <p className="mb-3 text-sm"><span className="font-bold text-red-700">{ui(lang, 'highRisk')}:</span> {report.highRiskNames.join(', ')}</p>
      )}
      <div className="overflow-x-auto rounded-xl border border-gray-300">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-800 text-white">
            <tr>
              <th className="px-2 py-2">{ui(lang, 'date')}</th>
              <th className="px-2 py-2">{ui(lang, 'patient')}</th>
              <th className="px-2 py-2">{ui(lang, 'bp')}</th>
              <th className="px-2 py-2">⚠</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r, i) => (
              <tr key={i} className={i % 2 ? 'bg-gray-50' : 'bg-white'}>
                <td className="whitespace-nowrap px-2 py-2">{shortDate(r.date)}</td>
                <td className="px-2 py-2 font-semibold">{r.name}</td>
                <td className="whitespace-nowrap px-2 py-2">{r.bp}</td>
                <td className="px-2 py-2">{r.flagged ? <span className="font-bold text-red-700">!</span> : ''}</td>
              </tr>
            ))}
            {!report.rows.length && <tr><td colSpan={4} className="px-2 py-3 text-gray-600">—</td></tr>}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={download} className="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-green-700 text-xl font-bold text-white active:scale-95">
        <DownloadIcon /> {ui(lang, 'downloadCsv')}
      </button>
    </Sheet>
  );
}
