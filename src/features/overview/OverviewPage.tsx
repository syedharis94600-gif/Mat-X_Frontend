import { useEffect, useState } from 'react';
import {
  apiRequest,
  fetchEvidenceList,
  fetchFatigueResponse,
  fetchMicrostructureMaps,
  fetchSteelBenchMaterials,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  LoadingSkeleton,
  ModelStatusBadge,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type { AppRouteKey, RegisteredModelEntry } from '@/src/types';
import { extractDatasetDetail, isDatasetNotProvisionedError } from '@/src/utils/validation';

export interface OverviewPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

interface RepoSummaryCounts {
  loading: boolean;
  matCount: string;
  evdCount: string;
  mapCount: string;
  fatigueCount: string;
  expGCount: string;
}

const INITIAL_COUNTS: RepoSummaryCounts = {
  loading: false,
  matCount: 'N/A',
  evdCount: 'N/A',
  mapCount: 'N/A',
  fatigueCount: 'N/A',
  expGCount: 'N/A',
};

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const {
    settings,
    clientConfig,
    health,
    openapi,
    models,
    datasetStatus,
    updateDatasetStatus,
    setCacheSlice,
    probeBackend,
    lastInvestigation,
    lastReconstruction,
    lastReport,
  } = useAppState();

  const [counts, setCounts] = useState<RepoSummaryCounts>(INITIAL_COUNTS);

  const healthOk = health.status === 'connected';
  const baseUrlLabel = settings.baseUrl || 'Relative (/api/v1)';

  useEffect(() => {
    if (!healthOk) {
      setCounts(INITIAL_COUNTS);
      return;
    }

    let cancelled = false;
    setCounts((prev) => ({ ...prev, loading: true }));

    async function loadSummaryCounts() {
      const expGPaths = Object.keys(openapi.paths || {}).filter(
        (p) => /experiment[-_]?g/i.test(p) && Boolean(openapi.paths[p]?.get)
      );

      const [sbRes, evdRes, mapRes, fatRes, expGRes] = await Promise.allSettled([
        fetchSteelBenchMaterials(clientConfig, { limit: 25, offset: 0 }),
        fetchEvidenceList(clientConfig),
        fetchMicrostructureMaps(clientConfig),
        fetchFatigueResponse(clientConfig),
        expGPaths.length
          ? apiRequest<{ status?: string; records?: unknown[]; count?: number }>(
              'GET',
              expGPaths[0],
              clientConfig
            )
          : Promise.resolve(null),
      ]);

      if (cancelled) return;

      let matCount = 'N/A';
      if (sbRes.status === 'fulfilled') {
        const { records, totalMatches, response } = sbRes.value;
        if (records.length) {
          setCacheSlice('materials', records);
        }
        const rawTot =
          totalMatches !== null
            ? totalMatches
            : response.total_matches ??
              response.total ??
              response.total_count ??
              response.count ??
              response.record_count ??
              records.length;
        const nTot = Number(rawTot);
        matCount = Number.isFinite(nTot) ? `${nTot} records` : 'N/A';
        setCacheSlice('materialsTotalMatches', Number.isFinite(nTot) ? nTot : null);
      }

      let evdCount = 'N/A';
      if (evdRes.status === 'fulfilled') {
        const list = evdRes.value;
        setCacheSlice('evidence', list);
        evdCount = String(list.length);
      }

      let mapCount = 'N/A';
      if (mapRes.status === 'fulfilled') {
        const { raw, maps } = mapRes.value;
        const rawMapCount =
          raw.map_count !== undefined ? Number(raw.map_count) : maps.length;
        setCacheSlice('maps', maps);
        if (maps.length > 0 && rawMapCount > 0) {
          mapCount = String(rawMapCount);
          updateDatasetStatus({ microstructure: 'ready', microstructureDetail: '' });
        } else {
          mapCount = 'N/A';
          updateDatasetStatus({
            microstructure: 'pending',
            microstructureDetail: extractDatasetDetail(raw) || 'map_count: 0',
          });
        }
      } else if (mapRes.status === 'rejected') {
        mapCount = 'N/A';
        if (isDatasetNotProvisionedError(mapRes.reason)) {
          updateDatasetStatus({
            microstructure: 'pending',
            microstructureDetail: extractDatasetDetail(mapRes.reason),
          });
        }
      }

      let fatigueCount = 'N/A';
      if (fatRes.status === 'fulfilled') {
        const { raw, points } = fatRes.value;
        setCacheSlice('fatigue', points);
        if (points.length > 0) {
          fatigueCount = String(points.length);
          updateDatasetStatus({ fatigue: 'ready', fatigueDetail: '' });
        } else {
          fatigueCount = 'N/A';
          updateDatasetStatus({
            fatigue: 'pending',
            fatigueDetail:
              extractDatasetDetail(raw) || '0 fatigue records returned',
          });
        }
      } else if (fatRes.status === 'rejected') {
        fatigueCount = 'N/A';
        if (isDatasetNotProvisionedError(fatRes.reason)) {
          updateDatasetStatus({
            fatigue: 'pending',
            fatigueDetail: extractDatasetDetail(fatRes.reason),
          });
        }
      }

      const cachedExpG =
        lastReport?.active_investigation?.experiment_g_evidence ||
        lastInvestigation?.experiment_g_evidence ||
        lastReconstruction?.active_investigation?.experiment_g_evidence ||
        lastReconstruction?.experiment_g_evidence ||
        null;

      let expGCount = 'N/A';
      if (expGRes.status === 'fulfilled' && expGRes.value) {
        const val = expGRes.value;
        const stStr = String(val.status || '').toUpperCase();
        if (
          stStr === 'UNAVAILABLE' ||
          stStr.includes('NOT_PROVISIONED') ||
          stStr.includes('MISSING')
        ) {
          expGCount = 'N/A';
          updateDatasetStatus({
            experimentG: 'pending',
            experimentGDetail: extractDatasetDetail(val),
          });
        } else {
          const gRecs = Array.isArray(val.records)
            ? val.records.length
            : val.count !== undefined
              ? val.count
              : 'Available';
          expGCount = String(gRecs);
          updateDatasetStatus({ experimentG: 'ready', experimentGDetail: '' });
        }
      } else if (
        expGRes.status === 'rejected' &&
        isDatasetNotProvisionedError(expGRes.reason)
      ) {
        expGCount = 'N/A';
        updateDatasetStatus({
          experimentG: 'pending',
          experimentGDetail: extractDatasetDetail(expGRes.reason),
        });
      } else if (cachedExpG) {
        const isUnavail =
          String(cachedExpG.status || '').toUpperCase() === 'UNAVAILABLE';
        updateDatasetStatus({ experimentG: isUnavail ? 'pending' : 'ready' });
        expGCount = isUnavail ? 'N/A' : String(cachedExpG.status || 'Available');
      } else {
        updateDatasetStatus({ experimentG: 'pending' });
        expGCount = 'N/A';
      }

      if (!cancelled) {
        setCounts({
          loading: false,
          matCount,
          evdCount,
          mapCount,
          fatigueCount,
          expGCount,
        });
      }
    }

    void loadSummaryCounts();
    return () => {
      cancelled = true;
    };
  }, [
    healthOk,
    clientConfig,
    openapi.paths,
    setCacheSlice,
    updateDatasetStatus,
    lastInvestigation,
    lastReconstruction,
    lastReport,
  ]);

  const modelColumns = [
    { label: 'Model Name', key: 'name' as const, mono: true },
    {
      label: 'Availability',
      render: (r: RegisteredModelEntry) => <ModelStatusBadge status={r.status} />,
    },
    { label: 'Backend Status', key: 'status' as const, mono: true },
    {
      label: 'Error',
      render: (r: RegisteredModelEntry) => (
        <span className="mono">{r.error || 'N/A'}</span>
      ),
    },
  ];

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Engineering Workspace</h1>
          <div className="text-secondary">
            Materials characterization, property prediction, evidence management, and state reconstruction backed by live MAT-X services.
          </div>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate('materials')}
          >
            Browse Materials
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => onNavigate('predictions')}
          >
            Run Property Prediction
          </button>
        </div>
      </div>

      {!healthOk && health.error ? (
        <BackendUnavailablePanel
          err={health.error}
          contextLabel="System health check (/api/v1/health) failed."
          onRetry={() => void probeBackend()}
          onNavigate={onNavigate}
        />
      ) : (
        <div className="panel">
          <div className="panel-header">
            <h2 className="h3">Backend &amp; Model Registry Status</h2>
            <span className={`status-inline ${healthOk ? 'status-ok' : 'status-warn'}`}>
              {healthOk ? '● Connected' : '▲ Checking'}
            </span>
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">API Base URL</div>
              <div className="kv-val mono">{baseUrlLabel}</div>
            </div>
            <div className="kv-item">
              <div className="kv-key">Health Status</div>
              <div className="kv-val mono">{health.data?.status || 'N/A'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-key">OpenAPI Specification</div>
              <div className="kv-val mono">
                {openapi.loaded
                  ? `${Object.keys(openapi.paths || {}).length} endpoints discovered`
                  : 'Not loaded'}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">Registered Models</div>
              <div className="kv-val mono tabular">
                {models.loaded ? `${models.items.length} entries returned` : 'N/A'}
              </div>
            </div>
          </div>
        </div>
      )}

      {health.status === 'checking' || (healthOk && counts.loading) ? (
        <LoadingSkeleton lines={4} />
      ) : null}

      {healthOk && !counts.loading ? (
        <div className="panel">
          <div className="panel-header">
            <h2 className="h3">Accessible Repository Records</h2>
            <span className="text-caption">
              Counts reflect live responses from backend endpoints only; unprovisioned or missing datasets display N/A.
            </span>
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">Material Records (SteelBench)</div>
              <div className="kv-val mono tabular">{counts.matCount}</div>
            </div>
            <div className="kv-item">
              <div className="kv-key">Evidence Records (Append-Only)</div>
              <div className="kv-val mono tabular">{counts.evdCount}</div>
            </div>
            <div className="kv-item">
              <div className="kv-key">Microstructure Maps</div>
              <div className="kv-val mono tabular">
                {counts.mapCount}
                {datasetStatus.microstructure === 'pending' ? (
                  <span className="prov-tag prov-PENDING" style={{ marginLeft: '6px' }}>
                    Dataset pending
                  </span>
                ) : null}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">Fatigue Response Points</div>
              <div className="kv-val mono tabular">
                {counts.fatigueCount}
                {datasetStatus.fatigue === 'pending' ? (
                  <span className="prov-tag prov-PENDING" style={{ marginLeft: '6px' }}>
                    Dataset pending
                  </span>
                ) : null}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">Experiment G Evidence</div>
              <div className="kv-val mono tabular">
                {counts.expGCount}
                {datasetStatus.experimentG === 'pending' ? (
                  <span className="prov-tag prov-PENDING" style={{ marginLeft: '6px' }}>
                    Dataset pending
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {models.loaded ? (
        <div className="panel">
          <div className="panel-header">
            <h2 className="h3">Registered Models ({models.items.length})</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('predictions')}
            >
              Open Prediction Workspace
            </button>
          </div>
          <DataTable
            columns={modelColumns}
            rows={models.items}
            rowId={(r) => r.name}
            emptyTitle="No registered models"
            emptyText="GET /api/v1/models returned an empty registered_models object."
          />
        </div>
      ) : healthOk && models.error ? (
        <BackendUnavailablePanel
          err={models.error}
          contextLabel="Unable to retrieve model registry from GET /api/v1/models."
          onRetry={() => void probeBackend()}
          onNavigate={onNavigate}
        />
      ) : null}

      <div className="panel">
        <div className="panel-header">
          <h2 className="h3">Engineering Workflows</h2>
        </div>
        <div className="grid-2">
          <div className="stack-sm">
            <div className="h4">Characterization &amp; Discovery</div>
            <p className="text-secondary">
              Inspect SteelBench chemical compositions, mechanical provenance, EBSD maps, and heat-treatment histories.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('materials')}
              >
                Materials Workspace
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('microstructure')}
              >
                Microstructure
                {datasetStatus.microstructure === 'pending' ? (
                  <span className="prov-tag prov-PENDING" style={{ marginLeft: '4px' }}>
                    Dataset pending
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('process-history')}
              >
                Process History
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('fatigue-damage')}
              >
                Fatigue and Damage
                {datasetStatus.fatigue === 'pending' ? (
                  <span className="prov-tag prov-PENDING" style={{ marginLeft: '4px' }}>
                    Dataset pending
                  </span>
                ) : null}
              </button>
            </div>
          </div>
          <div className="stack-sm">
            <div className="h4">Analysis, Evidence &amp; Reporting</div>
            <p className="text-secondary">
              Execute tensile/yield/inclusion models, reconstruct material state, log immutable evidence, and export reports.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('material-state')}
              >
                State Reconstruction
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('investigations')}
              >
                Investigations
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('evidence')}
              >
                Evidence Registry
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('reports')}
              >
                Engineering Reports
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
