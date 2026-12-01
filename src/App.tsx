import { useState, useEffect, Suspense, lazy, useCallback } from 'react';
import { isSessionVerified, clearSessionVerification, ensureHashedPin, prewarmSessionCache } from './utils/auth';
import { clearApiSessionCache } from './utils/apiClient';
import PinLockScreen from './components/PinLockScreen';
import DashboardLoading from './components/DashboardLoading';
import { useAutoLock } from './hooks/useAutoLock';
const MainApp = lazy(() => import('./MainApp'));

export default function App() {
  const [pinVerified, setPinVerified] = useState(() => isSessionVerified());
  const handleLock = useCallback(() => {
    clearSessionVerification();
    clearApiSessionCache();
    setPinVerified(false);
  }, []);

  // Adaptive auto-lock timeout: 5 minutes on mobile PWA, 15 minutes on desktop web
  const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
  const autoLockTimeout = isMobile ? 300000 : 900000;
  useAutoLock(pinVerified ? handleLock : () => {}, autoLockTimeout);

  useEffect(() => {
    // Eagerly prefetch MainApp chunk + portfolio data while user is viewing PIN screen
    if (!pinVerified) {
      const prefetch = async () => {
        // 1. Pre-warm MainApp JS chunk
        import('./MainApp').catch(() => {});

        // 2. Pre-warm portfolio data fetch using the cached PIN hash from the last session.
        //    ensureHashedPin() reads from sessionStorage/localStorage — zero network cost.
        //    If there is a valid hash, kick off the data fetch so SWR cache is warm
        //    by the time the user finishes PIN entry.
        try {
          const cachedHash = await ensureHashedPin();
          if (cachedHash) {
            prewarmSessionCache(cachedHash);
          }
        } catch {
          // No cached hash available — user must verify PIN first
        }
      };

      let ricId: number | undefined;
      let timerId: ReturnType<typeof setTimeout> | undefined;
      let cancelled = false;
      const runPrefetch = () => {
        if (!cancelled) void prefetch();
      };

      const win = window as unknown as {
        requestIdleCallback?: (cb: () => void) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (win.requestIdleCallback) {
        ricId = win.requestIdleCallback(runPrefetch);
      } else {
        timerId = setTimeout(runPrefetch, 300);
      }
      return () => {
        cancelled = true;
        if (ricId !== undefined && win.cancelIdleCallback) {
          win.cancelIdleCallback(ricId);
        }
        if (timerId !== undefined) {
          clearTimeout(timerId);
        }
      };
    }
  }, [pinVerified]);

  useEffect(() => {
    const globalWin = window as unknown as { __lastInputSource?: string; __lastShortcutTime?: number };
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'R') {
        globalWin.__lastInputSource = 'keyboard';
        globalWin.__lastShortcutTime = Date.now();
      }
    }
    function handleTouchStart() {
      globalWin.__lastInputSource = 'touch';
    }
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('touchstart', handleTouchStart, { capture: true });
    };
  }, []);

  // PIN Lock Gate
  if (!pinVerified) {
    return (
      <PinLockScreen
        onUnlock={() => {
          try {
            performance.mark('app_unlocked');
          } catch {
            // ignore environments without performance.mark
          }
          setPinVerified(true);
        }}
      />
    );
  }

  return (
    <Suspense fallback={<DashboardLoading />}>
      <MainApp onAuthExpired={handleLock} />
    </Suspense>
  );
}
