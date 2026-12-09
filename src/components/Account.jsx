// Optional sign-in (phone + PIN) for syncing with the server, and messages from the ANM.
import { useEffect, useRef, useState } from 'react';
import { Btn, Card } from './ui.jsx';
import { CloudIcon, CloseIcon, ChatIcon, LogoutIcon } from './Icons.jsx';

const T = {
  hi: { account: 'खाता', signIn: 'साइन इन', title: 'सिंक के लिए साइन इन', hint: 'फ़ोन नंबर और PIN डालें। पहली बार इंटरनेट चाहिए, उसके बाद ऐप बिना इंटरनेट भी चलता है।', phone: 'फ़ोन नंबर', pin: 'PIN', go: 'साइन इन करें',
    working: 'रुकिए…', signedAs: 'साइन इन:', syncNow: 'अभी सिंक करें', syncing: 'सिंक हो रहा है…', out: 'साइन आउट', close: 'बंद करें', offline: 'इंटरनेट नहीं है। बाद में कोशिश करें।',
    expired: 'फिर से साइन इन करें।', logout: 'लॉग आउट', demo: 'डेमो खाते (सिर्फ़ टेस्ट के लिए)', ashaRole: 'आशा', anmRole: 'ANM सुपरवाइज़र', fill: 'भरें', openAnm: 'ANM पेज',
    e_bad: 'फ़ोन नंबर या PIN गलत है।', e_locked: 'कई बार गलत PIN। कुछ मिनट बाद कोशिश करें।', e_role: 'यह ANM खाता है। ANM पेज /anm/ पर खोलें।', e_server: 'सर्वर में दिक्कत है। बाद में कोशिश करें।',
    e_pending: 'इस फ़ोन में किसी और खाते का सिंक न हुआ डेटा है। पहले उसी खाते से साइन इन करके सिंक करें।', msg: 'ANM का संदेश', seen: 'ठीक है' },
  mr: { account: 'खाते', signIn: 'साइन इन', title: 'सिंकसाठी साइन इन', hint: 'फोन नंबर आणि PIN टाका. पहिल्यांदा इंटरनेट लागते, त्यानंतर अ‍ॅप इंटरनेटशिवायही चालते.', phone: 'फोन नंबर', pin: 'PIN', go: 'साइन इन करा',
    working: 'थांबा…', signedAs: 'साइन इन:', syncNow: 'आता सिंक करा', syncing: 'सिंक होत आहे…', out: 'साइन आउट', close: 'बंद करा', offline: 'इंटरनेट नाही. नंतर प्रयत्न करा.',
    expired: 'पुन्हा साइन इन करा.', logout: 'लॉग आउट', demo: 'डेमो खाती (फक्त चाचणीसाठी)', ashaRole: 'आशा', anmRole: 'ANM पर्यवेक्षक', fill: 'भरा', openAnm: 'ANM पेज',
    e_bad: 'फोन नंबर किंवा PIN चुकीचा आहे.', e_locked: 'अनेकदा चुकीचा PIN. काही मिनिटांनी प्रयत्न करा.', e_role: 'हे ANM खाते आहे. ANM पेज /anm/ वर उघडा.', e_server: 'सर्व्हरमध्ये अडचण आहे. नंतर प्रयत्न करा.',
    e_pending: 'या फोनमध्ये दुसऱ्या खात्याचा सिंक न झालेला डेटा आहे. आधी त्याच खात्याने साइन इन करून सिंक करा.', msg: 'ANM चा संदेश', seen: 'ठीक आहे' },
  en: { account: 'Account', signIn: 'Sign in', title: 'Sign in to sync', hint: 'Enter your phone number and PIN. The first sign-in needs internet; after that the app works offline.', phone: 'Phone number', pin: 'PIN', go: 'Sign in',
    working: 'Please wait…', signedAs: 'Signed in as', syncNow: 'Sync now', syncing: 'Syncing…', out: 'Sign out', close: 'Close', offline: 'No internet. Try again later.',
    expired: 'Please sign in again.', logout: 'Log out', demo: 'Demo accounts (for testing only)', ashaRole: 'ASHA', anmRole: 'ANM Supervisor', fill: 'Fill in', openAnm: 'ANM page',
    e_bad: 'Wrong phone number or PIN.', e_locked: 'Too many wrong PINs. Try again in a few minutes.', e_role: 'This is an ANM account. Open the ANM page at /anm/.', e_server: 'Server problem. Try again later.',
    e_pending: 'This phone has unsynced records from another account. Sign in with that account first and sync.', msg: 'Message from ANM', seen: 'Got it' },
};
export const accountText = (lang) => T[lang] || T.en;

/** Logout, always one tap away. Icon only (compact) or icon + text (sidebar). */
export function LogoutButton({ lang, onClick, compact = false, className = '' }) {
  const label = accountText(lang).logout;
  return (
    <button
      type="button" onClick={onClick} aria-label={label} title={label}
      className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${compact ? 'w-11' : 'px-4'} ${className}`}
    >
      <LogoutIcon className="h-5 w-5" />
      {!compact && <span>{label}</span>}
    </button>
  );
}

export function AccountButton({ lang, user, onClick }) {
  const t = accountText(lang);
  return (
    <button
      type="button" onClick={onClick}
      className={`flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ${user ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-white text-slate-700 ring-slate-300'}`}
    >
      <CloudIcon className="h-4 w-4" />
      <span>{user.name}</span>
    </button>
  );
}

const FIELD = 'mt-1 block min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-base';

function SignInForm({ lang, onSignIn, autoFocus, phone, setPhone, pin, setPin }) {
  const t = accountText(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const first = useRef(null);
  useEffect(() => { if (autoFocus) first.current?.focus(); }, [autoFocus]);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await onSignIn(phone, pin); } catch (err) { setError(err.code === 'offline' ? t.offline : t[`e_${err.code}`] || t.e_server); setBusy(false); setPin(''); }
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block text-sm font-medium text-slate-700">{t.phone}
        <input ref={first} className={FIELD} type="tel" inputMode="tel" autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-slate-700">{t.pin}
        <input className={FIELD} type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      <Btn type="submit" className="w-full" disabled={busy || !phone || pin.length < 4}>{busy ? t.working : t.go}</Btn>
    </form>
  );
}

