import type { RefObject } from 'react';
import { useAppState, type RouteMeta } from '@/src/hooks';
import type { AppRouteKey } from '@/src/types';
import { isNetworkFailure } from '@/src/utils/validation';

export interface TopbarProps {
  routeMeta: RouteMeta;
  mobileOpen: boolean;
  menuButtonRef?: RefObject<HTMLButtonElement | null>;
  onToggleMobile: () => void;
  onNavigate: (route: AppRouteKey) => void;
  onRetryConnection: () => void;
}

export function Topbar({
  routeMeta,
  mobileOpen,
  menuButtonRef,
  onToggleMobile,
  onNavigate,
  onRetryConnection,
}: TopbarProps) {
  const { settings, selectedMaterialId, health } = useAppState();

  let healthClass = 'status-inline status-warn';
  let healthText = '▲ Checking';
  if (health.status === 'connected') {
    healthClass = 'status-inline status-ok';
    healthText = settings.demoMode ? '● Fixture Active' : '● Connected';
  } else if (health.status === 'unavailable') {
    healthClass = 'status-inline status-err';
    if (health.error && !isNetworkFailure(health.error)) {
      healthText = `✖ HTTP ${health.error.status}`;
    } else {
      healthText = '✖ Backend unavailable';
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          ref={menuButtonRef}
          type="button"
          className="mobile-menu-btn"
          aria-controls="sidebar"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={onToggleMobile}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M2.5 5h13M2.5 9h13M2.5 13h13" />
          </svg>
        </button>
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <span>MAT-X</span>
          <span aria-hidden="true">/</span>
          <span>{routeMeta.group}</span>
          <span aria-hidden="true">/</span>
          <span className="breadcrumbs-current">{routeMeta.title}</span>
        </nav>
      </div>

      <div className="topbar-center">
        <span>Active Material:</span>
        <span className="mono">{selectedMaterialId || 'None selected'}</span>
      </div>

      <div className="topbar-right">
        <span className={healthClass} aria-live="polite">
          {healthText}
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onRetryConnection}
        >
          Retry
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => onNavigate('settings')}
        >
          Settings
        </button>
      </div>
    </header>
  );
}
