import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TopBar from './components/TopBar.jsx';
import BottomNav, { FloatingMic } from './components/BottomNav.jsx';
import Fallback from './components/Fallbacks.jsx';
import DemoPanel from './components/DemoPanel.jsx';
import { SmsCard, LastVisitCard, VaccineListCard, BirthCard } from './components/Conversation.jsx';
import AwaazScreen, { RecentList } from './screens/AwaazScreen.jsx';
import SessionScreen from './screens/SessionScreen.jsx';
import MareezScreen from './screens/MareezScreen.jsx';
import PatientProfile from './screens/PatientProfile.jsx';
import TeekaScreen, { shareReportViaWhatsApp } from './screens/TeekaScreen.jsx';
import { useSpeech, speak, recognitionSupported } from './hooks/useSpeech.js';
import { handleInput, initialState, fallbackFor } from './lib/conversation.js';
import { isVisitSession, isConfirmMode } from './lib/session.js';
import { markVaccineGiven, markSmsSent, dueStatus } from './lib/immunization.js';
import { reply as makeReply, ui, localName, demoPhrase } from './lib/i18n.js';
import { toISODate, dueVaccinations } from './lib/records.js';
import { todayPlan } from './lib/plan.js';
import { markHbncDone, markPncDone } from './lib/newborn.js';
import { markAncDone } from './lib/done.js';
import { withCurrentMonth, eddFromLMP } from './lib/lmp.js';
import { addGrowth } from './lib/growth.js';
import { applyStock, initialStock } from './lib/stock.js';
import StockCard from './components/StockCard.jsx';
import TodayPlanCard from './components/TodayPlan.jsx';
import { LOW_INPUT_CONFIDENCE } from './lib/parse.js';
import { VILLAGE } from './data/seed.js';
import * as db from './lib/db.js';
import { useViewMode } from './view/useViewMode.js';
import { shortcutAction } from './view/viewMode.js';
import { ViewModeDialog, StickyNote, ViewControl } from './components/ViewMode.jsx';
import { Sidebar, WebTopBar } from './components/Sidebar.jsx';
import { Card } from './components/ui.jsx';
import { MicIcon } from './components/Icons.jsx';
import { AccountButton, AccountSheet, LoginScreen, NotesCard } from './components/Account.jsx';
import * as cloud from './lib/cloud.js';

const readPref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const writePref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

