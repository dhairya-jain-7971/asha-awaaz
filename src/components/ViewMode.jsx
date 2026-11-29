// Desktop-only view-mode UI: first-visit dialog, sticky note, "View" control.
import { useEffect, useRef, useState } from 'react';
import { ui } from '../lib/i18n.js';
import { CloseIcon, PhoneDeviceIcon, MonitorIcon } from './Icons.jsx';

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep Tab / Shift+Tab inside `root`. */
function trapTab(e, root) {
  if (e.key !== 'Tab' || !root) return;
  const els = [...root.querySelectorAll(FOCUSABLE)];
  if (!els.length) return;
  const first = els[0];
  const last = els[els.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  else if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
}

export function ViewModeDialog({ lang, onMobile, onWeb }) {
  const ref = useRef(null);
  const primary = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    primary.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onMobile(); return; }
      trapTab(e, ref.current);
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) prev.focus();
    };
  }, [onMobile]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="view-dialog-title"
        aria-describedby="view-dialog-text"
        className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-emerald-100"
      >
        <button
          type="button"
          onClick={onMobile}
          aria-label={ui(lang, 'viewCloseLabel')}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" aria-hidden><PhoneDeviceIcon className="h-6 w-6" /></div>
        <h2 id="view-dialog-title" className="pr-10 text-xl font-bold leading-snug text-slate-900">{ui(lang, 'viewPopupTitle')}</h2>
        <p id="view-dialog-text" className="mt-2 text-base text-slate-600">{ui(lang, 'viewPopupText')}</p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            ref={primary}
            type="button"
            onClick={onMobile}
            className="min-h-[52px] rounded-xl bg-emerald-600 px-4 text-base font-medium text-white shadow-sm hover:bg-emerald-700"
          >
            {ui(lang, 'viewContinue')}
          </button>
          <button
            type="button"
            onClick={onWeb}
            className="min-h-[48px] rounded-xl px-4 text-base font-medium text-cyan-800 underline-offset-4 hover:bg-cyan-50 hover:underline"
          >
            {ui(lang, 'viewSwitchWebLink')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Sticky note. variant "floating": fixed bottom-right in the desktop gutter
 * beside the phone frame (never over it). variant "inline": in the sidebar.
 */
export function StickyNote({ lang, view, onSwitch, onDismiss, variant = 'floating' }) {
  const floating = variant === 'floating';
  return (
    <aside
      aria-label={ui(lang, 'noteBuilt')}
      className={`${floating
        ? 'fixed bottom-6 right-4 z-40 w-[min(15rem,calc((100vw-390px)/2-2rem))] rotate-[1.5deg]'
        : 'relative w-full'} rounded-xl bg-amber-50 p-3 pr-9 text-sm text-amber-950 shadow-md ring-1 ring-amber-200`}
    >
      <span className="absolute right-0 top-0 h-5 w-5 rounded-bl-lg rounded-tr-xl bg-amber-200/80" aria-hidden />
      <button
        type="button"
        onClick={onDismiss}
        aria-label={ui(lang, 'noteDismiss')}
        className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full text-amber-800 hover:bg-amber-100"
      >
        <CloseIcon className="h-4 w-4" />
      </button>
      <p className="font-medium">{ui(lang, 'noteBuilt')}</p>
      <p>{view === 'web' ? ui(lang, 'noteViewingWeb') : ui(lang, 'noteViewingMobile')}</p>
      <button
        type="button"
        onClick={onSwitch}
        className="mt-2 min-h-[40px] w-full rounded-lg bg-white px-2 text-left text-sm font-medium text-cyan-800 ring-1 ring-amber-200 hover:bg-cyan-50 hover:ring-cyan-300"
      >
        {view === 'web' ? ui(lang, 'noteSwitchMobile') : ui(lang, 'noteSwitchWeb')} →
      </button>
    </aside>
  );
}

/** Tiny "View" control shown in the top bar after the note was dismissed. */
export function ViewControl({ lang, view, onChoose, onShowNote, compact = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const item = (label, active, onClick) => (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      onClick={() => { setOpen(false); onClick(); }}
      className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-emerald-50"
    >
      <span className={`h-2.5 w-2.5 rounded-full ${active ? 'bg-emerald-600' : 'ring-1 ring-slate-300'}`} aria-hidden />
      {label}
    </button>
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ui(lang, 'viewMenuLabel')}
        className={`flex min-h-[36px] items-center gap-1 rounded-full bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${compact ? '' : 'px-3'}`}
      >
        <MonitorIcon className="h-4 w-4" /> {ui(lang, 'viewControl')} ▾
      </button>
      {open && (
        <div role="menu" aria-label={ui(lang, 'viewMenuLabel')} className="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl bg-white p-1 shadow-xl ring-1 ring-slate-200">
          {item(ui(lang, 'viewMobile'), view === 'mobile', () => onChoose('mobile'))}
          {item(ui(lang, 'viewWeb'), view === 'web', () => onChoose('web'))}
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); onShowNote(); }}
            className="flex min-h-[44px] w-full items-center rounded-lg px-3 text-left text-sm font-medium text-amber-900 hover:bg-amber-50"
          >
            {ui(lang, 'viewShowNote')}
          </button>
        </div>
      )}
    </div>
  );
}
