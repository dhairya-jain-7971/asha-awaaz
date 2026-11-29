// View-mode rules (pure, testable). The app is built for phones; on a desktop
// screen the judge chooses between a phone frame ("mobile") and a desktop
// layout ("web"). Phones (< 768px) always get the plain mobile layout.

export const DESKTOP_MIN_WIDTH = 768;
export const VIEW_MODES = ['mobile', 'web'];
export const VIEW_KEYS = { mode: 'aa.view.mode', noteDismissed: 'aa.view.noteDismissed' };

export const isDesktopWidth = (width) => Number(width) >= DESKTOP_MIN_WIDTH;

/** localStorage may be missing or throw (private mode, blocked site data). */
export function getBrowserStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function safeGet(storage, key) {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

/** Returns true if the value was stored. value === null removes the key. */
export function safeSet(storage, key, value) {
  try {
    if (!storage) return false;
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function readViewPrefs(storage) {
  const mode = safeGet(storage, VIEW_KEYS.mode);
  return {
    mode: VIEW_MODES.includes(mode) ? mode : null,
    noteDismissed: safeGet(storage, VIEW_KEYS.noteDismissed) === '1',
  };
}

/**
 * What to render for a viewport width and the remembered prefs.
 *  device: 'phone' | 'desktop'
 *  view:   'mobile' | 'web'          (goes on the root as data-view)
 *  framed: phone frame around the mobile layout (desktop only)
 *  showPopup: first-visit choice dialog (desktop, no choice yet)
 *  showNote: sticky note (desktop, choice made, not dismissed)
 *  showViewControl: tiny "View" control (desktop, note dismissed)
 */
export function resolveView({ width, mode = null, noteDismissed = false }) {
  if (!isDesktopWidth(width)) {
    return { device: 'phone', view: 'mobile', framed: false, showPopup: false, showNote: false, showViewControl: false };
  }
  const chosen = VIEW_MODES.includes(mode);
  const view = chosen ? mode : 'mobile';
  return {
    device: 'desktop',
    view,
    framed: view === 'mobile',
    showPopup: !chosen,
    showNote: chosen && !noteDismissed,
    showViewControl: chosen && noteDismissed,
  };
}

const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const INTERACTIVE = new Set(['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT', 'SUMMARY', 'LABEL']);

/**
 * Keyboard shortcut for the mic: "M" anywhere except while typing,
 * Space only when focus is not on something Space already activates.
 * Returns 'toggle_mic' or null.
 */
export function shortcutAction(event, { dialogOpen = false } = {}) {
  if (dialogOpen || event.defaultPrevented || event.repeat) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const t = event.target || {};
  const tag = String(t.tagName || '').toUpperCase();
  const editable = TYPING.has(tag) || t.isContentEditable === true;
  if (editable) return null;
  if (event.key === 'm' || event.key === 'M') return 'toggle_mic';
  if (event.key === ' ' || event.code === 'Space') {
    const role = typeof t.getAttribute === 'function' ? t.getAttribute('role') : null;
    if (INTERACTIVE.has(tag) || ['button', 'tab', 'link', 'checkbox', 'menuitem', 'menuitemradio'].includes(role)) return null;
    return 'toggle_mic';
  }
  return null;
}
