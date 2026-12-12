import { useAppState } from '@/src/hooks';
import type { AppRouteKey } from '@/src/types';

export function DemoBanner({
  onNavigate,
  onDisableDemo,
}: {
  onNavigate: (route: AppRouteKey) => void;
  onDisableDemo: () => void;
}) {
  const { settings } = useAppState();

  return (
    <div
      className={`demo-banner${settings.demoMode ? ' is-visible' : ''}`}
      role="alert"
      aria-live="polite"
    >
      <span>DEMONSTRATION FIXTURE, NOT REAL SCIENTIFIC DATA</span>
      <div className="demo-banner-actions">
        <button
          type="button"
          className="demo-banner-btn"
          onClick={() => onNavigate('settings')}
        >
          Settings
        </button>
        <button
          type="button"
          className="demo-banner-btn"
          onClick={onDisableDemo}
        >
          Turn off demo mode
        </button>
      </div>
    </div>
  );
}
