import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TopBar from './components/TopBar.jsx';
import BottomNav, { FloatingMic } from './components/BottomNav.jsx';
import Fallback from './components/Fallbacks.jsx';
import DemoPanel from './components/DemoPanel.jsx';
import { SmsCard, LastVisitCard, VaccineListCard } from './components/Conversation.jsx';
import AwaazScreen from './screens/AwaazScreen.jsx';
import SessionScreen from './screens/SessionScreen.jsx';
import MareezScreen from './screens/MareezScreen.jsx';
import PatientProfile from './screens/PatientProfile.jsx';
import TeekaScreen, { shareReportViaWhatsApp } from './screens/TeekaScreen.jsx';
import { useSpeech, speak, recognitionSupported } from './hooks/useSpeech.js';
import { handleInput, initialState, fallbackFor } from './lib/conversation.js';
import { isVisitSession, isConfirmMode } from './lib/session.js';
import { markVaccineGiven, markSmsSent, dueStatus } from './lib/immunization.js';
import { reply as makeReply, ui } from './lib/i18n.js';
import { toISODate, dueVaccinations } from './lib/records.js';
import { LOW_INPUT_CONFIDENCE } from './lib/parse.js';
import { VILLAGE } from './data/seed.js';
import * as db from './lib/db.js';

const readPref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const writePref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

