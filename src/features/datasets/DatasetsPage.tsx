import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  extractCollection,
  fetchLocalDatasetCatalog,
  queryDatasetSource,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  EmptyState,
  FormattedValue,
  LimitationsBox,
  LoadingSkeleton,
  MonoValue,
  RawResponseDetails,
} from '@/src/components';
import type { DataTableColumn } from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  DatasetQueryResponse,
  DatasetSourceKey,
  LocalDatasetFile,
} from '@/src/types';
import {
  formatChipScalar,
  parseElementsList,
  safeDisplayValue,
  tryParseObjectValue,
} from '@/src/utils/formatters';

export interface DatasetsPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

interface DatasetFilterDef {
  name: string;
  label: string;
  placeholder: string;
  required?: boolean;
}

interface DatasetSourceConfig {
  key: DatasetSourceKey;
  label: string;
  endpoint: string;
  recordsEndpoint?: string;
  description: string;
  filters: DatasetFilterDef[];
  isExternal?: boolean;
  autoLoad: boolean;
}

const DATASET_SOURCES: DatasetSourceConfig[] = [
  {
    key: 'steelbench',
    label: 'SteelBench',
    endpoint: '/api/v1/datasets/steelbench/records',
    description:
      'Query SteelBench records with composition, heat-treatment, source, and data-tier filters.',
    filters: [
      { name: 'heat_id', label: 'heat_id', placeholder: 'e.g. HT-2026-014' },
      { name: 'grade_id', label: 'grade_id', placeholder: 'e.g. EMK0007' },
      {
        name: 'steel_family',
        label: 'steel_family',
        placeholder: 'e.g. carbon_medium',
      },
      { name: 'source', label: 'source', placeholder: 'e.g. EMK_spec' },
      {
        name: 'data_tier',
        label: 'data_tier',
        placeholder: 'e.g. TIER_1_EXPERIMENTAL',
      },
      { name: 'query', label: 'query', placeholder: 'Free-text query' },
    ],
    autoLoad: true,
  },
  {
    key: 'local',
    label: 'Local Datasets',
    endpoint: '/api/v1/datasets/local',
    recordsEndpoint: '/api/v1/datasets/local/records',
    description:
      'List local dataset files via GET /api/v1/datasets/local, then inspect records via GET /api/v1/datasets/local/records?filename=.',
    filters: [
      {
        name: 'filename',
        label: 'filename *',
        placeholder: 'Select or enter filename',
        required: true,
      },
    ],
    autoLoad: true,
  },
  {
    key: 'jarvis',
    label: 'JARVIS',
    endpoint: '/api/v1/datasets/jarvis/structures',
    description:
      'Search JARVIS DFT crystal structures (elements parameter required).',
    filters: [
      {
        name: 'elements',
        label: 'elements *',
        placeholder: 'e.g. Fe,C',
        required: true,
      },
    ],
    isExternal: true,
    autoLoad: false,
  },
  {
    key: 'aflow',
    label: 'AFLOW',
    endpoint: '/api/v1/datasets/aflow/search',
    description:
      'Search AFLOW alloy prototypes and formation enthalpies (elements parameter required).',
    filters: [
      {
        name: 'elements',
        label: 'elements *',
        placeholder: 'e.g. Fe,Cr',
        required: true,
      },
    ],
    isExternal: true,
    autoLoad: false,
  },
  {
    key: 'zenodo',
    label: 'Zenodo',
    endpoint: '/api/v1/datasets/zenodo/search',
    description:
      'Search Zenodo open-access EBSD and metallurgy archives (query parameter required).',
    filters: [
      {
        name: 'query',
        label: 'query *',
        placeholder: 'e.g. EBSD steel',
        required: true,
      },
    ],
    isExternal: true,
    autoLoad: false,
  },
];

interface DatasetTabState {
  filters: Record<string, string>;
  limit: number;
  offset: number;
  localFiles: LocalDatasetFile[];
  localListResponse: DatasetQueryResponse | null;
  localListError: ApiError | null;
  lastUrl: string | null;
  data: DatasetQueryResponse | null;
  error: ApiError | null;
  validationError: string | null;
  loading: boolean;
}

function createInitialTabStates(): Record<DatasetSourceKey, DatasetTabState> {
  const init = {} as Record<DatasetSourceKey, DatasetTabState>;
  DATASET_SOURCES.forEach((s) => {
    init[s.key] = {
      filters: {},
      limit: 25,
      offset: 0,
      localFiles: [],
      localListResponse: null,
      localListError: null,
      lastUrl: null,
      data: null,
      error: null,
      validationError: null,
      loading: false,
    };
  });
  return init;
}

