import { AppShell, SplashScreen } from '@/src/components';
import {
  DatasetsPage,
  EvidencePage,
  FatigueDamagePage,
  InvestigationsPage,
  MaterialStatePage,
  MaterialsPage,
  MicrostructurePage,
  OverviewPage,
  PredictionsPage,
  ProcessHistoryPage,
  ReportsPage,
  SettingsPage,
} from '@/src/features';
import { AppStateProvider, useHashRoute } from '@/src/hooks';
import type { AppRouteKey } from '@/src/types';

function renderRouteContent(
  route: AppRouteKey,
  onNavigate: (r: AppRouteKey) => void
) {
  switch (route) {
    case 'overview':
      return <OverviewPage onNavigate={onNavigate} />;
    case 'materials':
      return <MaterialsPage onNavigate={onNavigate} />;
    case 'predictions':
      return <PredictionsPage onNavigate={onNavigate} />;
    case 'material-state':
      return <MaterialStatePage onNavigate={onNavigate} />;
    case 'microstructure':
      return <MicrostructurePage onNavigate={onNavigate} />;
    case 'process-history':
      return <ProcessHistoryPage onNavigate={onNavigate} />;
    case 'fatigue-damage':
      return <FatigueDamagePage onNavigate={onNavigate} />;
    case 'investigations':
      return <InvestigationsPage onNavigate={onNavigate} />;
    case 'evidence':
      return <EvidencePage onNavigate={onNavigate} />;
    case 'datasets':
      return <DatasetsPage onNavigate={onNavigate} />;
    case 'reports':
      return <ReportsPage onNavigate={onNavigate} />;
    case 'settings':
      return <SettingsPage onNavigate={onNavigate} />;
    default:
      return <OverviewPage onNavigate={onNavigate} />;
  }
}

export default function App() {
  const { route, routeMeta, navigateTo } = useHashRoute();

  return (
    <AppStateProvider>
      <SplashScreen />
      <AppShell
        activeRoute={route}
        routeMeta={routeMeta}
        onNavigate={navigateTo}
      >
        {renderRouteContent(route, navigateTo)}
      </AppShell>
    </AppStateProvider>
  );
}
