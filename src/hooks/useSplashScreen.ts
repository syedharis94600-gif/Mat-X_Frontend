import { useCallback, useEffect, useRef, useState } from 'react';

const SPLASH_STORAGE_KEY = 'matx_splash_seen';
let splashShownInModule = false;

function checkAndClaimSplashSlot(): boolean {
  if (splashShownInModule) return false;
  let seenInStorage = false;
  try {
    seenInStorage =
      typeof window !== 'undefined' &&
      Boolean(window.sessionStorage) &&
      window.sessionStorage.getItem(SPLASH_STORAGE_KEY) === '1';
  } catch {
    seenInStorage = false;
  }
  if (seenInStorage) {
    splashShownInModule = true;
    return false;
  }
  splashShownInModule = true;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore restricted storage errors
  }
  return true;
}

export function useSplashScreen(): {
  visible: boolean;
  fading: boolean;
  dismiss: () => void;
} {
  const [visible, setVisible] = useState<boolean>(() => checkAndClaimSplashSlot());
  const [fading, setFading] = useState(false);
  const dismissedRef = useRef(false);
  const autoTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (!visible || dismissedRef.current) return;
    dismissedRef.current = true;
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const fadeMs = prefersReduced ? 300 : 420;
    setFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, fadeMs);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const displayMs = prefersReduced ? 1500 : 2750;

    const onKeyDown = (e: KeyboardEvent): void => {
      e.stopPropagation();
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
      }
      dismiss();
    };

    document.addEventListener('keydown', onKeyDown, true);
    autoTimerRef.current = window.setTimeout(() => {
      dismiss();
    }, displayMs);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [visible, dismiss]);

  return { visible, fading, dismiss };
}
