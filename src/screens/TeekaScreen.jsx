// Screen 4: Teeka (child vaccines) and the Monthly ANM Report.
import { useState } from 'react';
import { ui, shortDate, monthLabel, symptomLabel, localName, weightText } from '../lib/i18n.js';
import { latestGrowth } from '../lib/growth.js';
import { dueVaccinations, buildReport, reportToCSV, whatsappLink } from '../lib/records.js';
import { dueStatus, childAge, coverage } from '../lib/immunization.js';
import { VILLAGE } from '../data/seed.js';
import { Card, Title, Badge, Btn, Avatar, ProgressBar } from '../components/ui.jsx';
import { MicIcon, PhoneIcon, CheckIcon, SmsIcon, ChevronIcon, DownloadIcon, ChatIcon, ShieldIcon, AlertIcon, SpeakerIcon } from '../components/Icons.jsx';
import { ReplyCard, ConfirmButtons } from '../components/Conversation.jsx';

function DueBadge({ due, lang }) {
  const s = dueStatus(due);
  if (s.kind === 'late') return <Badge tone="risk">{ui(lang, 'badgeLate', s.days)}</Badge>;
  if (s.kind === 'today') return <Badge tone="due">{ui(lang, 'badgeToday')}</Badge>;
  return <Badge tone="info">{ui(lang, 'badgeSoon', s.days)}</Badge>;
}

