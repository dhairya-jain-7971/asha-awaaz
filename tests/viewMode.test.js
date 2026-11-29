import { describe, it, expect } from 'vitest';
import {
  resolveView, readViewPrefs, safeGet, safeSet, isDesktopWidth, shortcutAction, VIEW_KEYS, DESKTOP_MIN_WIDTH,
} from '../src/view/viewMode.js';

const memoryStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
const brokenStorage = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceeded'); },
  removeItem() { throw new Error('SecurityError'); },
};

describe('default view by viewport width', () => {
  it('phones (< 768px) always get the plain mobile layout, no popup, no note', () => {
    for (const width of [320, 360, 767]) {
      expect(resolveView({ width, mode: 'web', noteDismissed: false })).toEqual({
        device: 'phone', view: 'mobile', framed: false, showPopup: false, showNote: false, showViewControl: false,
      });
    }
  });
  it('desktop (>= 768px) with no choice yet: phone frame behind the first-visit popup', () => {
    expect(DESKTOP_MIN_WIDTH).toBe(768);
    expect(isDesktopWidth(768)).toBe(true);
    expect(resolveView({ width: 1280 })).toMatchObject({ device: 'desktop', view: 'mobile', framed: true, showPopup: true, showNote: false });
  });
});

describe('remembered choice', () => {
  it('"mobile" chosen: frame, no popup, sticky note', () => {
    const prefs = readViewPrefs(memoryStorage({ [VIEW_KEYS.mode]: 'mobile' }));
    expect(prefs).toEqual({ mode: 'mobile', noteDismissed: false });
    expect(resolveView({ width: 1920, ...prefs })).toMatchObject({ view: 'mobile', framed: true, showPopup: false, showNote: true, showViewControl: false });
  });
  it('"web" chosen: no frame, no popup', () => {
    const prefs = readViewPrefs(memoryStorage({ [VIEW_KEYS.mode]: 'web' }));
    expect(resolveView({ width: 1280, ...prefs })).toMatchObject({ view: 'web', framed: false, showPopup: false, showNote: true });
  });
  it('ignores junk values', () => {
    expect(readViewPrefs(memoryStorage({ [VIEW_KEYS.mode]: 'tablet' })).mode).toBeNull();
  });
  it('writes and removes values', () => {
    const s = memoryStorage();
    expect(safeSet(s, VIEW_KEYS.mode, 'web')).toBe(true);
    expect(safeGet(s, VIEW_KEYS.mode)).toBe('web');
    expect(safeSet(s, VIEW_KEYS.mode, null)).toBe(true);
    expect(safeGet(s, VIEW_KEYS.mode)).toBeNull();
  });
});

describe('dismissed sticky note', () => {
  it('hides the note and shows the tiny View control instead', () => {
    const prefs = readViewPrefs(memoryStorage({ [VIEW_KEYS.mode]: 'web', [VIEW_KEYS.noteDismissed]: '1' }));
    expect(prefs.noteDismissed).toBe(true);
    expect(resolveView({ width: 1280, ...prefs })).toMatchObject({ showNote: false, showViewControl: true });
  });
  it('never shows the note before a choice is made', () => {
    expect(resolveView({ width: 1280, mode: null, noteDismissed: false }).showNote).toBe(false);
  });
});

describe('storage unavailable', () => {
  it('reads fall back to defaults without throwing', () => {
    expect(readViewPrefs(brokenStorage)).toEqual({ mode: null, noteDismissed: false });
    expect(readViewPrefs(null)).toEqual({ mode: null, noteDismissed: false });
    expect(readViewPrefs(undefined)).toEqual({ mode: null, noteDismissed: false });
  });
  it('writes report failure without throwing', () => {
    expect(safeSet(brokenStorage, VIEW_KEYS.mode, 'web')).toBe(false);
    expect(safeSet(null, VIEW_KEYS.mode, 'web')).toBe(false);
  });
  it('the app still works: desktop shows the popup, choice then lives in memory', () => {
    const prefs = readViewPrefs(brokenStorage);
    expect(resolveView({ width: 1280, ...prefs }).showPopup).toBe(true);
    expect(resolveView({ width: 1280, ...prefs, mode: 'web' })).toMatchObject({ view: 'web', showPopup: false });
  });
});

describe('mic keyboard shortcut', () => {
  const ev = (key, target = { tagName: 'BODY' }, extra = {}) => ({ key, code: key === ' ' ? 'Space' : `Key${key.toUpperCase()}`, target, ...extra });
  it('M or Space toggles the mic when nothing is focused', () => {
    expect(shortcutAction(ev('m'))).toBe('toggle_mic');
    expect(shortcutAction(ev('M'))).toBe('toggle_mic');
    expect(shortcutAction(ev(' '))).toBe('toggle_mic');
  });
  it('is ignored while typing, in dialogs, with modifiers or on repeat', () => {
    expect(shortcutAction(ev('m', { tagName: 'INPUT' }))).toBeNull();
    expect(shortcutAction(ev('m', { tagName: 'DIV', isContentEditable: true }))).toBeNull();
    expect(shortcutAction(ev('m'), { dialogOpen: true })).toBeNull();
    expect(shortcutAction(ev('m', undefined, { ctrlKey: true }))).toBeNull();
    expect(shortcutAction(ev('m', undefined, { repeat: true }))).toBeNull();
  });
  it('Space keeps its normal job on buttons, links and tabs', () => {
    expect(shortcutAction(ev(' ', { tagName: 'BUTTON' }))).toBeNull();
    expect(shortcutAction(ev(' ', { tagName: 'DIV', getAttribute: () => 'tab' }))).toBeNull();
    expect(shortcutAction(ev('m', { tagName: 'BUTTON' }))).toBe('toggle_mic');
  });
  it('other keys do nothing', () => {
    expect(shortcutAction(ev('k'))).toBeNull();
  });
});