const COMPACT_KV_COLUMNS = new Set([
  'composition_wt_pct',
  'process_history',
  'mechanical_properties',
  'source_provenance',
]);

function CompactKeyValueChips({
  obj,
  colKey,
}: {
  obj: Record<string, unknown>;
  colKey?: string;
}) {
  const entries = Object.entries(obj).filter(
    ([, val]) => val !== null && val !== undefined && val !== ''
  );
  if (!entries.length) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        —
      </span>
    );
  }
  const isComp = colKey === 'composition_wt_pct';
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '380px' }}>
      {entries.map(([subK, subV]) => {
        let valText = formatChipScalar(subV);
        if (isComp) {
          const num = typeof subV === 'number' ? subV : Number(subV);
          valText = `${Number.isFinite(num) ? num.toFixed(4) : String(subV)} wt.%`;
        }
        return (
          <span
            key={subK}
            className="prov-tag"
            style={{ fontSize: '11px', padding: '1px 6px' }}
          >
            <span style={{ color: 'var(--ink-muted)' }}>{subK}:</span> {valText}
          </span>
        );
      })}
    </div>
  );
}

function buildDynamicColumns(
  rows: Record<string, unknown>[]
): DataTableColumn<Record<string, unknown>>[] {
  const colKeySet = new Set<string>();
  rows.slice(0, 50).forEach((r) => {
    Object.keys(r).forEach((k) => colKeySet.add(k));
  });
  return Array.from(colKeySet).map((k) => ({
    label: k,
    mono: true,
    render: (r) => {
      const v = r[k];
      if (v === null || v === undefined) {
        return (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            N/A
          </span>
        );
      }
      if (COMPACT_KV_COLUMNS.has(k)) {
        const objVal = tryParseObjectValue(v);
        if (objVal) return <CompactKeyValueChips obj={objVal} colKey={k} />;
      }
      if (typeof v === 'number') return <FormattedValue val={v} precision={4} />;
      if (typeof v === 'boolean') {
        return <span className="mono">{v ? 'true' : 'false'}</span>;
      }
      if (Array.isArray(v)) {
        return v.length ? (
          <span className="mono">
            {v.map((x) => safeDisplayValue(x)).join(', ')}
          </span>
        ) : (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            None
          </span>
        );
      }
      if (typeof v === 'object') {
        return <CompactKeyValueChips obj={v as Record<string, unknown>} />;
      }
      if (v === '') {
        return (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            —
          </span>
        );
      }
      return <>{String(v)}</>;
    },
  }));
}

