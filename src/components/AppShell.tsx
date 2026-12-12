import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAppState, type RouteMeta } from '@/src/hooks';
import type { AppRouteKey } from '@/src/types';
import { DemoBanner } from './DemoBanner';
import { Sidebar } from './Sidebar';
import { ToastRegion } from './ToastRegion';
import { Topbar } from './Topbar';

export interface AppShellProps {
  activeRoute: AppRouteKey;
  routeMeta: RouteMeta;
  onNavigate: (route: AppRouteKey) => void;
  children: ReactNode;
}

export function AppShell({
  activeRoute,
  routeMeta,
  onNavigate,
  children,
}: AppShellProps) {
  const { updateSettings, probeBackend, showToast } = useAppState();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const handleCloseMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => {
      menuButtonRef.current?.focus();
    }, 20);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && mobileOpen) {
        handleCloseMobile();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, handleCloseMobile]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onDesktop = (ev: MediaQueryListEvent | MediaQueryList) => {
      if (ev.matches) setMobileOpen(false);
    };
    onDesktop(mq);
    mq.addEventListener('change', onDesktop);
    return () => mq.removeEventListener('change', onDesktop);
  }, []);

  const handleNavigate = useCallback(
    (route: AppRouteKey) => {
      setMobileOpen(false);
      onNavigate(route);
    },
    [onNavigate]
  );

  const handleDisableDemo = useCallback(() => {
    const next = updateSettings({ demoMode: false }, { clearCache: true });
    void probeBackend(next);
    showToast('Demo fixture mode disabled.', 'info');
  }, [updateSettings, probeBackend, showToast]);

  const handleRetryConnection = useCallback(() => {
    void probeBackend();
  }, [probeBackend]);

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="app-shell">
        <Sidebar
          activeRoute={activeRoute}
          mobileOpen={mobileOpen}
          onNavigate={handleNavigate}
          onCloseMobile={handleCloseMobile}
        />

        <div className="app-main">
          <DemoBanner
            onNavigate={handleNavigate}
            onDisableDemo={handleDisableDemo}
          />
          <Topbar
            routeMeta={routeMeta}
            mobileOpen={mobileOpen}
            menuButtonRef={menuButtonRef}
            onToggleMobile={() => setMobileOpen((v) => !v)}
            onNavigate={handleNavigate}
            onRetryConnection={handleRetryConnection}
          />
          <main id="main-content" className="content-area" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>

      <ToastRegion />
    </>
  );
}
