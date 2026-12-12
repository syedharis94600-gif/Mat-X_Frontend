import { useCallback, useEffect, useState } from 'react';
import {
  extractCollection,
  fetchMapFeatures,
  fetchMapUnified,
  fetchMicrostructureMaps,
  fetchMicrostructureProvenance,
  resolveParameterizedPath,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  BarChartSvg,
  DataTable,
  DatasetNotProvisionedPanel,
  EmptyState,
  FormattedValue,
  LoadingSkeleton,
  ProvenanceTag,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  MicrostructureFeatureRow,
  MicrostructureMap,
  MicrostructureMapFeaturesResponse,
  MicrostructureProvenance,
  MicrostructureUnifiedSummary,
} from '@/src/types';
import { extractDatasetDetail, isDatasetNotProvisionedError } from '@/src/utils/validation';

export interface MicrostructurePageProps {
  onNavigate: (route: AppRouteKey) => void;
}

export function MicrostructurePage({ onNavigate }: MicrostructurePageProps) {
  const {
    clientConfig,
    openapi,
    cache,
    setCacheSlice,
    updateDatasetStatus,
  } = useAppState();

  const [loading, setLoading] = useState(true);
  const [pendingDetail, setPendingDetail] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<ApiError | null>(null);
  const [detailRetryTick, setDetailRetryTick] = useState(0);
  const [featuresData, setFeaturesData] = useState<MicrostructureMapFeaturesResponse | null>(null);
  const [unifiedData, setUnifiedData] = useState<MicrostructureUnifiedSummary | null>(null);

  const mapsPath = resolvePath(
    openapi.paths,
    '/api/v1/microstructure/maps',
    ['/api/v1/microstructure/maps/', '/api/v1/microstructure'],
    'GET'
  );

  const loadMaps = useCallback(async () => {
    setLoading(true);
    setPendingDetail(null);
    setLoadError(null);
    try {
      const [mapsRes, provRes] = await Promise.all([
        fetchMicrostructureMaps(clientConfig),
        fetchMicrostructureProvenance(clientConfig).catch(() => null),
      ]);

      const { raw, maps } = mapsRes;
      const rawMapCount =
        raw.map_count !== undefined ? Number(raw.map_count) : maps.length;
      setCacheSlice('maps', maps);
      setCacheSlice('provenance', provRes as MicrostructureProvenance | null);

      if (
        maps.length === 0 ||
        rawMapCount === 0 ||
        String(raw.status || '').toUpperCase() === 'UNAVAILABLE'
      ) {
        const detailParts = [
          extractDatasetDetail(raw),
          extractDatasetDetail(provRes),
        ].filter(Boolean);
        const detailText = detailParts.length
          ? detailParts.join('\n')
          : 'maps: [], map_count: 0';
        updateDatasetStatus({
          microstructure: 'pending',
          microstructureDetail: detailText,
        });
        setPendingDetail(detailText);
        setSelectedMapId(null);
        return;
      }

      updateDatasetStatus({
        microstructure: 'ready',
        microstructureDetail: '',
      });
      setSelectedMapId((prev) => {
        if (prev && maps.some((m) => (m.map_id || m.id) === prev)) return prev;
        return maps[0]?.map_id || maps[0]?.id || null;
      });
    } catch (err) {
      const apiErr = err as ApiError;
      if (isDatasetNotProvisionedError(apiErr)) {
        const detailText = extractDatasetDetail(apiErr) || apiErr.message;
        updateDatasetStatus({
          microstructure: 'pending',
          microstructureDetail: detailText,
        });
        setPendingDetail(detailText);
      } else {
        setLoadError(apiErr);
      }
    } finally {
      setLoading(false);
    }
  }, [clientConfig, setCacheSlice, updateDatasetStatus]);

  useEffect(() => {
    void loadMaps();
  }, [loadMaps]);

  useEffect(() => {
    if (!selectedMapId || pendingDetail || loadError) {
      setFeaturesData(null);
      setUnifiedData(null);
      setDetailError(null);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);

    async function loadMapDetails(mapId: string) {
      const [fRes, uRes] = await Promise.allSettled([
        fetchMapFeatures(clientConfig, mapId),
        fetchMapUnified(clientConfig, mapId),
      ]);
      if (cancelled) return;
      if (fRes.status === 'fulfilled') {
        setFeaturesData(fRes.value);
      } else {
        setFeaturesData(null);
        setDetailError(fRes.reason as ApiError);
      }
      if (uRes.status === 'fulfilled') {
        setUnifiedData(uRes.value);
      } else {
        setUnifiedData(null);
      }
      setDetailLoading(false);
    }

    void loadMapDetails(selectedMapId);
    return () => {
      cancelled = true;
    };
  }, [selectedMapId, pendingDetail, loadError, clientConfig, detailRetryTick]);

  const maps = cache.maps || [];
  const prov = cache.provenance;

  const featPath = selectedMapId
    ? resolveParameterizedPath(
        openapi.paths,
        '/api/v1/microstructure/maps/{map_id}/features',
        { map_id: selectedMapId },
        ['/api/v1/microstructure/{map_id}/features'],
        'GET'
      )
    : '/api/v1/microstructure/maps/{map_id}/features';

  const featRows = featuresData
    ? extractCollection<MicrostructureFeatureRow>(
        featuresData,
        openapi.spec,
        'GET',
        featPath,
        ['features', 'items', 'records', 'data']
      )
    : [];
  const bins = Array.isArray(featuresData?.grain_size_bins_um)
    ? featuresData.grain_size_bins_um
    : [];

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Microstructure &amp; EBSD Characterization</h1>
          <div className="text-secondary">
            Inspect microstructure maps, EBSD-derived features, unified characterization summaries, and measurement provenance.
          </div>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadMaps()}
            disabled={loading}
          >
            Refresh Maps
          </button>
        </div>
      </div>

      <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
        <strong>Statistical Scope:</strong> Map-level EBSD measurements characterize a localized field of view and must not be treated as independent specimen-level observations.
      </div>

      {loading ? (
        <LoadingSkeleton lines={5} />
      ) : pendingDetail !== null ? (
        <DatasetNotProvisionedPanel
          sectionLabel="Microstructure & EBSD Maps"
          endpoint={`GET ${mapsPath}`}
          detailText={pendingDetail}
          willShowText="Once EBSD/microstructure map files are added to the backend, this section will display available map records, grain-size distributions, EBSD-derived features, unified characterization summaries, and measurement provenance."
          onRetry={() => void loadMaps()}
        />
      ) : loadError ? (
        <BackendUnavailablePanel
          err={loadError}
          contextLabel={`Unable to load microstructure maps from GET ${mapsPath}.`}
          onRetry={() => void loadMaps()}
          onNavigate={onNavigate}
        />
      ) : (
        <div className="grid-split">
          <div className="stack-md">
            <div className="panel stack-sm">
              <div className="panel-header">
                <h2 className="h4">Available Maps</h2>
              </div>
              <DataTable<MicrostructureMap>
                columns={[
                  { label: 'Map ID', key: 'map_id', mono: true },
                  { label: 'Material', key: 'material_id', mono: true },
                  { label: 'Technique', key: 'technique', mono: true },
                  {
                    label: 'Grains',
                    render: (r) => <FormattedValue val={r.grain_count} precision={0} />,
                  },
                  {
                    label: 'Mean ECD',
                    render: (r) => (
                      <FormattedValue val={r.mean_grain_size_um} unit="µm" precision={1} />
                    ),
                  },
                  {
                    label: 'Indexing',
                    render: (r) => (
                      <FormattedValue val={r.indexing_rate_pct} unit="%" precision={1} />
                    ),
                  },
                ]}
                rows={maps}
                rowId={(r, i) => r.map_id || r.id || i}
                selectedId={selectedMapId}
                onRowClick={(r) => setSelectedMapId(r.map_id || r.id || null)}
                emptyTitle="No microstructure maps available"
                emptyText="The backend returned no EBSD or microstructure maps."
              />
            </div>

            {prov ? (
              <div className="panel stack-sm">
                <div className="panel-header">
                  <h2 className="h4">Microstructure Provenance</h2>
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">Pipeline</div>
                    <div className="kv-val mono">{prov.pipeline || 'N/A'}</div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Standards</div>
                    <div className="kv-val mono">
                      {Array.isArray(prov.standards_referenced)
                        ? prov.standards_referenced.join(', ')
                        : 'N/A'}
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Boundary Threshold</div>
                    <div className="kv-val">
                      <FormattedValue
                        val={prov.grain_boundary_threshold_deg}
                        unit="°"
                        precision={1}
                      />
                    </div>
                  </div>
                </div>
                {prov.caveat ? <div className="text-caption">{prov.caveat}</div> : null}
              </div>
            ) : null}
          </div>

          <div>
            {detailLoading ? (
              <LoadingSkeleton lines={4} />
            ) : detailError ? (
              <BackendUnavailablePanel
                err={detailError}
                contextLabel={`Unable to load map features for ${selectedMapId || ''}`}
                onRetry={() => setDetailRetryTick((t) => t + 1)}
                onNavigate={onNavigate}
              />
            ) : selectedMapId && (featuresData || unifiedData) ? (
              <div className="panel stack-md">
                <div className="panel-header">
                  <div>
                    <div className="mono text-caption">{selectedMapId}</div>
                    <h2 className="h3">Map Features &amp; Unified Summary</h2>
                  </div>
                  <ProvenanceTag value="DERIVED_VALUE" />
                </div>
                {unifiedData ? (
                  <div className="panel-recessed stack-sm" style={{ fontSize: '13px' }}>
                    <div>
                      <strong>Summary:</strong> {unifiedData.summary || 'N/A'}
                    </div>
                    <div>
                      <strong>Data Quality:</strong> {unifiedData.data_quality || 'N/A'}
                    </div>
                    <div>
                      <strong>Limitations:</strong> {unifiedData.limitations || 'N/A'}
                    </div>
                  </div>
                ) : null}
                {bins.length > 0 ? (
                  <div className="chart-frame">
                    <div className="text-label" style={{ marginBottom: '8px' }}>
                      Grain Size Distribution (from returned map bins)
                    </div>
                    <BarChartSvg
                      bins={bins.map((b) => ({ label: b.range, value: b.count }))}
                      title="Grain Size Distribution"
                      xLabel="Equivalent Circle Diameter Range"
                      yLabel="Grain Count"
                      yUnit="grains"
                    />
                  </div>
                ) : null}
                <DataTable<MicrostructureFeatureRow>
                  columns={[
                    { label: 'Feature ID', key: 'feature_id', mono: true },
                    { label: 'Measured Metric', key: 'metric' },
                    {
                      label: 'Value',
                      render: (r) => <FormattedValue val={r.value} unit={r.unit} />,
                    },
                    {
                      label: 'Provenance',
                      render: (r) => <ProvenanceTag value={r.provenance_classification} />,
                    },
                  ]}
                  rows={featRows}
                  rowId={(r, i) => r.feature_id || i}
                  emptyTitle="No feature metrics"
                  emptyText="No quantitative features returned for this map."
                />
              </div>
            ) : (
              <div className="panel">
                <EmptyState
                  title="Select a map"
                  description="Choose a microstructure map row to inspect its features and unified summary."
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
