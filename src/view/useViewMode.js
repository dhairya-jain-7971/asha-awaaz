// React state for the view mode. Prefs live in localStorage when available,
// otherwise only in memory (the app still works, the popup just comes back
// on the next visit).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserStorage, readViewPrefs, resolveView, safeSet, VIEW_KEYS } from './viewMode.js';

export function useViewMode() {
  const storage = useMemo(getBrowserStorage, []);
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1024 : window.innerWidth));
  const [prefs, setPrefs] = useState(() => readViewPrefs(storage));

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const choose = useCallback((mode) => {
    setPrefs((p) => ({ ...p, mode }));
    safeSet(storage, VIEW_KEYS.mode, mode);
  }, [storage]);

  const dismissNote = useCallback(() => {
    setPrefs((p) => ({ ...p, noteDismissed: true }));
    safeSet(storage, VIEW_KEYS.noteDismissed, '1');
  }, [storage]);

  const restoreNote = useCallback(() => {
    setPrefs((p) => ({ ...p, noteDismissed: false }));
    safeSet(storage, VIEW_KEYS.noteDismissed, null);
  }, [storage]);

  return { ...resolveView({ width, ...prefs }), width, choose, dismissNote, restoreNote };
}
