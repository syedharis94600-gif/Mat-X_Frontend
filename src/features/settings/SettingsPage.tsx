import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DEFAULT_BASE_URL } from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  LoadingSkeleton,
  ModelStatusBadge,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type { AppRouteKey, RegisteredModelEntry } from '@/src/types';
import { isNetworkFailure } from '@/src/utils/validation';

export interface SettingsPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

interface OpenApiPathRow {
  path: string;
  methods: string;
  summary: string;
}

export function SettingsPage({ onNavigate }: SettingsPageProps) {
  const {
    settings,
    health,
    openapi,
    models,
    updateSettings,
    resetBaseUrl,
    probeBackend,
    showToast,
  } = useAppState();

  const [baseUrlInput, setBaseUrlInput] = useState(settings.baseUrl);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setBaseUrlInput(settings.baseUrl);
  }, [settings.baseUrl]);

  const pathRows: OpenApiPathRow[] = useMemo(() => {
    const pathsObj = openapi.paths || {};
    return Object.keys(pathsObj)
      .sort()
      .map((p) => {
        const entry = pathsObj[p] || {};
        const firstOp = Object.values(entry)[0];
        return {
          path: p,
          methods: Object.keys(entry)
            .map((m) => m.toUpperCase())
            .join(', '),
          summary: firstOp?.summary || '',
        };
      });
  }, [openapi.paths]);

  const handleSaveUrl = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = baseUrlInput.trim().replace(/\/+$/, '');
    if (raw && !/^https?:\/\/.+/.test(raw)) {
      showToast('Enter a valid http:// or https:// BASE_URL (or leave blank for relative /api/v1).', 'error');
      return;
    }
    const next = updateSettings({ baseUrl: raw }, { clearCache: true });
    setTesting(true);
    const ok = await probeBackend(next);
    setTesting(false);
    if (ok) {
      showToast('Backend connection verified.', 'ok');
    } else {
      showToast('Saved BASE_URL, but backend check failed.', 'error');
    }
  };

  const handleResetUrl = async () => {
    const next = resetBaseUrl();
    setBaseUrlInput(next.baseUrl);
    setTesting(true);
    const ok = await probeBackend(next);
    setTesting(false);
    showToast(
      ok ? 'BASE_URL reset to default; connection verified.' : 'BASE_URL reset to default.',
      ok ? 'ok' : 'info'
    );
  };

  const handleToggleDemo = async (checked: boolean) => {
    const next = updateSettings({ demoMode: checked }, { clearCache: true });
    setTesting(true);
    await probeBackend(next);
    setTesting(false);
    showToast(
      checked ? 'Demo fixture mode enabled.' : 'Demo fixture mode disabled.',
      checked ? 'ok' : 'info'
    );
  };

  const defaultLabel = DEFAULT_BASE_URL || 'Relative (/api/v1)';

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>System Settings &amp; Backend Configuration</h1>
          <div className="text-secondary">
            Configure the MAT-X FastAPI BASE_URL, demonstration fixture mode, display precision, and inspect live OpenAPI/model metadata.
          </div>
        </div>
      </div>

      <div className="grid-2">
        <form className="panel stack-md" onSubmit={handleSaveUrl} noValidate>
          <div className="panel-header">
            <h2 className="h3">Backend Connection (BASE_URL)</h2>
            <span
              className={`status-inline ${
                health.status === 'connected'
                  ? 'status-ok'
                  : health.status === 'checking'
                    ? 'status-warn'
                    : health.error && !isNetworkFailure(health.error)
                      ? ''
                      : 'status-err'
              }`}
              style={
                health.status === 'unavailable' &&
                health.error &&
                !isNetworkFailure(health.error)
                  ? { color: 'var(--ink-primary)' }
                  : undefined
              }
            >
              {health.status === 'connected'
                ? '● Connected'
                : health.status === 'checking'
                  ? '▲ Checking'
                  : health.error && !isNetworkFailure(health.error)
                    ? `○ HTTP ${String(health.error.status)}`
                    : '✖ Backend unavailable'}
            </span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="set-base-url">
              BASE_URL (FastAPI Server)
            </label>
            <input
              id="set-base-url"
              className="input input-mono"
              type="url"
              value={baseUrlInput}
              placeholder={defaultLabel}
              onChange={(e) => setBaseUrlInput(e.target.value)}
            />
            <div className="field-hint">
              Default server: <span className="mono">{defaultLabel}</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="submit" className="btn btn-primary" disabled={testing}>
              {testing ? 'Testing...' : 'Save & Test Connection'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={testing}
              onClick={() => void handleResetUrl()}
            >
              Reset to Default
            </button>
          </div>
          {health.error && !settings.demoMode ? (
            !isNetworkFailure(health.error) ? (
              <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
                <strong>
                  Last Health Check HTTP {String(health.error.status)}:
                </strong>{' '}
                {health.error.message}
              </div>
            ) : (
              <div className="notice-box notice-err" style={{ fontSize: '12px' }}>
                <strong>Last Health Check Error:</strong> {health.error.message}
              </div>
            )
          ) : null}
          {health.data ? (
            <div
              className="panel-recessed mono"
              style={{ fontSize: '11px', whiteSpace: 'pre-wrap' }}
            >
              {JSON.stringify(health.data, null, 2)}
            </div>
          ) : null}
        </form>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Demonstration &amp; Display Preferences</h2>
          </div>

          <div className="panel-recessed stack-sm">
            <label className="toggle-wrap" htmlFor="set-demo-toggle">
              <input
                id="set-demo-toggle"
                className="toggle-input"
                type="checkbox"
                checked={settings.demoMode}
                onChange={(e) => void handleToggleDemo(e.target.checked)}
              />
              <div>
                <div style={{ fontWeight: 600, fontSize: '13px' }}>
                  Demo fixture mode
                </div>
                <div className="text-caption">
                  OFF by default. When ON, uses local synthetic demonstration fixtures and displays a persistent warning banner on every screen.
                </div>
              </div>
            </label>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="set-precision">
                Decimal Precision
              </label>
              <select
                id="set-precision"
                className="select"
                value={String(settings.precision)}
                onChange={(e) => {
                  updateSettings({ precision: Number(e.target.value) });
                  showToast('Numeric display precision updated.', 'ok');
                }}
              >
                <option value="1">1 decimal place</option>
                <option value="2">2 decimal places</option>
                <option value="3">3 decimal places</option>
                <option value="4">4 decimal places</option>
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="set-density">
                Table Row Density
              </label>
              <select
                id="set-density"
                className="select"
                value={settings.compactTables ? 'compact' : 'standard'}
                onChange={(e) => {
                  updateSettings({ compactTables: e.target.value === 'compact' });
                  showToast('Table density updated.', 'ok');
                }}
              >
                <option value="standard">Standard</option>
                <option value="compact">Compact</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="panel stack-sm">
        <div className="panel-header">
          <h2 className="h3">Model Registry Info (GET /api/v1/models)</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span className="mono text-caption tabular">
              {models.loaded
                ? `${models.items.length} registered models`
                : 'Not loaded'}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void probeBackend()}
            >
              Refresh Models
            </button>
          </div>
        </div>
        {(health.status === 'checking' || testing) && !models.loaded ? (
          <LoadingSkeleton lines={3} />
        ) : models.loaded ? (
          <DataTable<RegisteredModelEntry>
            columns={[
              { label: 'Model Name', key: 'name', mono: true },
              {
                label: 'Availability',
                render: (r) => <ModelStatusBadge status={r.status} />,
              },
              { label: 'Backend Status', key: 'status', mono: true },
              {
                label: 'Error',
                render: (r) => (
                  <span className="mono">{r.error || 'N/A'}</span>
                ),
              },
            ]}
            rows={models.items}
            rowId={(r) => r.name}
            emptyTitle="No registered models"
            emptyText="GET /api/v1/models returned no entries in registered_models."
          />
        ) : models.error && !settings.demoMode ? (
          <BackendUnavailablePanel
            err={models.error}
            contextLabel="Unable to load model info from GET /api/v1/models."
            onRetry={() => void probeBackend()}
            onNavigate={onNavigate}
          />
        ) : (
          <div className="text-secondary">
            Connect to the backend or enable Demo fixture mode to inspect registered models.
          </div>
        )}
      </div>

      <div className="panel stack-sm">
        <div className="panel-header">
          <h2 className="h3">Live OpenAPI Specification (/openapi.json)</h2>
          <span className="mono text-caption">
            {openapi.loaded ? `${pathRows.length} paths discovered` : 'Not loaded'}
          </span>
        </div>
        {(health.status === 'checking' || testing) && !openapi.loaded ? (
          <LoadingSkeleton lines={3} />
        ) : openapi.loaded ? (
          <DataTable<OpenApiPathRow>
            columns={[
              { label: 'Methods', key: 'methods', mono: true },
              { label: 'Endpoint Path', key: 'path', mono: true },
              { label: 'Summary', key: 'summary' },
            ]}
            rows={pathRows}
            rowId={(r) => r.path}
            emptyTitle="No OpenAPI paths discovered"
            emptyText="GET /openapi.json returned an empty paths specification."
          />
        ) : (
          <div className="text-secondary">
            Connect to the backend or enable Demo fixture mode to inspect the authoritative /openapi.json specification.
          </div>
        )}
      </div>
    </div>
  );
}
