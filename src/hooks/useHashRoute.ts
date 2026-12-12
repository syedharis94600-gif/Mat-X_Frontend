import { useCallback, useEffect, useState } from 'react';
import type { AppRouteKey } from '@/src/types';

export interface RouteMeta {
  group: string;
  title: string;
}

export const ROUTES: Record<AppRouteKey, RouteMeta> = {
  overview: { group: 'Workspace', title: 'Overview' },
  materials: { group: 'Workspace', title: 'Materials' },
  predictions: { group: 'Engineering', title: 'Predictions' },
  'material-state': { group: 'Engineering', title: 'Material State' },
  microstructure: { group: 'Engineering', title: 'Microstructure' },
  'process-history': { group: 'Engineering', title: 'Process History' },
  'fatigue-damage': { group: 'Engineering', title: 'Fatigue and Damage' },
  investigations: { group: 'Research', title: 'Investigations' },
  evidence: { group: 'Research', title: 'Evidence' },
  datasets: { group: 'Research', title: 'Datasets' },
  reports: { group: 'Outputs', title: 'Engineering Reports' },
  settings: { group: 'System', title: 'Settings' },
};

export function isValidRoute(key: string): key is AppRouteKey {
  return Object.prototype.hasOwnProperty.call(ROUTES, key);
}

function readRouteFromHash(): AppRouteKey {
  if (typeof window === 'undefined') return 'overview';
  const raw = window.location.hash.replace(/^#/, '');
  return isValidRoute(raw) ? raw : 'overview';
}

export function useHashRoute(): {
  route: AppRouteKey;
  routeMeta: RouteMeta;
  navigateTo: (routeKey: AppRouteKey | string) => void;
} {
  const [route, setRoute] = useState<AppRouteKey>(() => readRouteFromHash());

  useEffect(() => {
    const onHashChange = (): void => {
      setRoute(readRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((routeKey: AppRouteKey | string) => {
    const next: AppRouteKey = isValidRoute(routeKey) ? routeKey : 'overview';
    setRoute(next);
    if (typeof window !== 'undefined' && window.location.hash !== `#${next}`) {
      window.history.replaceState(null, '', `#${next}`);
    }
  }, []);

  return {
    route,
    routeMeta: ROUTES[route],
    navigateTo,
  };
}
