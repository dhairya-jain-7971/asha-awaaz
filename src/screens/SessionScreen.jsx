// Screen 2: Voice Session – shown while a visit is being logged.
// Every button here sends ordinary text into the same conversation pipeline.
import { useState } from 'react';
import { ui, monthLabel, symptomLabel, riskReasonText, shortDate, localName, weightText } from '../lib/i18n.js';
import { eddFromLMP } from '../lib/lmp.js';
import { isHighBP, isLowHb, bpRise, RISK_CONFIG } from '../lib/risk.js';
import { lastVisitFor } from '../lib/records.js';
import { formatBP } from '../lib/normalize.js';
import { weeksFromMonth } from '../lib/roster.js';
import { BP_PRESETS, presetInput, extractionScore, riskSummary } from '../lib/session.js';
import { VILLAGE } from '../data/seed.js';
import { Card, Title, Badge, Btn, Avatar, Waveform } from '../components/ui.jsx';
import { BackIcon, MicIcon, AlertIcon, CheckIcon, HeartIcon, CalendarIcon, PhoneIcon } from '../components/Icons.jsx';
import { ReplyCard, ConfirmButtons } from '../components/Conversation.jsx';
import Fallback, { NamePicker } from '../components/Fallbacks.jsx';

const PRESET_STYLE = {
  teal: 'bg-teal-50 text-teal-900 ring-teal-200',
  amber: 'bg-amber-50 text-amber-900 ring-amber-200',
  red: 'bg-red-50 text-red-800 ring-red-200',
};
const PRESET_LABEL = { normal: 'presetNormal', borderline: 'presetBorderline', high: 'presetHigh' };

