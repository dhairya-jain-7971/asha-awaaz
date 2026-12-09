// Screen 1: Awaaz (home) – greeting, alert strip, big mic, live audio, recent records.
import { ui, monthLabel, symptomLabel, timeAgo, purposeLabel, shortDate, localName } from '../lib/i18n.js';
import { isHighBP } from '../lib/risk.js';
import { formatBP } from '../lib/normalize.js';
import { VILLAGE } from '../data/seed.js';
import { Card, Title, Badge, Btn, Waveform } from '../components/ui.jsx';
import { MicIcon, AlertIcon, CloudIcon, ChevronIcon, CalendarIcon } from '../components/Icons.jsx';
import { ReplyCard, ExtractedChips, ConfirmButtons } from '../components/Conversation.jsx';


function BigMic({ listening, level, disabled, onStart, onStop, lang }) {
  return (
    <div className="flex flex-col items-center pt-2">
      <div className="relative flex h-52 w-52 items-center justify-center">
        {listening && (
          <>
            <span className="absolute inset-6 animate-ripple rounded-full bg-emerald-400/40" aria-hidden />
            <span className="absolute inset-6 animate-ripple rounded-full bg-cyan-400/30 [animation-delay:0.6s]" aria-hidden />
            <span className="absolute inset-6 animate-ripple rounded-full bg-teal-300/30 [animation-delay:1.2s]" aria-hidden />
          </>
        )}
        <span className="absolute inset-3 rounded-full bg-emerald-100/70" aria-hidden />
        <button
          type="button"
          disabled={disabled}
          onClick={listening ? onStop : onStart}
          aria-label={listening ? ui(lang, 'stop') : ui(lang, 'tapToTalk')}
          className={`relative flex h-40 w-40 items-center justify-center rounded-full text-white shadow-xl shadow-emerald-600/30 transition active:scale-95 disabled:opacity-40
            ${listening ? 'bg-emerald-700' : 'bg-emerald-600'}`}
          style={listening ? { transform: `scale(${1 + level * 0.08})` } : undefined}
        >
          <MicIcon className="h-20 w-20" strokeWidth={1.8} />
        </button>
      </div>
      <p className="mt-1 text-center text-xl font-bold text-slate-900" aria-live="polite">{listening ? ui(lang, 'listeningTitle') : ui(lang, 'idleMic')}</p>
      {listening && <Waveform active level={level} className="mt-1 w-48" />}
    </div>
  );
}

function RecentRecord({ e, patient, lang }) {
  const isVisit = e.kind === 'visit';
  const risky = isVisit && (e.highRiskMarked || (e.flagged && patient?.highRisk));
  const tone = !isVisit ? 'info' : risky ? 'risk' : 'normal';
  const high = isVisit && isHighBP(e.bp);
  return (
    <Card as="li" tone={tone} className="!p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold text-slate-900">{localName(lang, e.name)}</p>
          {isVisit && e.month ? <p className="text-sm text-slate-600">{monthLabel(lang, e.month)}</p> : null}
        </div>
        <span className="shrink-0 text-sm font-normal text-slate-600">{timeAgo(lang, e.createdAt || Date.now())}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {isVisit ? (
          <>
            <Badge tone={high ? 'risk' : 'normal'}>BP {formatBP(e.bp)}{high ? ` · ${ui(lang, 'high')}` : ''}</Badge>
            {(e.symptoms || []).map((s) => <Badge key={s} tone={['swelling', 'bleeding', 'reduced_movement'].includes(s) ? 'risk' : 'neutral'}>{symptomLabel(lang, s)}</Badge>)}
            {risky && <Badge tone="risk"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, 'highRisk')}</Badge>}
          </>
        ) : (
          <Badge tone="info"><CalendarIcon className="h-3.5 w-3.5" /> {ui(lang, 'reminder')}: {purposeLabel(lang, e.purpose)} · {shortDate(e.date, lang)}</Badge>
        )}
      </div>
      {!e.synced && (
        <p className="mt-2 flex items-center gap-1 text-sm font-medium text-sky-800">
          <CloudIcon className="h-4 w-4 animate-pulse" /> {ui(lang, 'statusPending')}
        </p>
      )}
    </Card>
  );
}