const EMPTY = { patients: [], children: [], visits: [], reminders: [], syncQueue: [], stock: initialStock() };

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
  const [account, setAccount] = useState(() => cloud.getAuth()?.token ? cloud.getAuth().user : null); // null = not signed in: the sign-in screen is shown
  const [accountOpen, setAccountOpen] = useState(false);
  const [notes, setNotes] = useState(() => cloud.getNotes());

  const view = useViewMode();
  const isWeb = view.view === 'web' && view.device === 'desktop';
  const scrollRef = useRef(null); // the phone frame's own scroll area (desktop, mobile view)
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
    // re-render the last reply (and the one "dobara bolo" repeats) in the new language
    const translate = (r) => (r?.src ? makeReply(l, r.src.key, r.src.args, { saved: r.saved, risk: r.risk, watch: r.watch }) : r);
    setReply((r) => (r ? translate(r) : makeReply(l, 'welcome')));
    if (convRef.current.lastReply) {
      convRef.current = { ...convRef.current, lastReply: translate(convRef.current.lastReply) };
      setConv(convRef.current);
    }
  };
  const setDemo = (v) => { setDemoState(v || !recognitionSupported); writePref('aa.demo', v ? '1' : '0'); };

  const reload = useCallback(async () => {
    const all = await db.loadAll();
    // the pregnancy month follows from the LMP, so it never goes stale
    const today = new Date();
    all.patients = all.patients.map((p) => withCurrentMonth(p, today));
    setData(all);
    return all;
  }, []);

  const langRef = useRef(lang);
  langRef.current = lang;
  const syncBusy = useRef(false);
  const retryAt = useRef(0);
  const trySync = useCallback(async (force = false) => {
    if (!onlineRef.current || syncBusy.current) return;
    if (cloud.isSignedIn()) {
      if (!force && (!dataRef.current.syncQueue.length || Date.now() < retryAt.current)) return;
      syncBusy.current = true;
      setSyncing(true);
      const r = await cloud.cloudSync();
      if (r.ok) { retryAt.current = 0; setNotes(r.notes); }
      else retryAt.current = Date.now() + 30000; // the 90 s timer retries; do not hammer a bad connection
      if (r.error === 'auth') { setAccount(null); setNotice(langRef.current === 'en' ? 'Please sign in again to sync.' : langRef.current === 'mr' ? 'सिंकसाठी पुन्हा साइन इन करा.' : 'सिंक के लिए फिर से साइन इन करें।'); }
      await reload();
      setSyncing(false);
      syncBusy.current = false;
      return;
    }
    if (!dataRef.current.syncQueue.length) return;
    syncBusy.current = true;
    setSyncing(true);
    await new Promise((r) => setTimeout(r, 1500)); // no account: the demo's pretend sync
    if (onlineRef.current) await db.syncNow();
    await reload();
    setSyncing(false);
    syncBusy.current = false;
  }, [reload]);

  // signed in: sync now, whenever the connection returns, and every 90 s (this also picks up ANM notes)
  useEffect(() => {
    if (!account || !online) return undefined;
    trySync(true);
    const t = setInterval(() => trySync(true), 90000);
    return () => clearInterval(t);
  }, [account, online, trySync]);

  const signIn = async (phone, pin) => { const u = await cloud.signIn(phone, pin); setNotice(''); setAccount(u); setNotes([]); await reload(); };
  const signOut = async () => {
    if (onlineRef.current) await cloud.cloudSync(); // best effort: send what is still waiting before leaving
    cloud.signOut(); setAccount(null); setNotes([]); setAccountOpen(false);
  };
  const seeNote = (id) => { cloud.ackNote(id); setNotes(cloud.getNotes()); trySync(true); };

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
        if (p) {
          // the latest month, Hb and weight live on the patient too (roster, profile, referral)
          const patch = {};
          if (e.visit.month && p.pregnancyMonth !== e.visit.month) patch.pregnancyMonth = e.visit.month;
          if (typeof e.visit.hb === 'number') patch.hb = e.visit.hb;
          if (typeof e.visit.weight === 'number') patch.weight = e.visit.weight;
          if (e.visit.lmp) { patch.lmp = e.visit.lmp; patch.edd = eddFromLMP(e.visit.lmp); }
          if (Object.keys(patch).length) await db.saveAndQueue('patients', { ...p, ...patch });
        }
      } else if (e.type === 'markHighRisk') {
        const p = (await db.getAll('patients')).find((x) => x.id === e.patientId);
        if (p) await db.saveAndQueue('patients', { ...p, highRisk: true, riskReasons: [...new Set([...(p.riskReasons || []), ...e.reasons])], flaggedAt: Date.now() });
        const v = (await db.getAll('visits')).find((x) => x.id === e.visitId);
        if (v) await db.saveAndQueue('visits', { ...v, highRiskMarked: true });
      } else if (e.type === 'recordBirth') {
        await db.saveAndQueue('children', e.child);
        const p = (await db.getAll('patients')).find((x) => x.id === e.motherId);
        if (p) await db.saveAndQueue('patients', { ...p, delivered: true, deliveredOn: e.child.dob, babyId: e.child.id, nextANC: null, pnc: e.pnc || [] });
        setCard({ type: 'birth', child: e.child });
      } else if (e.type === 'markVaccineGiven' || e.type === 'markHbncDone') {
        const child = (await db.getAll('children')).find((x) => x.id === e.childId);
        if (child) {
          const next = e.type === 'markVaccineGiven' ? markVaccineGiven(child, e.vaccine, new Date()) : markHbncDone(child, e.day, new Date());
          await db.saveAndQueue('children', next);
        }
      } else if (e.type === 'markPncDone') {
        const p = (await db.getAll('patients')).find((x) => x.id === e.patientId);
        if (p) await db.saveAndQueue('patients', markPncDone(p, e.day, new Date()));
      } else if (e.type === 'saveGrowth') {
        const child = (await db.getAll('children')).find((x) => x.id === e.childId);
        if (child) await db.saveAndQueue('children', addGrowth(child, e.entry));
      } else if (e.type === 'updateStock') {
        // read the stored value (not React state) so two quick updates both count
        const stock = await db.getStock();
        await db.saveStock(applyStock(stock, e.item, e.delta));
      } else if (e.type === 'showStock') {
        setCard({ type: 'stock' });
      } else if (e.type === 'markAncDone') {
        const p = (await db.getAll('patients')).find((x) => x.id === e.patientId);
        if (p) await db.saveAndQueue('patients', markAncDone(p, e.nextANC, new Date()));
      } else if (e.type === 'saveReminder') {
        await db.saveAndQueue('reminders', e.reminder);
        setCard({ type: 'sms', reminder: e.reminder });
      } else if (e.type === 'showReport') {
        setTab('report');
      } else if (e.type === 'showPlan') {
        setTab('awaaz');
      } else if (e.type === 'showVaccines') {
        if (e.list.length) setCard({ type: 'vaccines', list: e.list });
      } else if (e.type === 'showLastVisit') {
        setCard({ type: 'lastVisit', visit: e.visit, patient: dataRef.current.patients.find((p) => p.id === e.visit.patientId) });
      }
    }
    if (effects.some((e) => ['addPatient', 'saveVisit', 'markHighRisk', 'saveReminder', 'recordBirth', 'markVaccineGiven', 'markHbncDone', 'markAncDone', 'markPncDone', 'saveGrowth', 'updateStock'].includes(e.type))) await reload();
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
      // A real problem (not just silence): say what it is instead of "I didn't hear you".
      setSearching(false);
      listenTarget.current = 'conversation';
      const key = { micDenied: 'micDenied', network: 'networkError', micBusy: 'micBusy', micSilent: 'micSilent', langUnsupported: 'langUnsupported' }[code] || 'speechUnknown';
      const msg = ui(lang, key);
      setNotice(msg);
      speak(msg, lang);
      if (code === 'micDenied' || code === 'network') setDemo(true);
    },
  });

  // ------------------------------------------------------------ actions
  const send = (text) => handle({ text, confidence: 1, source: 'tap' });
  const replay = () => reply && speak(reply.speech, reply.lang || lang);
  const scrollTop = () => {
    if (view.framed && scrollRef.current) scrollRef.current.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
  };
  const goTab = (t) => { setTab(t); scrollTop(); };

  /** Start/stop the mic (sidebar button, floating mic, M / Space shortcut). */
  const toggleMic = () => {
    if (!recognitionSupported) { setNotice(ui(lang, 'voiceNotSupported')); return; }
    if (speech.listening) { speech.stop(); return; }
    listenTarget.current = 'conversation';
    if (tab !== 'awaaz') goTab('awaaz');
    speech.start();
  };
  const toggleMicRef = useRef(toggleMic);
  toggleMicRef.current = toggleMic;

  const startVisitFor = (p) => {
    setProfileId(null);
    convRef.current = initialState();
    goTab('awaaz');
    handle({ text: localName(lang, p.name), confidence: 1, source: 'tap' });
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
  const pncDone = async (patientId, day) => {
    const p = dataRef.current.patients.find((x) => x.id === patientId);
    if (p) await db.saveAndQueue('patients', markPncDone(p, day, new Date()));
    await reload();
  };
  const hbncDone = async (childId, day) => {
    const child = dataRef.current.children.find((c) => c.id === childId);
    if (child) await db.saveAndQueue('children', markHbncDone(child, day, new Date()));
    await reload();
  };
  const smsSent = async (child, vaccine) => {
    await db.saveAndQueue('children', markSmsSent(child, vaccine));
    await reload();
  };
  const voiceShare = () => {
    if (demo || !recognitionSupported) send(demoPhrase(lang, 'share'));
    else { listenTarget.current = 'conversation'; speech.start(); }
  };

  const resetDemo = async () => {
    await db.resetAll();
    cloud.resetSyncState(); // signed in: the next sync brings the real data back from the server
    convRef.current = initialState();
    lastDraftRef.current = null;
    setConv(initialState());
    setHeard({ text: '', confidence: 1 });
    setCard(null);
    setRosterQuery('');
    setReply(makeReply(lang, 'welcome'));
    await reload();
  };

  // M or Space (when nothing typeable / pressable is focused) starts or stops the mic
  const dialogOpenRef = useRef(false);
  useEffect(() => {
    const onKey = (e) => {
      if (shortcutAction(e, { dialogOpen: dialogOpenRef.current }) === 'toggle_mic') {
        e.preventDefault();
        toggleMicRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
  const pickPeople = conv.mode === 'awaiting_reminder_field' ? [...data.patients, ...data.children]
    : conv.mode === 'awaiting_done_field'
      ? (conv.done?.kind === 'anc' ? data.patients.filter((p) => !p.delivered) : conv.done?.kind === 'pnc' ? data.patients.filter((p) => p.delivered) : data.children)
    : conv.mode === 'awaiting_growth_field' ? data.children
      : data.patients;
  const lowConf = !!heard.text && heard.confidence < LOW_INPUT_CONFIDENCE;
  const highRiskCount = data.patients.filter((p) => p.highRisk).length;
  const todayISO = toISODate(new Date());
  const lateVaccines = dueVaccinations(data.children, new Date()).filter((v) => dueStatus(v.due).kind === 'late').length;
  const profile = data.patients.find((p) => p.id === profileId);
  const tapAction = (action) => handle({ action, source: 'tap' });
  const plan = todayPlan({ ...data, today: new Date() });
  const planCard = (
    <TodayPlanCard
      plan={plan} patients={data.patients} lang={lang}
      onHear={() => tapAction('today_plan')} onVisit={startVisitFor} onVaccines={() => goTab('teeka')} onHbncDone={hbncDone} onPncDone={pncDone}
    />
  );
  const stockCard = <StockCard stock={data.stock} lang={lang} onHear={() => tapAction('stock')} highlight={card?.type === 'stock'} />;

  dialogOpenRef.current = !account || accountOpen || view.showPopup || !!profile; // no mic shortcut while typing a PIN

  const awaazChildren = (
    <>
      {fallback && fallback !== 'yesno' && <Fallback kind={fallback} lang={lang} people={pickPeople} onSend={send} onAction={tapAction} />}
      {card?.type === 'vaccines' && <VaccineListCard list={card.list} todayISO={todayISO} lang={lang} onClose={() => setCard(null)} />}
      {card?.type === 'sms' && (
        <SmsCard
          reminder={card.reminder} lang={lang} onClose={() => setCard(null)}
          person={[...data.patients, ...data.children].find((p) => p.id === card.reminder.personId)}
        />
      )}
      {card?.type === 'birth' && <BirthCard child={card.child} lang={lang} onClose={() => setCard(null)} />}
      {card?.type === 'lastVisit' && <LastVisitCard visit={card.visit} patient={card.patient} lang={lang} onClose={() => setCard(null)} />}
      {!isWeb && planCard}
      {!isWeb && stockCard}
      {demo && <DemoPanel lang={lang} onSend={handle} offline={forcedOffline} setOffline={setForcedOffline} onReset={resetDemo} />}
      <p className="px-2 text-center text-xs text-slate-500">{ui(lang, 'disclaimer')}</p>
    </>
  );
  const awaazProps = {
    lang, speech, recognitionSupported, heard, lowConf, reply, onReplay: replay, draft: chipsDraft,
    showConfirm: isConfirmMode(conv), onSend: send, highRiskCount,
    onSeeHighRisk: () => { setRosterFilter('high_risk'); setRosterQuery(''); goTab('mareez'); },
    recent, patients: data.patients, replyRef,
  };
  const sessionProps = {
    lang, conv, draft: sessionDraft, reply, onReplay: replay, heard, speech, recognitionSupported,
    onSend: send, onAction: tapAction, patients: data.patients, visits: data.visits, fallback, online,
  };
  const mareez = (
    <MareezScreen
      lang={lang} patients={data.patients} visits={data.visits} filter={rosterFilter} setFilter={setRosterFilter}
      query={rosterQuery} setQuery={setRosterQuery} onVoiceSearch={voiceSearch} searching={searching && speech.listening}
      interim={speech.interim} onVisit={startVisitFor} onProfile={(p) => setProfileId(p.id)} demo={demo} wide={isWeb}
    />
  );
  const teeka = (
    <TeekaScreen
      lang={lang} tab={tab === 'report' ? 'report' : 'vaccines'} setTab={(t) => setTab(t === 'report' ? 'report' : 'teeka')}
      data={data} reply={reply} onReplay={replay} conv={conv} onSend={send}
      onAsk={() => send(ui(lang, 'vaccineQuery'))} onMarkGiven={markGiven} onSms={smsSent}
      onShare={(report) => shareReportViaWhatsApp(report, lang)} onVoiceShare={voiceShare} wide={isWeb}
    />
  );

  let screen;
  if (isWeb) {
    // ---------------- web layout: two-column Awaaz, grids elsewhere
    screen = tab === 'awaaz' ? (
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <AwaazScreen {...awaazProps} sessionMinimized={false} onOpenSession={() => {}} showRecent={false}>{awaazChildren}</AwaazScreen>
        <div className="flex flex-col gap-6">
          {inSession ? (
            <SessionScreen {...sessionProps} embedded onBack={() => {}} />
          ) : (
            <Card className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><MicIcon className="h-6 w-6" /></span>
              <div>
                <p className="text-base font-bold text-slate-900">{ui(lang, 'noSessionTitle')}</p>
                <p className="text-sm text-slate-600">{ui(lang, 'noSessionText')}</p>
                <p className="mt-1 text-xs text-slate-500">{ui(lang, 'shortcutHint')}</p>
              </div>
            </Card>
          )}
          {planCard}
          {stockCard}
          <RecentList lang={lang} recent={recent} patients={data.patients} grid />
        </div>
      </div>
    ) : tab === 'mareez' ? mareez : teeka;
  } else if (sessionOpen) {
    screen = (
      <SessionScreen {...sessionProps} onBack={() => setSessionMin(true)}>
        {demo && <DemoPanel lang={lang} onSend={handle} offline={forcedOffline} setOffline={setForcedOffline} onReset={resetDemo} />}
      </SessionScreen>
    );
  } else if (tab === 'awaaz') {
    screen = (
      <AwaazScreen {...awaazProps} sessionMinimized={inSession && sessionMin} onOpenSession={() => setSessionMin(false)}>
        {awaazChildren}
      </AwaazScreen>
    );
  } else {
    screen = tab === 'mareez' ? mareez : teeka;
  }

  const noticeEl = notice && (
    <button type="button" onClick={() => setNotice('')} className="mx-4 mt-3 block w-[calc(100%-2rem)] rounded-xl bg-sky-50 p-3 text-center text-sm font-medium text-sky-900 ring-1 ring-sky-200">
      {notice}
    </button>
  );
  const accountEl = <AccountButton lang={lang} user={account} onClick={() => setAccountOpen(true)} />;
  const notesEl = <NotesCard lang={lang} notes={notes} onSeen={seeNote} />;
  const accountSheet = accountOpen && (
    <AccountSheet lang={lang} user={account} syncing={syncing} onSignOut={signOut} onSyncNow={() => trySync(true)} onClose={() => setAccountOpen(false)} />
  );
  const viewControl = view.showViewControl
    ? <ViewControl lang={lang} view={view.view} onChoose={view.choose} onShowNote={view.restoreNote} />
    : null;
  const otherView = view.view === 'web' ? 'mobile' : 'web';
  const profileSheet = profile && (
    <PatientProfile patient={profile} visits={data.visits} lang={lang} onClose={() => setProfileId(null)} onVisit={startVisitFor} wide={isWeb} />
  );
  const dialog = view.showPopup && (
    <ViewModeDialog lang={lang} onMobile={() => view.choose('mobile')} onWeb={() => view.choose('web')} />
  );

  // ---------------- sign-in is compulsory: nothing else is shown until someone is signed in
  if (!account) return <LoginScreen lang={lang} setLang={setLang} onSignIn={signIn} message={notice} />;

  // ---------------- web (desktop, "web" view)
  if (isWeb) {
    return (
      <div data-view="web" data-device="desktop" className="flex min-h-screen justify-center">
        <div className="flex w-full max-w-[1456px]">
          <Sidebar
            lang={lang} setLang={setLang} active={tab} onNav={goTab} badges={{ teeka: lateVaccines }}
            demo={demo} setDemo={setDemo} pending={data.syncQueue.length} online={online} syncing={syncing} onLogout={signOut}
            listening={speech.listening} micDisabled={!recognitionSupported} onMic={toggleMic}
          >
            {view.showNote && (
              <StickyNote lang={lang} view="web" variant="inline" onSwitch={() => view.choose(otherView)} onDismiss={view.dismissNote} />
            )}
          </Sidebar>
          <div className="min-w-0 flex-1">
            <WebTopBar lang={lang} title={ui(lang, { awaaz: 'navAwaaz', mareez: 'navMareez', teeka: 'navTeeka', report: 'navReport' }[tab])} right={<>{accountEl}{viewControl}</>} />
            {noticeEl}
            {notesEl}
            <main className="mx-auto w-full max-w-[1200px] px-6 py-6">{screen}</main>
          </div>
        </div>
        {profileSheet}
        {accountSheet}
        {dialog}
      </div>
    );
  }

  // ---------------- mobile layout (phone full-screen, or inside the desktop phone frame)
  const mobileApp = (
    <>
      <TopBar
        lang={lang} setLang={setLang} demo={demo} setDemo={setDemo} pending={data.syncQueue.length} online={online} syncing={syncing}
        extra={<>{accountEl}{viewControl}</>} onLogout={signOut}
      />
      {noticeEl}
      {notesEl}
      <main className={`px-4 pt-4 ${tab === 'awaaz' ? 'pb-28' : 'pb-44'}`}>{screen}</main>
      {tab !== 'awaaz' && <FloatingMic onClick={floatingMic} lang={lang} />}
      <BottomNav
        active={sessionOpen ? 'awaaz' : tab}
        onChange={(t) => { if (t === 'awaaz') setSessionMin(false); goTab(t); }}
        lang={lang}
        badges={{ teeka: lateVaccines }}
      />
      {profileSheet}
      {accountSheet}
    </>
  );

  if (view.framed) {
    // The transform makes the frame the containing block for position:fixed
    // children (bottom nav, floating mic, sheets), so they stay inside it.
    return (
      <div data-view="mobile" data-device="desktop" className="flex min-h-screen items-center justify-center p-6">
        <div className="relative h-[min(860px,calc(100vh-3rem))] min-h-[560px] w-[410px] shrink-0 overflow-hidden rounded-[2.75rem] border-[10px] border-white bg-[#f7fbfa] shadow-[0_30px_80px_-20px_rgba(15,118,110,0.35)] ring-1 ring-slate-300 [transform:translateZ(0)]">
          <div ref={scrollRef} className="h-full overflow-y-auto overscroll-contain">{mobileApp}</div>
        </div>
        {view.showNote && (
          <StickyNote lang={lang} view="mobile" onSwitch={() => view.choose(otherView)} onDismiss={view.dismissNote} />
        )}
        {dialog}
      </div>
    );
  }

  return (
    <div data-view="mobile" data-device="phone" className="mx-auto min-h-screen max-w-[430px] bg-[#f7fbfa] shadow-2xl shadow-emerald-900/10 min-[431px]:border-x min-[431px]:border-emerald-100">
      {mobileApp}
    </div>
  );
}