function ChildCard({ item, child, lang, onMarkGiven, onSms }) {
  const [confirming, setConfirming] = useState(false);
  const [open, setOpen] = useState(false);
  const s = dueStatus(item.due);
  const tone = s.kind === 'late' ? 'risk' : s.kind === 'today' ? 'due' : 'info';
  const age = childAge(child.dob);
  const pending = child.vaccines.find((v) => v.name === item.vaccine);
  const smsSent = !!pending?.smsSentAt;
  const growth = latestGrowth(child);
  return (
    <Card as="li" tone={tone}>
      <div className="flex items-start gap-3">
        <Avatar name={localName(lang, child.name)} tone={tone === 'info' ? 'info' : tone} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-lg font-bold">{localName(lang, child.name)}</p>
            <DueBadge due={item.due} lang={lang} />
          </div>
          {child.lowBirthWeight && <Badge tone="risk" className="mt-1"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, 'lowBirthWeight')}</Badge>}
          {growth && (growth.status === 'under' || growth.status === 'severe') && (
            <Badge tone="risk" className="mt-1"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, growth.status === 'severe' ? 'severeUnderweight' : 'underweight')}</Badge>
          )}
          <p className="text-sm text-slate-500">
            {ui(lang, 'mother', localName(lang, child.motherName))} · {age.unit === 'weeks' ? ui(lang, 'ageWeeks', age.value) : ui(lang, 'ageMonths', age.value)}
            {growth && <> · {ui(lang, 'childWeight')} {weightText(lang, growth.weight)} ({shortDate(growth.date, lang)})</>}
          </p>
        </div>
      </div>
      <div className="mt-3 rounded-xl bg-slate-50 p-3">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{ui(lang, 'required')}</p>
        <p className="text-base font-bold text-slate-900">{item.vaccine}</p>
        <p className="text-xs text-slate-500">{shortDate(item.due, lang)}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Btn as="a" href={`tel:${child.motherPhone}`} variant="soft" className="px-2 text-sm"><PhoneIcon className="h-4 w-4" /> {ui(lang, 'callMother')}</Btn>
        {confirming ? (
          <Btn variant="primary" className="px-2 text-sm" onClick={() => { setConfirming(false); onMarkGiven(child, item.vaccine); }}>{ui(lang, 'confirmGiven')}</Btn>
        ) : (
          <Btn variant="outline" className="px-2 text-sm" onClick={() => setConfirming(true)}>{ui(lang, 'markGiven')}</Btn>
        )}
        <Btn variant={smsSent ? 'soft' : 'info'} disabled={smsSent} className="px-2 text-sm" onClick={() => onSms(child, item.vaccine)}>
          <SmsIcon className="h-4 w-4" /> {smsSent ? ui(lang, 'smsSent') : ui(lang, 'smsSend')}
        </Btn>
        <Btn variant="outline" className="px-2 text-sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? ui(lang, 'hideDetails') : ui(lang, 'viewDetails')} <ChevronIcon className={`h-4 w-4 transition ${open ? 'rotate-90' : ''}`} />
        </Btn>
      </div>
      {open && (
        <div className="mt-3 rounded-xl bg-white p-3 text-sm ring-1 ring-slate-100">
          <p><span className="text-slate-500">{ui(lang, 'dob')}:</span> <b>{shortDate(child.dob, lang)}</b></p>
          <p className="mt-1 text-slate-500">{ui(lang, 'pastVaccines')}:</p>
          <ul className="mt-1 space-y-1">
            {child.vaccines.filter((v) => v.given).map((v) => (
              <li key={v.name} className="flex items-center gap-1 text-slate-700"><CheckIcon className="h-4 w-4 text-emerald-600" strokeWidth={3} /> {v.name} · {shortDate(v.givenOn, lang)}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function VaccinesTab({ lang, children, onAsk, onMarkGiven, onSms, wide }) {
  const due = dueVaccinations(children, new Date());
  const cov = coverage(children);
  const query = (
      <button
        type="button"
        onClick={onAsk}
        className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-cyan-50 to-emerald-50 p-4 text-left ring-1 ring-cyan-200 active:scale-[0.99]"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-white shadow"><SpeakerIcon className="h-6 w-6" /></span>
        <span className="min-w-0">
          <span className="block text-lg font-medium text-slate-900">“{ui(lang, 'vaccineQuery')}”</span>
          <span className="block text-sm text-slate-600">{ui(lang, 'queryHint')}</span>
        </span>
      </button>
  );
  const coverageCard = (
      <Card>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><ShieldIcon className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <Title lang={lang} k="coverage" size="text-base" />
            <p className="text-sm text-slate-600">{ui(lang, 'villageName')} · {ui(lang, 'coverageLine', cov.covered, cov.total)}</p>
          </div>
          <span className="text-3xl font-bold text-emerald-700">{cov.percent}%</span>
        </div>
        <div className="mt-3"><ProgressBar percent={cov.percent} /></div>
      </Card>
  );
  const list = (
    <>
      <Title lang={lang} k="urgentTitle" size="text-xl" className="px-1" right={due.length ? <Badge tone={due.some((d) => dueStatus(d.due).kind === 'late') ? 'risk' : 'info'}>{due.length}</Badge> : null} />
      {!due.length && <p className="rounded-xl bg-white p-4 text-center text-slate-500">{ui(lang, 'noUrgent')}</p>}
      <ul className={wide ? 'grid grid-cols-1 gap-4 xl:grid-cols-2' : 'flex flex-col gap-3'}>
        {due.map((item) => {
          const child = children.find((c) => c.id === item.childId);
          return <ChildCard key={item.childId + item.vaccine} item={item} child={child} lang={lang} onMarkGiven={onMarkGiven} onSms={onSms} />;
        })}
      </ul>
    </>
  );
  if (wide) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:order-2 lg:self-start">{query}{coverageCard}</aside>
        <div className="flex flex-col gap-4 lg:order-1">{list}</div>
      </div>
    );
  }
  return <div className="flex flex-col gap-4">{query}{list}{coverageCard}</div>;
}

function ReportTab({ lang, data, onShare, onVoice, wide }) {
  const report = buildReport({ ...data, today: new Date() });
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
    <div className={`rounded-2xl p-3 ring-1 ${cls}`}>
      <p className="text-3xl font-bold leading-none">{value}</p>
      <p className="mt-1 text-xs font-medium leading-tight">{label}</p>
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="px-1">
        <Title lang={lang} k="reportTitle" size="text-xl" />
        <p className="text-sm font-normal text-slate-500">{report.period} · {ui(lang, 'place')} · ANM {localName(lang, VILLAGE.anm)}</p>
      </div>
      <div className={wide ? 'grid grid-cols-2 gap-3 lg:grid-cols-4' : 'grid grid-cols-2 gap-2'}>
        {tile(ui(lang, 'visits'), report.visitCount, 'bg-teal-50 text-teal-900 ring-teal-100')}
        {tile(ui(lang, 'highRiskCases'), report.highRiskCount, 'bg-red-50 text-red-700 ring-red-100')}
        {tile(ui(lang, 'vaccinesDue'), report.vaccinesDueCount, 'bg-sky-50 text-sky-900 ring-sky-100')}
        {tile(ui(lang, 'vaccinesGiven'), report.vaccinesGivenCount, 'bg-emerald-50 text-emerald-900 ring-emerald-100')}
      </div>
      {report.highRiskNames.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-100">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" /><span><b>{ui(lang, 'highRisk')}:</b> {report.highRiskNames.map((n) => localName(lang, n)).join(', ')}</span>
        </p>
      )}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <table className="w-full text-left text-sm">
          <thead className="bg-emerald-50 text-emerald-900">
            <tr>
              <th className="px-3 py-2 font-bold">{ui(lang, 'date')}</th>
              <th className="px-3 py-2 font-bold">{ui(lang, 'patient')}</th>
              <th className="px-3 py-2 font-bold">BP</th>
              {wide && <th className="px-3 py-2 font-bold">{ui(lang, 'month')}</th>}
              {wide && <th className="px-3 py-2 font-bold">{ui(lang, 'symptoms')}</th>}
              {wide && <th className="px-3 py-2 font-bold">{ui(lang, 'highRiskCases')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.rows.map((r, i) => (
              <tr key={i} className={`${r.flagged ? 'bg-red-50/50' : ''} ${wide ? 'hover:bg-emerald-50/60' : ''}`}>
                <td className="whitespace-nowrap px-3 py-2">{shortDate(r.date, lang)}</td>
                <td className="px-3 py-2 font-normal">{localName(lang, r.name)}{r.flagged && <AlertIcon className="ml-1 inline h-3.5 w-3.5 text-red-600" />}</td>
                <td className="whitespace-nowrap px-3 py-2">{r.bp}</td>
                {wide && <td className="px-3 py-2">{r.month ? monthLabel(lang, r.month) : '—'}</td>}
                {wide && <td className="px-3 py-2">{r.symptoms ? r.symptoms.split(' ').map((x) => symptomLabel(lang, x)).join(', ') : '—'}</td>}
                {wide && <td className="px-3 py-2">{r.highRisk ? <Badge tone="risk">{ui(lang, 'highRisk')}</Badge> : '—'}</td>}
              </tr>
            ))}
            {!report.rows.length && <tr><td colSpan={wide ? 6 : 3} className="px-3 py-3 text-slate-500">—</td></tr>}
          </tbody>
        </table>
      </div>
      <div className={wide ? 'grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_1fr_auto]' : 'grid grid-cols-1 gap-2'}>
        <Btn variant="soft" className="text-lg" onClick={download}><DownloadIcon className="h-5 w-5" /> {ui(lang, 'downloadCsv')}</Btn>
        <Btn variant="primary" className="text-lg" onClick={() => onShare(report)}><ChatIcon className="h-5 w-5" /> {ui(lang, 'whatsapp')}</Btn>
        <p className={`text-xs text-slate-500 ${wide ? 'max-w-[14rem]' : 'text-center'}`}>{ui(lang, 'whatsappNote')}</p>
      </div>
      <button
        type="button"
        onClick={onVoice}
        className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-slate-800 p-3 text-left text-white shadow-lg hover:bg-slate-700"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500"><MicIcon className="h-5 w-5" /></span>
        <span className="text-base font-medium">{ui(lang, 'voiceBar')}</span>
      </button>
    </div>
  );
}

export function shareReportViaWhatsApp(report, lang) {
  const text = ui(lang, 'shareText', report, ui(lang, 'place'));
  return window.open(whatsappLink(text), '_blank', 'noopener');
}

export default function TeekaScreen({ lang, tab, setTab, data, reply, onReplay, conv, onSend, onAsk, onMarkGiven, onSms, onShare, onVoiceShare, wide = false }) {
  const showReply = reply && ['dueList', 'noDue', 'noMore', 'ok', 'reportShare', 'report'].includes(reply.key);
  return (
    <div className="flex flex-col gap-4">
      <div className={`grid grid-cols-2 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-100 ${wide ? 'max-w-lg' : ''}`} role="tablist">
        {[['vaccines', 'tabVaccines'], ['report', 'tabReport']].map(([id, k]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-[52px] rounded-xl px-2 text-center leading-tight ${tab === id ? 'bg-emerald-700 text-white shadow' : 'text-slate-600'}`}
          >
            <span className="block text-base font-medium">{ui(lang, k)}</span>
          </button>
        ))}
      </div>
      {showReply && <ReplyCard reply={reply} onReplay={onReplay} lang={lang} compact />}
      {conv.mode === 'awaiting_more' && <ConfirmButtons onSend={onSend} lang={lang} />}
      {tab === 'vaccines'
        ? <VaccinesTab lang={lang} children={data.children} onAsk={onAsk} onMarkGiven={onMarkGiven} onSms={onSms} wide={wide} />
        : <ReportTab lang={lang} data={data} onShare={onShare} onVoice={onVoiceShare} wide={wide} />}
    </div>
  );
}