const EMPTY = { patients: [], children: [], visits: [], reminders: [], syncQueue: [] };
const VACCINE_QUERY = 'Aaj kitna teeka baaki hai?';
const SHARE_PHRASE = 'Report WhatsApp par bhejo';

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
  const [tab, setTab] = useState('awaaz'); // awaaz | mareez | teeka | report
  const [rosterFilter, setRosterFilter] = useState('all');
  const [rosterQuery, setRosterQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [sessionMin, setSessionMin] = useState(false);
  const [profileId, setProfileId] = useState(null);

  const convRef = useRef(conv);
  const replyRef = useRef(null);
  const lastDraftRef = useRef(null);
  const listenTarget = useRef('conversation');
  const dataRef = useRef(data);
  dataRef.current = data;
  const online = netOnline && !forcedOffline;
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const setLang = (l) => {
    setLangState(l);
    writePref('aa.lang', l);
    setReply((r) => (!r || r.key === 'welcome' ? makeReply(l, 'welcome') : r));
  };
  const setDemo = (v) => { setDemoState(v || !recognitionSupported); writePref('aa.demo', v ? '1' : '0'); };

  const reload = useCallback(async () => {
    const all = await db.loadAll();
    setData(all);
    return all;
  }, []);

  const trySync = useCallback(async () => {
    if (!onlineRef.current || !dataRef.current.syncQueue.length) return;
    setSyncing(true);
    await new Promise((r) => setTimeout(r, 1500)); // pretend to talk to a server
    if (onlineRef.current) await db.syncNow();
    await reload();
    setSyncing(false);
  }, [reload]);

  useEffect(() => {
    reload();
    setReply(makeReply(lang, 'welcome'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // <html lang> drives the Devanagari font + line-height rules in index.css
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    const up = () => setNetOnline(true);
    const down = () => setNetOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  useEffect(() => { if (online && data.syncQueue.length && !syncing) trySync(); }, [online, data.syncQueue.length, syncing, trySync]);

  const applyEffects = useCallback(async (effects) => {
    for (const e of effects) {
      if (e.type === 'shareReport') {
        // first, so window.open still counts as part of the user's tap
        setTab('report');
        shareReportViaWhatsApp(e.report, lang);
      } else if (e.type === 'addPatient') {
        await db.saveAndQueue('patients', { ...e.patient, village: VILLAGE.name, age: null, riskReasons: [] });
      } else if (e.type === 'saveVisit') {
        await db.saveAndQueue('visits', e.visit);
        const p = (await db.getAll('patients')).find((x) => x.id === e.visit.patientId);
        if (p && e.visit.month && p.pregnancyMonth !== e.visit.month) await db.saveAndQueue('patients', { ...p, pregnancyMonth: e.visit.month });
      } else if (e.type === 'markHighRisk') {
        const p = (await db.getAll('patients')).find((x) => x.id === e.patientId);
        if (p) await db.saveAndQueue('patients', { ...p, highRisk: true, riskReasons: [...new Set([...(p.riskReasons || []), ...e.reasons])], flaggedAt: Date.now() });
        const v = (await db.getAll('visits')).find((x) => x.id === e.visitId);
        if (v) await db.saveAndQueue('visits', { ...v, highRiskMarked: true });
      } else if (e.type === 'saveReminder') {
        await db.saveAndQueue('reminders', e.reminder);
        setCard({ type: 'sms', reminder: e.reminder });
      } else if (e.type === 'showReport') {
        setTab('report');
      } else if (e.type === 'showVaccines') {
        if (e.list.length) setCard({ type: 'vaccines', list: e.list });
      } else if (e.type === 'showLastVisit') {
        setCard({ type: 'lastVisit', visit: e.visit, patient: dataRef.current.patients.find((p) => p.id === e.visit.patientId) });
      }
    }
    if (effects.some((e) => ['addPatient', 'saveVisit', 'markHighRisk', 'saveReminder'].includes(e.type))) await reload();
  }, [reload, lang]);

  /** The single pipeline: speech, demo chips and tap-buttons all come through here. */
  const handle = useCallback(async (input) => {
    if (input.text !== undefined) setHeard({ text: input.text, confidence: input.confidence ?? 1 });
    const prev = convRef.current;
    const result = handleInput(prev, input, { lang, ...dataRef.current, today: new Date() });
    convRef.current = result.state;
    if (result.state.draft) lastDraftRef.current = result.state.draft;
    if (prev.mode !== 'awaiting_more' && result.state.mode !== 'awaiting_more') setCard(null);
    if (isVisitSession(result.state)) {
      if (!isVisitSession(prev)) setSessionMin(false);
      setTab('awaaz');
    }
    setConv(result.state);
    setReply(result.reply);
    speak(result.reply.speech, lang);
    const el = replyRef.current;
    if (el && input.source !== 'voice' && !isVisitSession(result.state)) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    await applyEffects(result.effects);
  }, [lang, applyEffects]);

  const speech = useSpeech({
    lang,
    onFinal: (text, confidence) => {
      if (listenTarget.current === 'search') {
        listenTarget.current = 'conversation';
        setSearching(false);
        if (text) setRosterQuery(text);
        else setNotice(ui(lang, 'notHeard'));
        return;
      }
      handle({ text, confidence, source: 'voice' });
    },
    onError: (code) => {
      setSearching(false);
      if (code === 'micDenied') { setNotice(ui(lang, 'micDenied')); setDemo(true); }
      if (code === 'network') setNotice('Speech recognition needs internet. Use Demo Mode / buttons.');
    },
  });

  // ------------------------------------------------------------ actions
  const send = (text) => handle({ text, confidence: 1, source: 'tap' });
  const replay = () => reply && speak(reply.speech, reply.lang || lang);
  const goTab = (t) => { setTab(t); window.scrollTo({ top: 0 }); };

  const startVisitFor = (p) => {
    setProfileId(null);
    convRef.current = initialState();
    goTab('awaaz');
    handle({ text: p.name, confidence: 1, source: 'tap' });
  };

  const floatingMic = () => {
    goTab('awaaz');
    listenTarget.current = 'conversation';
    if (recognitionSupported) speech.start();
    else setDemo(true);
  };

  const voiceSearch = () => {
    if (!recognitionSupported) { setNotice(ui(lang, 'voiceNotSupported')); return; }
    if (speech.listening) { speech.stop(); return; }
    listenTarget.current = 'search';
    setSearching(true);
    speech.start();
  };

  const markGiven = async (child, vaccine) => {
    await db.saveAndQueue('children', markVaccineGiven(child, vaccine, new Date()));
    await reload();
  };
  const smsSent = async (child, vaccine) => {
    await db.saveAndQueue('children', markSmsSent(child, vaccine));
    await reload();
  };
  const voiceShare = () => {
    if (demo || !recognitionSupported) send(SHARE_PHRASE);
    else { listenTarget.current = 'conversation'; speech.start(); }
  };

  const resetDemo = async () => {
    await db.resetAll();
    convRef.current = initialState();
    lastDraftRef.current = null;
    setConv(initialState());
    setHeard({ text: '', confidence: 1 });
    setCard(null);
    setRosterQuery('');
    setReply(makeReply(lang, 'welcome'));
    await reload();
  };

  // ------------------------------------------------------------ derived
  const recent = useMemo(() => {
    const items = [
      ...data.visits.map((v) => ({ ...v, kind: 'visit' })),
      ...data.reminders.map((r) => ({ ...r, kind: 'reminder' })),
    ];
    return items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 4);
  }, [data.visits, data.reminders]);

  const inSession = isVisitSession(conv);
  const sessionOpen = tab === 'awaaz' && inSession && !sessionMin;
  const sessionDraft = conv.draft || (conv.mode === 'awaiting_risk_confirmation' ? lastDraftRef.current : null);
  const chipsDraft = conv.draft || (reply?.saved || conv.mode === 'awaiting_risk_confirmation' ? lastDraftRef.current : null);
  const fallback = fallbackFor(conv);
  const pickPeople = conv.mode === 'awaiting_reminder_field' ? [...data.patients, ...data.children] : data.patients;
  const lowConf = !!heard.text && heard.confidence < LOW_INPUT_CONFIDENCE;
  const highRiskCount = data.patients.filter((p) => p.highRisk).length;
  const todayISO = toISODate(new Date());
  const lateVaccines = dueVaccinations(data.children, new Date()).filter((v) => dueStatus(v.due).kind === 'late').length;
  const profile = data.patients.find((p) => p.id === profileId);
  const tapAction = (action) => handle({ action, source: 'tap' });

  let screen;
  if (sessionOpen) {
    screen = (
      <SessionScreen
        lang={lang} conv={conv} draft={sessionDraft} reply={reply} onReplay={replay} heard={heard} speech={speech}
        recognitionSupported={recognitionSupported} onSend={send} onAction={tapAction}
        onBack={() => setSessionMin(true)} patients={data.patients} fallback={fallback} online={online}
      >
        {demo && <DemoPanel lang={lang} onSend={handle} offline={forcedOffline} setOffline={setForcedOffline} onReset={resetDemo} />}
      </SessionScreen>
    );
  } else if (tab === 'awaaz') {
    screen = (
      <AwaazScreen
        lang={lang} speech={speech} recognitionSupported={recognitionSupported} heard={heard} lowConf={lowConf}
        reply={reply} onReplay={replay} draft={chipsDraft} showConfirm={isConfirmMode(conv)} onSend={send}
        highRiskCount={highRiskCount} onSeeHighRisk={() => { setRosterFilter('high_risk'); setRosterQuery(''); goTab('mareez'); }}
        sessionMinimized={inSession && sessionMin} onOpenSession={() => setSessionMin(false)}
        recent={recent} patients={data.patients} replyRef={replyRef}
      >
        {fallback && fallback !== 'yesno' && <Fallback kind={fallback} lang={lang} people={pickPeople} onSend={send} onAction={tapAction} />}
        {card?.type === 'vaccines' && <VaccineListCard list={card.list} todayISO={todayISO} lang={lang} onClose={() => setCard(null)} />}
        {card?.type === 'sms' && (
          <SmsCard
            reminder={card.reminder} lang={lang} onClose={() => setCard(null)}
            person={[...data.patients, ...data.children].find((p) => p.id === card.reminder.personId)}
          />
        )}
        {card?.type === 'lastVisit' && <LastVisitCard visit={card.visit} patient={card.patient} lang={lang} onClose={() => setCard(null)} />}
        {demo && <DemoPanel lang={lang} onSend={handle} offline={forcedOffline} setOffline={setForcedOffline} onReset={resetDemo} />}
        <p className="px-2 text-center text-xs text-slate-500">{ui(lang, 'disclaimer')}</p>
      </AwaazScreen>
    );
  } else if (tab === 'mareez') {
    screen = (
      <MareezScreen
        lang={lang} patients={data.patients} visits={data.visits} filter={rosterFilter} setFilter={setRosterFilter}
        query={rosterQuery} setQuery={setRosterQuery} onVoiceSearch={voiceSearch} searching={searching && speech.listening}
        interim={speech.interim} onVisit={startVisitFor} onProfile={(p) => setProfileId(p.id)} demo={demo}
      />
    );
  } else {
    screen = (
      <TeekaScreen
        lang={lang} tab={tab === 'report' ? 'report' : 'vaccines'} setTab={(t) => setTab(t === 'report' ? 'report' : 'teeka')}
        data={data} reply={reply} onReplay={replay} conv={conv} onSend={send}
        onAsk={() => send(VACCINE_QUERY)} onMarkGiven={markGiven} onSms={smsSent}
        onShare={(report) => shareReportViaWhatsApp(report, lang)} onVoiceShare={voiceShare}
      />
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-[430px] bg-[#f7fbfa] shadow-2xl shadow-emerald-900/10 min-[431px]:border-x min-[431px]:border-emerald-100">
      <TopBar lang={lang} setLang={setLang} demo={demo} setDemo={setDemo} pending={data.syncQueue.length} online={online} syncing={syncing} />
      {notice && (
        <button type="button" onClick={() => setNotice('')} className="mx-4 mt-3 block w-[calc(100%-2rem)] rounded-xl bg-sky-50 p-3 text-center text-sm font-medium text-sky-900 ring-1 ring-sky-200">
          {notice}
        </button>
      )}
      <main className={`px-4 pt-4 ${tab === 'awaaz' ? 'pb-28' : 'pb-44'}`}>{screen}</main>
      {tab !== 'awaaz' && <FloatingMic onClick={floatingMic} lang={lang} />}
      <BottomNav
        active={sessionOpen ? 'awaaz' : tab}
        onChange={(t) => { if (t === 'awaaz') setSessionMin(false); goTab(t); }}
        lang={lang}
        badges={{ teeka: lateVaccines }}
      />
      {profile && <PatientProfile patient={profile} visits={data.visits} lang={lang} onClose={() => setProfileId(null)} onVisit={startVisitFor} />}
    </div>
  );
}