function DemoAccounts({ lang, accounts, onUse }) {
  const t = accountText(lang);
  if (!accounts.length) return null;
  return (
    <div className="mt-5 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <p className="text-sm font-bold text-slate-700">{t.demo}</p>
      <ul className="mt-2 space-y-2">
        {accounts.map((a) => (
          <li key={a.role} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0">
              <span className="block font-medium text-slate-900">{a.role === 'anm' ? t.anmRole : t.ashaRole} · {a.name}</span>
              <span className="block break-all text-slate-600">{a.phone} · PIN {a.pin}</span>
            </span>
            {a.role === 'anm'
              ? <a href="/anm/" className="flex min-h-[44px] shrink-0 items-center rounded-xl px-3 font-medium text-emerald-800 ring-1 ring-emerald-200">{t.openAnm}</a>
              : <Btn variant="soft" className="min-h-[44px] shrink-0 px-3 text-sm" onClick={() => onUse(a)}>{t.fill}</Btn>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const LANGS = [['hi', 'हिन्दी'], ['mr', 'मराठी'], ['en', 'English']];

/** Shown before anything else until someone is signed in. The first sign-in needs internet; after that the app works offline. */
export function LoginScreen({ lang, setLang, onSignIn, message }) {
  const t = accountText(lang);
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [demo, setDemo] = useState([]);
  useEffect(() => { // the server lists demo accounts only when it is set up to (SHOW_DEMO_LOGIN)
    let live = true;
    fetch('/api/demo-accounts').then((r) => r.json()).then((d) => live && setDemo(d.accounts || [])).catch(() => {});
    return () => { live = false; };
  }, []);
  return (
    <div className="flex min-h-screen items-center justify-center bg-emerald-50/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-[0_2px_10px_rgba(15,118,110,0.12)] ring-1 ring-slate-100">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-xl font-bold text-slate-900">Asha-Awaaz</h1>
          <div className="flex rounded-full bg-slate-100 p-0.5" role="group" aria-label="Language">
            {LANGS.map(([code, label]) => (
              <button key={code} type="button" onClick={() => setLang(code)} aria-pressed={lang === code}
                className={`min-h-[44px] rounded-full px-2.5 text-sm font-medium ${lang === code ? 'bg-white text-emerald-800 shadow' : 'text-slate-700'}`}>{label}</button>
            ))}
          </div>
        </div>
        <h2 className="mt-3 text-lg font-medium text-slate-800">{t.title}</h2>
        <p className="mt-1 text-sm text-slate-600">{t.hint}</p>
        {message && <p role="status" className="mt-3 rounded-lg bg-sky-50 p-2 text-sm text-sky-900">{message}</p>}
        <SignInForm lang={lang} onSignIn={onSignIn} autoFocus phone={phone} setPhone={setPhone} pin={pin} setPin={setPin} />
        <DemoAccounts lang={lang} accounts={demo} onUse={(a) => { setPhone(a.phone); setPin(a.pin); }} />
      </div>
    </div>
  );
}

/** Who is signed in, sync now, sign out. */
export function AccountSheet({ lang, user, syncing, onSignOut, onSyncNow, onClose }) {
  const t = accountText(lang);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={t.account} onClick={onClose}>
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">{t.account}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600"><CloseIcon className="h-5 w-5" /></button>
        </div>
        <div className="mt-3 space-y-3">
          <p className="text-base text-slate-800">{t.signedAs} <strong>{user.name}</strong> ({user.phone})</p>
          <Btn className="w-full" onClick={onSyncNow} disabled={syncing}>{syncing ? t.syncing : t.syncNow}</Btn>
          <Btn variant="outline" className="w-full" onClick={onSignOut}>{t.out}</Btn>
        </div>
      </div>
    </div>
  );
}

/** Unread messages from the ANM, shown above the day's work. */
export function NotesCard({ lang, notes, onSeen }) {
  const t = accountText(lang);
  const unread = (notes || []).filter((n) => !n.read);
  if (!unread.length) return null;
  return (
    <div className="space-y-2 px-4 pt-3" aria-live="polite">
      {unread.map((n) => (
        <Card key={n.id} tone="info" className="flex items-start gap-3">
          <ChatIcon className="mt-1 h-5 w-5 shrink-0 text-sky-700" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-sky-900">{t.msg}{n.from ? ` · ${n.from}` : ''}{n.patientName ? ` · ${n.patientName}` : ''}</p>
            <p className="mt-0.5 break-words text-base text-slate-900">{n.text}</p>
          </div>
          <Btn variant="outline" className="min-h-[44px] shrink-0 px-3 text-sm" onClick={() => onSeen(n.id)}>{t.seen}</Btn>
        </Card>
      ))}
    </div>
  );
}