/** "हाल के रिकॉर्ड (Recent 4)" – used under the mic on phones, in the right column on web. */
export function RecentList({ lang, recent, patients, grid = false }) {
  return (
    <section>
      <Title lang={lang} k="recent" size="text-lg" className="mb-2 px-1" />
      {!recent.length && <p className="px-1 text-slate-500">{ui(lang, 'noEntries')}</p>}
      <ul className={grid ? 'grid grid-cols-1 gap-3 xl:grid-cols-2' : 'flex flex-col gap-3'}>
        {recent.map((e) => <RecentRecord key={e.id} e={e} lang={lang} patient={patients.find((p) => p.id === (e.patientId || e.personId))} />)}
      </ul>
    </section>
  );
}

export default function AwaazScreen({
  lang, speech, recognitionSupported, heard, lowConf, reply, onReplay, draft, showConfirm, onSend,
  highRiskCount, onSeeHighRisk, sessionMinimized, onOpenSession, recent, patients, replyRef, children, showRecent = true,
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="px-1 pt-1">
        <h1 className="text-[1.7rem] font-bold leading-tight text-slate-900">{ui(lang, 'greeting', localName(lang, VILLAGE.ashaName))}</h1>
        <p className="text-base text-slate-600">{ui(lang, 'greetingSub')}</p>
      </div>

      {highRiskCount > 0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-red-200" role="status">
          <AlertIcon className="h-6 w-6 shrink-0 text-red-600" />
          <p className="flex-1 text-base font-normal leading-snug text-slate-800">{ui(lang, 'alertHighRisk', highRiskCount)}</p>
          <Btn variant="quiet" className="shrink-0 !px-3 text-base font-bold" onClick={onSeeHighRisk}>{ui(lang, 'dekho')} <ChevronIcon className="h-4 w-4" /></Btn>
        </div>
      )}

      {!recognitionSupported && (
        <p className="rounded-2xl bg-sky-50 p-3 text-center text-base font-medium text-sky-900 ring-1 ring-sky-200" role="alert">
          {ui(lang, 'voiceNotSupported')}
        </p>
      )}

      <BigMic lang={lang} listening={speech.listening} level={speech.level} disabled={!recognitionSupported} onStart={speech.start} onStop={speech.stop} />

      {/* Shown only once she speaks, so the idle home screen has one hero: the mic. */}
      {(speech.listening || heard.text || draft || showConfirm || sessionMinimized) && (
        <Card>
          <Title lang={lang} k="liveAudio" size="text-lg" right={lowConf && !speech.listening ? <Badge tone="due"><AlertIcon className="h-3.5 w-3.5" /> {ui(lang, 'noiseNote')}</Badge> : null} />
          <p className="mt-2 min-h-[2.5rem] text-2xl font-normal leading-snug text-slate-900" aria-live="polite">
            {speech.listening ? (speech.interim || <span className="text-slate-300">…</span>) : heard.text ? `“${heard.text}”` : null}
          </p>
          {draft && <div className="mt-3"><ExtractedChips draft={draft} lang={lang} /></div>}
          {showConfirm && <div className="mt-4"><ConfirmButtons onSend={onSend} lang={lang} /></div>}
          {sessionMinimized && (
            <Btn variant="soft" className="mt-3 w-full" onClick={onOpenSession}>{ui(lang, 'openSession')} <ChevronIcon className="h-4 w-4" /></Btn>
          )}
        </Card>
      )}

      <div ref={replyRef} className="scroll-mt-36">
        {/* The welcome line repeats the mic caption, so only real replies get a card. */}
        {reply?.key !== 'welcome' && <ReplyCard reply={reply} onReplay={onReplay} lang={lang} />}
      </div>

      {children}

      {showRecent && <RecentList lang={lang} recent={recent} patients={patients} />}
    </div>
  );
}