function Field({ label, children }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

export default function SessionScreen({
  lang, conv, draft, reply, onReplay, heard, speech, recognitionSupported, onSend, onAction, onBack, patients, visits = [], fallback, online, children, embedded = false,
}) {
  const [picking, setPicking] = useState(false);
  const mode = conv.mode;
  const riskMode = mode === 'awaiting_risk_confirmation';
  const confirmMode = mode === 'awaiting_confirmation' || mode === 'awaiting_field_confirmation';
  const score = extractionScore({ draft, heardText: heard.text, confidence: heard.confidence, patients });
  const risk = riskSummary(draft);
  const reasons = riskMode && conv.pendingRisk ? conv.pendingRisk.reasons : risk.reasons;
  const patient = patients.find((p) => p.id === draft?.patientId);
  const high = isHighBP(draft?.bp);
  // the previous reading, for "last time 118/76" (not once this visit is saved)
  const prev = !riskMode && draft?.patientId ? lastVisitFor(draft.patientId, visits) : null;
  const rise = bpRise(prev?.bp, draft?.bp);
  const nameText = (n) => (confirmMode ? `${ui(lang, 'noWord')}, ${n}` : n);
  const scoreTone = score >= 85 ? 'primary' : score >= 65 ? 'info' : 'due';

  return (
    <div className="flex flex-col gap-4">
      {/* header */}
      <div className={embedded ? 'rounded-2xl bg-gradient-to-b from-emerald-50 to-white p-3 ring-1 ring-emerald-100' : '-mx-4 -mt-4 bg-gradient-to-b from-emerald-50 to-transparent px-4 pb-2 pt-3'}>
        <div className="flex items-center gap-2">
          {!embedded && <button type="button" onClick={onBack} aria-label={ui(lang, 'back')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow ring-1 ring-slate-200">
            <BackIcon />
          </button>}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">{ui(lang, 'sessionActive')}</p>
            <p className="text-lg font-bold text-slate-900">{ui(lang, 'logVisit')}</p>
          </div>
          <Badge tone="info">{ui(lang, 'pause')}</Badge>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-2 pr-3 shadow-sm ring-1 ring-emerald-100">
          <button
            type="button"
            disabled={!recognitionSupported}
            onClick={speech.listening ? speech.stop : speech.start}
            aria-label={speech.listening ? ui(lang, 'stop') : ui(lang, 'tapToTalk')}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow disabled:opacity-40 ${speech.listening ? 'bg-teal-600' : 'bg-emerald-600'}`}
          >
            <MicIcon className="h-6 w-6" />
          </button>
          <Waveform active={speech.listening} level={speech.level} bars={22} className="flex-1" />
        </div>
      </div>

      <ReplyCard reply={reply} onReplay={onReplay} lang={lang} compact />

      <Card>
        <Title lang={lang} k="heard" size="text-base" />
        <p className="mt-1 text-xl font-normal leading-snug text-slate-900">
          {speech.listening ? (speech.interim || '…') : heard.text ? `“${heard.text}”` : '—'}
        </p>
      </Card>

      {draft && (
        <Card>
          <Title lang={lang} k="extracted" size="text-base" right={<Badge tone={scoreTone} className="text-sm">{ui(lang, 'match', score)}</Badge>} />
          <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <Avatar name={localName(lang, draft.name) || '?'} tone={patient?.highRisk ? 'risk' : 'primary'} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold">{localName(lang, draft.name) || ui(lang, 'notYet')}</p>
              <p className="text-sm leading-snug text-slate-500">
                {patient ? `${ui(lang, 'husband')}: ${localName(lang, patient.husband)} · ${ui(lang, 'age', patient.age)}` : draft.name ? ui(lang, 'newPatient') : ''}
              </p>
            </div>
            {!riskMode && (
              <button type="button" onClick={() => setPicking(!picking)} className="min-h-[44px] rounded-lg px-2 text-sm font-medium text-cyan-700 underline-offset-2 hover:underline">
                {ui(lang, 'change')}
              </button>
            )}
          </div>
          {picking && !riskMode && (
            <div className="mt-3"><NamePicker people={patients} lang={lang} onPick={(n) => { setPicking(false); onSend(nameText(n)); }} /></div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label={ui(lang, 'gestation')}>
              {draft.postnatal
                ? <p className="text-lg font-bold leading-snug">{ui(lang, 'postnatal')}</p>
                : draft.month
                  ? <><p className="text-lg font-bold">{monthLabel(lang, draft.month)}</p><p className="text-sm text-slate-500">~{ui(lang, 'weeks', weeksFromMonth(draft.month))}</p></>
                  : <p className="text-base text-slate-400">{ui(lang, 'notYet')}</p>}
              {draft.lmp && <p className="text-sm text-slate-600">{ui(lang, 'edd')}: <b>{shortDate(eddFromLMP(draft.lmp), lang)}</b></p>}
            </Field>
            <Field label="BP">
              {draft.bp ? (
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`text-3xl font-bold ${high ? 'text-red-600' : 'text-slate-900'}`}>{draft.bp.systolic}/{draft.bp.diastolic}</span>
                  {high && <Badge tone="risk">{ui(lang, 'high')}</Badge>}
                  {!high && rise.rising && <Badge tone="due">↑ {ui(lang, 'bpRising')}</Badge>}
                </div>
              ) : <p className="text-base text-slate-400">{ui(lang, 'notYet')}</p>}
              {prev?.bp && <p className="text-sm text-slate-500">{ui(lang, 'prevBP', formatBP(prev.bp))}</p>}
            </Field>
          </div>
          {/* optional: only filled when she says them ("Hb 9", "वज़न 52 किलो", "आयरन की 30 गोली") */}
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Field label="Hb">
              {draft.hb ? (
                <div className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className={`text-xl font-bold ${isLowHb(draft.hb) ? 'text-red-600' : 'text-slate-900'}`}>{draft.hb}</span>
                  {isLowHb(draft.hb) && <Badge tone="risk">{ui(lang, 'lowHb')}</Badge>}
                </div>
              ) : <p className="text-sm text-slate-400">{ui(lang, 'optional')}</p>}
            </Field>
            <Field label={ui(lang, 'motherWeight')}>
              {draft.weight ? <p className="text-xl font-bold">{weightText(lang, draft.weight)}</p> : <p className="text-sm text-slate-400">{ui(lang, 'optional')}</p>}
            </Field>
            <Field label={ui(lang, 'ifa')}>
              {draft.ifa ? <p className="text-base font-bold leading-snug">{draft.ifa === true ? '✓' : draft.ifa}</p> : <p className="text-sm text-slate-400">{ui(lang, 'optional')}</p>}
            </Field>
          </div>
          <div className="mt-3">
            <Field label={ui(lang, 'signs')}>
              {draft.symptoms?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {draft.symptoms.map((s) => (
                    <Badge key={s} tone={RISK_CONFIG.dangerSymptoms.includes(s) ? 'risk' : 'neutral'} className="text-sm">
                      {symptomLabel(lang, s, draft.feet)}{RISK_CONFIG.dangerSymptoms.includes(s) && ` · ${ui(lang, 'redFlag')}`}
                    </Badge>
                  ))}
                </div>
              ) : <p className="text-base text-slate-500">{ui(lang, 'none')}</p>}
            </Field>
          </div>
          {confirmMode && (
            <div className="mt-4">
              <p className="mb-2 text-center text-sm font-normal text-slate-500">{ui(lang, 'sayYesNo')}</p>
              <ConfirmButtons onSend={onSend} lang={lang} />
            </div>
          )}
        </Card>
      )}

      {riskMode && (
        <section className="rounded-2xl bg-red-50 p-4 ring-2 ring-red-200" aria-live="assertive">
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-red-700"><AlertIcon className="h-5 w-5" /> {ui(lang, 'riskAlert')}</p>
          <p className="mt-1 text-base font-normal text-red-900">{riskReasonText(lang, reasons, draft || {}, risk.trimester)}</p>
          <p className="mt-3 rounded-xl bg-white p-3 text-lg font-bold text-slate-900 ring-1 ring-red-100">“{reply?.text}”</p>
          <div className="mt-3 flex flex-col gap-2">
            <Btn variant="danger" className="min-h-[60px] flex-col !gap-0 text-lg" onClick={() => onSend(ui(lang, 'yesWord'))}>
              <span>{ui(lang, 'riskYes')}</span><span className="text-xs font-medium opacity-90">{ui(lang, 'riskYesSub')}</span>
            </Btn>
            <Btn variant="outline" className="min-h-[60px] flex-col !gap-0 text-lg" onClick={() => onSend(ui(lang, 'noWord'))}>
              <span>{ui(lang, 'riskNo')}</span><span className="text-xs font-medium text-slate-500">{ui(lang, 'riskNoSub')}</span>
            </Btn>
          </div>
          <p className="mt-3 text-center text-sm font-normal text-red-800">{ui(lang, 'anmAlert')}</p>
        </section>
      )}

      {!riskMode && fallback && fallback !== 'yesno' && (
        <Fallback kind={fallback} lang={lang} people={patients} onSend={onSend} onAction={onAction} />
      )}

      {!riskMode && (
        <Card>
          <Title lang={lang} k="presets" size="text-base" />
          <p className="mt-0.5 text-sm text-slate-500">{ui(lang, 'presetsSub')}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {BP_PRESETS.map((p) => {
              const text = presetInput(p, conv, ui(lang, 'noWord'));
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!text}
                  onClick={() => text && onSend(text)}
                  className={`min-h-[64px] rounded-xl px-1 ring-1 transition active:scale-95 disabled:opacity-40 ${PRESET_STYLE[p.tone]}`}
                >
                  <span className="block text-lg font-medium">{p.bp.systolic}/{p.bp.diastolic}</span>
                  <span className="block text-xs font-medium">{ui(lang, PRESET_LABEL[p.id])}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <Card tone="info" className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700 ring-1 ring-sky-200"><HeartIcon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-sky-700">{ui(lang, 'phcLink')}</p>
          <p className="text-base font-bold leading-tight">{localName(lang, VILLAGE.anm)}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            {ui(lang, 'anmRole')} <Badge tone={online ? 'primary' : 'due'}>{online ? ui(lang, 'online') : ui(lang, 'offline')}</Badge>
          </p>
        </div>
        <a href={`tel:${VILLAGE.anmPhone}`} aria-label={ui(lang, 'call')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
          <PhoneIcon className="h-5 w-5" />
        </a>
      </Card>

      {draft?.patientId && patient?.nextANC && (
        <p className="flex items-center justify-center gap-1 text-sm text-slate-500"><CalendarIcon className="h-4 w-4" /> {ui(lang, 'nextAnc')}: {shortDate(patient.nextANC, lang)}</p>
      )}
      {children}
      {reply?.saved && !riskMode && <p className="flex items-center justify-center gap-1 text-sm font-medium text-emerald-700"><CheckIcon className="h-4 w-4" /> {ui(lang, 'saved')}</p>}
    </div>
  );
}
