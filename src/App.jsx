import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import { MicButton, Transcript, ReplyCard } from './components/VoicePanel.jsx';
import Fallback from './components/Fallbacks.jsx';
import DemoPanel from './components/DemoPanel.jsx';
import { LastEntries, VaccineCard, SmsCard, LastVisitCard, ReportCard } from './components/Cards.jsx';
import { useSpeech, speak, recognitionSupported } from './hooks/useSpeech.js';
import { handleInput, initialState, fallbackFor } from './lib/conversation.js';
import { reply as makeReply, ui } from './lib/i18n.js';
import { buildReport, toISODate } from './lib/records.js';
import { LOW_INPUT_CONFIDENCE } from './lib/parse.js';
import * as db from './lib/db.js';

const readPref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const writePref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

const EMPTY = { patients: [], children: [], visits: [], reminders: [], syncQueue: [] };

export default function App() {
  const [lang, setLangState] = useState(() => readPref('aa.lang', 'hi'));
  const [demo, setDemoState] = useState(() => !recognitionSupported || readPref('aa.demo', '0') === '1');
  const [data, setData] = useState(EMPTY);
  const [conv, setConv] = useState(initialState);
  const [reply, setReply] = useState(null);
  const [heard, setHeard] = useState({ text: '', confidence: 1 });
  const [card, setCard] = useState(null);
  const [netOnline, setNetOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [forcedOffline, setForcedOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState('');

  const convRef = useRef(conv);
  const replyRef = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const online = netOnline && !forcedOffline;
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const setLang = (l) => { setLangState(l); writePref('aa.lang', l); };
  const setDemo = (v) => { setDemoState(v || !recognitionSupported); writePref('aa.demo', v ? '1' : '0'); };

  const reload = useCallback(async () => {
    const all = await db.loadAll();
    setData(all);
    return all;
  }, []);

  const trySync = useCallback(async () => {
    if (!onlineRef.current) return;
    const { syncQueue } = dataRef.current;
    if (!syncQueue.length) return;
    setSyncing(true);
    await new Promise((r) => setTimeout(r, 1500)); // pretend to talk to a server
    if (onlineRef.current) await db.syncNow();
    await reload();
    setSyncing(false);
  }, [reload]);

  // initial load + welcome
  useEffect(() => {
    reload();
    setReply(makeReply(lang, 'welcome'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const up = () => setNetOnline(true);
    const down = () => setNetOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  // whenever we are online and something is queued, sync it
  useEffect(() => { if (online && data.syncQueue.length && !syncing) trySync(); }, [online, data.syncQueue.length, syncing, trySync]);

  const applyEffects = useCallback(async (effects) => {
    const { patients } = dataRef.current;
    for (const e of effects) {
      if (e.type === 'addPatient') {
        await db.saveAndQueue('patients', { ...e.patient, village: 'Rampur Kalan' });
      } else if (e.type === 'saveVisit') {
        await db.saveAndQueue('visits', e.visit);
        const p = (await db.getAll('patients')).find((x) => x.id === e.visit.patientId);
        if (p && e.visit.month && p.pregnancyMonth !== e.visit.month) await db.saveAndQueue('patients', { ...p, pregnancyMonth: e.visit.month });
      } else if (e.type === 'markHighRisk') {
        const p = (await db.getAll('patients')).find((x) => x.id === e.patientId);
        if (p) await db.saveAndQueue('patients', { ...p, highRisk: true, riskReasons: e.reasons, flaggedAt: Date.now() });
        const v = (await db.getAll('visits')).find((x) => x.id === e.visitId);
        if (v) await db.saveAndQueue('visits', { ...v, highRiskMarked: true });
      } else if (e.type === 'saveReminder') {
        await db.saveAndQueue('reminders', e.reminder);
        setCard({ type: 'sms', reminder: e.reminder });
      } else if (e.type === 'showReport') {
        setCard({ type: 'report', report: e.report });
      } else if (e.type === 'showVaccines') {
        if (e.list.length) setCard({ type: 'vaccines', list: e.list });
      } else if (e.type === 'showLastVisit') {
        setCard({ type: 'lastVisit', visit: e.visit, patient: patients.find((p) => p.id === e.visit.patientId) });
      }
    }
    if (effects.some((e) => ['addPatient', 'saveVisit', 'markHighRisk', 'saveReminder'].includes(e.type))) await reload();
  }, [reload]);

  /** The single pipeline: speech, demo chips and tap-buttons all come through here. */
  const handle = useCallback(async (input) => {
    if (input.text !== undefined) setHeard({ text: input.text, confidence: input.confidence ?? 1 });
    const d = dataRef.current;
    const prevMode = convRef.current.mode;
    const result = handleInput(convRef.current, input, { lang, ...d, today: new Date() });
    convRef.current = result.state;
    // keep the vaccine list on screen while "Aur sunoge?" paging is going on
    if (prevMode !== 'awaiting_more' && result.state.mode !== 'awaiting_more') setCard(null);
    setConv(result.state);
    setReply(result.reply);
    speak(result.reply.speech, lang);
    // keep the reply visible on small screens when a demo chip / button was tapped
    const el = replyRef.current;
    if (el && input.source !== 'voice') {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    await applyEffects(result.effects);
  }, [lang, applyEffects]);

  const speech = useSpeech({
    lang,
    onFinal: (text, confidence) => handle({ text, confidence, source: 'voice' }),
    onError: (code) => {
      if (code === 'micDenied') { setNotice(ui(lang, 'micDenied')); setDemo(true); }
      if (code === 'network') setNotice('Speech recognition needs internet. Use Demo Mode / buttons.');
    },
  });

  const recent = useMemo(() => {
    const items = [
      ...data.visits.map((v) => ({ ...v, kind: 'visit' })),
      ...data.reminders.map((r) => ({ ...r, kind: 'reminder', date: r.date })),
    ];
    return items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5);
  }, [data.visits, data.reminders]);

  const fallback = fallbackFor(conv);
  const pickPeople = conv.mode === 'awaiting_reminder_field' ? [...data.patients, ...data.children] : data.patients;
  const lowConf = heard.text && heard.confidence < LOW_INPUT_CONFIDENCE;

  const resetDemo = async () => {
    await db.resetAll();
    convRef.current = initialState();
    setConv(initialState());
    setHeard({ text: '', confidence: 1 });
    setCard(null);
    setReply(makeReply(lang, 'welcome'));
    await reload();
  };

  const openReport = () => setCard({ type: 'report', report: buildReport({ ...data, today: new Date() }) });

  return (
    <div className="min-h-screen bg-stone-100 pb-10">
      <Header
        lang={lang} setLang={setLang} demo={demo} setDemo={setDemo}
        pending={data.syncQueue.length} online={online} syncing={syncing} onReport={openReport}
      />

      <main className="mx-auto grid max-w-md gap-4 px-3 pt-3 lg:max-w-5xl lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-6">
        <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
          {!recognitionSupported && (
            <p className="rounded-xl bg-gray-900 p-3 text-center text-lg font-bold text-white" role="alert">
              Voice not supported in this browser, use Demo Mode
            </p>
          )}
          {notice && (
            <button type="button" className="rounded-xl bg-amber-300 p-3 text-center font-bold text-black" onClick={() => setNotice('')}>{notice}</button>
          )}

          <MicButton
            lang={lang} listening={speech.listening} level={speech.level}
            disabled={!recognitionSupported} onStart={speech.start} onStop={speech.stop}
          />

          <Transcript text={speech.listening ? speech.interim : heard.text} listening={speech.listening} lowConfidence={lowConf} lang={lang} />
          <div ref={replyRef} className="scroll-mt-32">
            <ReplyCard reply={reply} lang={lang} onReplay={() => reply && speak(reply.speech, reply.lang || lang)} />
          </div>

          <Fallback
            kind={fallback}
            lang={lang}
            people={pickPeople}
            onSend={(text) => handle({ text, confidence: 1, source: 'tap' })}
            onAction={(action) => handle({ action, source: 'tap' })}
          />

          {card?.type === 'vaccines' && <VaccineCard list={card.list} today={toISODate(new Date())} lang={lang} onClose={() => setCard(null)} />}
          {card?.type === 'sms' && (
            <SmsCard
              reminder={card.reminder} lang={lang} onClose={() => setCard(null)}
              person={[...data.patients, ...data.children].find((p) => p.id === card.reminder.personId)}
            />
          )}
          {card?.type === 'lastVisit' && <LastVisitCard visit={card.visit} patient={card.patient} lang={lang} onClose={() => setCard(null)} />}
        </div>

        {demo && (
          <aside className="lg:sticky lg:top-28 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <DemoPanel
              lang={lang} onSend={handle} offline={forcedOffline} setOffline={setForcedOffline}
              onReset={resetDemo} voiceMissing={!recognitionSupported}
            />
          </aside>
        )}

        <div className="flex flex-col gap-4 lg:col-start-1">
          <LastEntries entries={recent} patients={data.patients} lang={lang} />
          <p className="text-center text-sm text-gray-600">{ui(lang, 'disclaimer')}</p>
        </div>
      </main>

      {card?.type === 'report' && <ReportCard report={card.report} lang={lang} onClose={() => setCard(null)} />}
    </div>
  );
}