export function DatasetsPage({ onNavigate }: DatasetsPageProps) {
  const { clientConfig, health, openapi } = useAppState();

  const [activeSource, setActiveSource] = useState<DatasetSourceKey>('steelbench');
  const [tabs, setTabs] = useState<Record<DatasetSourceKey, DatasetTabState>>(
    createInitialTabStates
  );
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  const patchTab = useCallback(
    (key: DatasetSourceKey, updater: (prev: DatasetTabState) => DatasetTabState) => {
      setTabs((prev) => {
        const next = { ...prev, [key]: updater(prev[key]) };
        tabsRef.current = next;
        return next;
      });
    },
    []
  );

  const runSourceQuery = useCallback(
    async (
      sourceKey: DatasetSourceKey,
      opts?: {
        skipFileList?: boolean;
        filtersOverride?: Record<string, string>;
        limitOverride?: number;
        offsetOverride?: number;
      }
    ) => {
      const cfg = DATASET_SOURCES.find((s) => s.key === sourceKey);
      const cur = tabsRef.current[sourceKey];
      if (!cfg || !cur) return;

      const activeFilters = opts?.filtersOverride ?? cur.filters;
      const activeLimit = opts?.limitOverride ?? cur.limit;
      const activeOffset = opts?.offsetOverride ?? cur.offset;

      patchTab(sourceKey, (s) => ({
        ...s,
        filters: activeFilters,
        limit: activeLimit,
        offset: activeOffset,
        validationError: null,
        error: null,
      }));

      let resolvedFilename = activeFilters.filename || '';

      if (sourceKey === 'local' && !opts?.skipFileList) {
        patchTab('local', (s) => ({ ...s, loading: true, localListError: null }));
        try {
          const res = await fetchLocalDatasetCatalog(clientConfig);
          let filesRaw: unknown[] = [];
          if (Array.isArray(res)) {
            filesRaw = res;
          } else if (res && typeof res === 'object') {
            filesRaw = Array.isArray(res.files)
              ? res.files
              : Array.isArray(res.datasets)
                ? res.datasets
                : Array.isArray(res.records)
                  ? res.records
                  : Array.isArray(res.items)
                    ? res.items
                    : [];
          }
          const parsedFiles: LocalDatasetFile[] = filesRaw
            .map((f): LocalDatasetFile => {
              if (typeof f === 'string') return { filename: f };
              if (f && typeof f === 'object') {
                const rec = f as Record<string, unknown>;
                return {
                  ...rec,
                  filename: String(
                    rec.filename || rec.name || rec.file || rec.path || ''
                  ),
                };
              }
              return { filename: String(f) };
            })
            .filter((f) => Boolean(f.filename));

          if (!resolvedFilename && parsedFiles.length) {
            resolvedFilename = parsedFiles[0].filename;
          }

          patchTab('local', (s) => ({
            ...s,
            localListResponse: res,
            localFiles: parsedFiles,
            localListError: null,
            filters: resolvedFilename
              ? { ...activeFilters, filename: resolvedFilename }
              : activeFilters,
          }));
        } catch (err) {
          patchTab('local', (s) => ({
            ...s,
            localListError: err as ApiError,
            localFiles: [],
          }));
        }

        if (!resolvedFilename) {
          patchTab('local', (s) => ({ ...s, loading: false }));
          return;
        }
      }

      const effectiveFilters =
        sourceKey === 'local' && resolvedFilename
          ? { ...activeFilters, filename: resolvedFilename }
          : activeFilters;

      const missingReq = cfg.filters.filter((f) => {
        if (!f.required) return false;
        if (f.name === 'elements') {
          return !parseElementsList(effectiveFilters[f.name]).length;
        }
        return !effectiveFilters[f.name] || !String(effectiveFilters[f.name]).trim();
      });

      if (missingReq.length) {
        patchTab(sourceKey, (s) => ({
          ...s,
          loading: false,
          validationError: missingReq.map((f) => `${f.name} is required`).join(', '),
        }));
        return;
      }

      patchTab(sourceKey, (s) => ({ ...s, loading: true }));
      try {
        const result = await queryDatasetSource(clientConfig, {
          source: sourceKey,
          filters: effectiveFilters,
          limit: activeLimit,
          offset: activeOffset,
        });
        patchTab(sourceKey, (s) => ({
          ...s,
          lastUrl: result.endpointUrl,
          data: result.response,
          error: null,
          loading: false,
        }));
      } catch (err) {
        const apiErr = err as ApiError;
        patchTab(sourceKey, (s) => ({
          ...s,
          lastUrl: apiErr.url ? apiErr.url.replace(/^https?:\/\/[^/]+/, '') : s.lastUrl,
          error: apiErr,
          data: null,
          loading: false,
        }));
      }
    },
    [clientConfig, patchTab]
  );

  useEffect(() => {
    void runSourceQuery('steelbench');
  }, [runSourceQuery]);

  const handleTabClick = (key: DatasetSourceKey) => {
    setActiveSource(key);
    const cfg = DATASET_SOURCES.find((s) => s.key === key);
    const st = tabsRef.current[key];
    if (cfg && cfg.autoLoad && !st.data && !st.error && !st.loading) {
      void runSourceQuery(key);
    }
  };

  const cfg = DATASET_SOURCES.find((s) => s.key === activeSource)!;
  const st = tabs[activeSource];
  const endpointLabel =
    activeSource === 'local'
      ? '/api/v1/datasets/local → /api/v1/datasets/local/records'
      : cfg.endpoint;

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (st.loading) return;
    void runSourceQuery(activeSource, { skipFileList: true });
  };

  // Extract rows and metadata from st.data
  const parsedResult = (() => {
    if (!st.data) return null;
    const res = st.data;
    const endpoint = st.lastUrl || cfg.endpoint;
    let rows: Record<string, unknown>[] = [];
    const scalarMeta: Array<[string, unknown]> = [];
    let limitations: string[] = [];
    let scientificNotice: string | Record<string, unknown> | null = null;

    if (Array.isArray(res)) {
      rows = res as Record<string, unknown>[];
    } else if (res && typeof res === 'object') {
      if (
        res.scientific_notice !== null &&
        res.scientific_notice !== undefined &&
        res.scientific_notice !== ''
      ) {
        scientificNotice = res.scientific_notice;
      }
      if (Array.isArray(res.limitations)) {
        limitations = res.limitations;
      } else if (res.limitations) {
        limitations = [String(res.limitations)];
      }

      const resolvedEndpoint = resolvePath(
        openapi.paths,
        endpoint.split('?')[0],
        [],
        'GET'
      );
      const extracted = extractCollection<Record<string, unknown>>(
        res,
        openapi.spec,
        'GET',
        resolvedEndpoint,
        [
          'records',
          'structures',
          'results',
          'entries',
          'items',
          'datasets',
          'files',
          'data',
        ]
      );
      if (Array.isArray(extracted) && extracted.length) {
        rows = extracted;
      } else {
        const firstArrKey = Object.keys(res).find(
          (k) => Array.isArray((res as Record<string, unknown>)[k]) && k !== 'limitations'
        );
        if (firstArrKey) {
          rows = (res as Record<string, unknown>)[firstArrKey] as Record<
            string,
            unknown
          >[];
        }
      }

      const skipKeys = new Set([
        'records',
        'structures',
        'results',
        'entries',
        'items',
        'datasets',
        'files',
        'data',
        'limitations',
        'scientific_notice',
      ]);
      Object.entries(res).forEach(([k, v]) => {
        if (skipKeys.has(k) || Array.isArray(v)) return;
        scalarMeta.push([k, v]);
      });
    }

    const normalizedRows = rows.map((item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? item
        : { value: item }
    );
    return {
      rows: normalizedRows,
      scalarMeta,
      limitations,
      scientificNotice,
    };
  })();

  const resultCols = parsedResult ? buildDynamicColumns(parsedResult.rows) : [];
  const totalNum = (() => {
    if (!st.data || !parsedResult) return null;
    if (st.data.total !== undefined) return Number(st.data.total);
    if (st.data.total_count !== undefined) return Number(st.data.total_count);
    if (
      st.data.record_count !== undefined &&
      Number(st.data.record_count) > parsedResult.rows.length
    ) {
      return Number(st.data.record_count);
    }
    return null;
  })();
  const hasMore = parsedResult
    ? totalNum !== null && Number.isFinite(totalNum)
      ? st.offset + parsedResult.rows.length < totalNum
      : parsedResult.rows.length >= st.limit
    : false;

  const localCols = st.localFiles.length
    ? buildDynamicColumns(st.localFiles as Record<string, unknown>[])
    : [];

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Datasets Explorer</h1>
          <div className="text-secondary">
            Query SteelBench, Local files, JARVIS, AFLOW, and Zenodo dataset endpoints with filter validation and limit/offset pagination.
          </div>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={st.loading}
            onClick={() => void runSourceQuery(activeSource)}
          >
            Refresh Active Tab
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {DATASET_SOURCES.map((s) => (
          <button
            key={s.key}
            type="button"
            className="tab-btn"
            role="tab"
            aria-selected={s.key === activeSource}
            onClick={() => handleTabClick(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="stack-md">
        <form className="panel stack-md" onSubmit={handleFormSubmit} noValidate>
          <div className="panel-header">
            <div>
              <h2 className="h3">{cfg.label}</h2>
              <div className="text-caption mono">{endpointLabel}</div>
            </div>
          </div>
          <div className="text-secondary" style={{ fontSize: '12px' }}>
            {cfg.description}
          </div>
          <div
            className="dataset-filter-row"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              alignItems: 'flex-end',
            }}
          >
            {cfg.filters.map((f) => {
              const val = st.filters[f.name] || '';
              const isInvalid = Boolean(
                st.validationError && f.required && !String(val).trim()
              );
              if (
                activeSource === 'local' &&
                f.name === 'filename' &&
                st.localFiles.length > 0
              ) {
                const inList = st.localFiles.some((lf) => lf.filename === val);
                return (
                  <div
                    key={f.name}
                    className="field"
                    style={{ minWidth: '240px', flex: 1 }}
                  >
                    <label className="field-label" htmlFor="dsf-filename">
                      {f.label}
                    </label>
                    <select
                      id="dsf-filename"
                      className={`select input-mono${isInvalid ? ' is-invalid' : ''}`}
                      value={val}
                      onChange={(e) => {
                        const nextName = e.target.value.trim();
                        const nextFilters = { ...st.filters, filename: nextName };
                        patchTab('local', (s) => ({
                          ...s,
                          filters: nextFilters,
                          offset: 0,
                        }));
                        if (nextName) {
                          void runSourceQuery('local', {
                            skipFileList: true,
                            filtersOverride: nextFilters,
                            offsetOverride: 0,
                          });
                        }
                      }}
                    >
                      <option value="">-- Select local file --</option>
                      {st.localFiles.map((lf) => (
                        <option key={lf.filename} value={lf.filename}>
                          {lf.filename}
                        </option>
                      ))}
                      {!inList && val ? (
                        <option value={val}>{val}</option>
                      ) : null}
                    </select>
                  </div>
                );
              }
              return (
                <div
                  key={f.name}
                  className="field"
                  style={{ minWidth: '170px', flex: 1 }}
                >
                  <label className="field-label" htmlFor={`dsf-${f.name}`}>
                    {f.label}
                  </label>
                  <input
                    id={`dsf-${f.name}`}
                    className={`input input-mono${isInvalid ? ' is-invalid' : ''}`}
                    type="text"
                    value={val}
                    placeholder={f.placeholder}
                    required={f.required}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      patchTab(activeSource, (s) => ({
                        ...s,
                        offset: 0,
                        filters: { ...s.filters, [f.name]: nextVal },
                      }));
                    }}
                  />
                </div>
              );
            })}

            <div className="field" style={{ width: '110px' }}>
              <label className="field-label" htmlFor="ds-limit">
                limit
              </label>
              <input
                id="ds-limit"
                className="input input-mono"
                type="number"
                min={1}
                max={500}
                value={st.limit}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  patchTab(activeSource, (s) => ({
                    ...s,
                    limit: Number.isFinite(n) && n > 0 ? Math.trunc(n) : 25,
                  }));
                }}
              />
            </div>

            <div className="field" style={{ width: '110px' }}>
              <label className="field-label" htmlFor="ds-offset">
                offset
              </label>
              <input
                id="ds-offset"
                className="input input-mono"
                type="number"
                min={0}
                value={st.offset}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  patchTab(activeSource, (s) => ({
                    ...s,
                    offset: Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0,
                  }));
                }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-accent"
              disabled={st.loading}
            >
              Query Dataset
            </button>
          </div>
        </form>

        {activeSource === 'local' ? (
          <div className="panel stack-sm">
            <div className="panel-header">
              <div>
                <h3 className="h4">
                  Available Local Dataset Files (GET /api/v1/datasets/local)
                </h3>
                <div className="text-caption mono">
                  {st.localFiles.length} file(s) discovered
                </div>
              </div>
            </div>
            {st.localListResponse?.scientific_notice ? (
              <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
                <strong>Scientific Notice:</strong>{' '}
                {typeof st.localListResponse.scientific_notice === 'object'
                  ? JSON.stringify(st.localListResponse.scientific_notice)
                  : String(st.localListResponse.scientific_notice)}
              </div>
            ) : null}
            {st.loading && !st.localFiles.length && !st.localListError ? (
              <LoadingSkeleton lines={3} />
            ) : st.localListError ? (
              <BackendUnavailablePanel
                err={st.localListError}
                contextLabel="Unable to list local datasets from GET /api/v1/datasets/local."
                onRetry={() => void runSourceQuery('local')}
                onNavigate={onNavigate}
              />
            ) : st.localFiles.length ? (
              <DataTable<Record<string, unknown>>
                columns={localCols}
                rows={st.localFiles as Record<string, unknown>[]}
                rowId={(r) => String(r.filename || '')}
                selectedId={st.filters.filename || null}
                onRowClick={(r) => {
                  const fn = String(r.filename || '');
                  if (!fn) return;
                  const nextFilters = { ...st.filters, filename: fn };
                  void runSourceQuery('local', {
                    skipFileList: true,
                    filtersOverride: nextFilters,
                    offsetOverride: 0,
                  });
                }}
              />
            ) : (
              <EmptyState
                title="No local dataset files listed"
                description="Backend returned zero files from GET /api/v1/datasets/local."
              />
            )}
          </div>
        ) : null}

        {st.loading ? (
          cfg.isExternal ? (
            <div className="dataset-pending-panel" role="status" aria-busy="true">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="spinner" aria-hidden="true" />
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: 'var(--ink-primary)',
                  }}
                >
                  Querying external provider, this can take up to 60 seconds...
                </div>
              </div>
              <div className="text-caption mono">
                GET {st.lastUrl || endpointLabel}
              </div>
            </div>
          ) : (
            <LoadingSkeleton lines={4} />
          )
        ) : st.validationError ? (
          <div className="unavailable-panel" role="alert">
            <div className="status-inline status-err" style={{ fontSize: '14px' }}>
              ✖ Required Query Parameter Missing
            </div>
            <div className="text-secondary" style={{ fontSize: '12px' }}>
              {st.validationError}
            </div>
          </div>
        ) : st.error ? (
          cfg.isExternal &&
          st.error.kind === 'timeout' &&
          health.status === 'connected' ? (
            <div className="dataset-pending-panel" role="status">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <div>
                  <div
                    className="status-inline"
                    style={{ fontSize: '14px', color: 'var(--ink-primary)' }}
                  >
                    ○ External Provider Timeout ({cfg.label})
                  </div>
                  <div className="text-secondary" style={{ marginTop: '4px' }}>
                    {`The external ${cfg.label} service did not respond in time. The MAT-X backend is reachable. Try again or use a smaller query.`}
                  </div>
                  <div
                    className="text-caption mono"
                    style={{ marginTop: '6px' }}
                  >
                    GET {st.lastUrl || endpointLabel}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    void runSourceQuery(activeSource, { skipFileList: true })
                  }
                >
                  Retry
                </button>
              </div>
            </div>
          ) : (
            <BackendUnavailablePanel
              err={st.error}
              contextLabel={`Dataset request GET ${st.lastUrl || endpointLabel} failed.`}
              onRetry={() =>
                void runSourceQuery(activeSource, { skipFileList: true })
              }
              onNavigate={onNavigate}
            />
          )
        ) : !st.data || !parsedResult ? (
          <div className="panel">
            <EmptyState
              title={`Enter query parameters to inspect ${cfg.label}`}
              description={
                cfg.filters.some((f) => f.required)
                  ? `Specify required parameter (${cfg.filters
                      .filter((f) => f.required)
                      .map((f) => f.name)
                      .join(', ')}) and click Query Dataset.`
                  : 'Click Query Dataset to fetch records.'
              }
            />
          </div>
        ) : (
          <div className="panel stack-md">
            <div className="panel-header">
              <div>
                <h3 className="h4">
                  Query Results ({parsedResult.rows.length} rows on page)
                </h3>
                <div className="text-caption mono">
                  GET {st.lastUrl || endpointLabel}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={st.offset <= 0}
                  onClick={() => {
                    const nextOff = Math.max(0, st.offset - st.limit);
                    void runSourceQuery(activeSource, {
                      skipFileList: true,
                      offsetOverride: nextOff,
                    });
                  }}
                >
                  ← Prev
                </button>
                <span className="mono text-caption">
                  {`offset ${st.offset} · limit ${st.limit}${
                    totalNum !== null && Number.isFinite(totalNum)
                      ? ` · total ${totalNum}`
                      : ''
                  }`}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!hasMore}
                  onClick={() => {
                    const nextOff = st.offset + st.limit;
                    void runSourceQuery(activeSource, {
                      skipFileList: true,
                      offsetOverride: nextOff,
                    });
                  }}
                >
                  Next →
                </button>
              </div>
            </div>

            {parsedResult.scientificNotice ? (
              <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
                <strong>Scientific Notice:</strong>{' '}
                {typeof parsedResult.scientificNotice === 'object'
                  ? JSON.stringify(parsedResult.scientificNotice)
                  : String(parsedResult.scientificNotice)}
              </div>
            ) : null}

            {parsedResult.scalarMeta.length ? (
              <div className="kv-grid">
                {parsedResult.scalarMeta.map(([k, v]) => (
                  <div key={k} className="kv-item">
                    <div className="kv-key">{k}</div>
                    <div className="kv-val">
                      <MonoValue val={v} />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {resultCols.length ? (
              <DataTable<Record<string, unknown>>
                columns={resultCols}
                rows={parsedResult.rows}
                emptyTitle="No matching records"
                emptyText="Backend returned 0 records for this query."
              />
            ) : (
              <EmptyState
                title="No tabular records returned"
                description="This dataset endpoint returned 0 rows."
              />
            )}

            {parsedResult.limitations.length ? (
              <LimitationsBox val={parsedResult.limitations} />
            ) : null}

            <RawResponseDetails data={st.data} />
          </div>
        )}
      </div>
    </div>
  );
}
