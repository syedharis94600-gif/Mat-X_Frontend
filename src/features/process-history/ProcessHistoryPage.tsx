import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  fetchProcessHistoryAll,
  fetchProcessHistoryAnalysis,
  fetchProcessHistoryByGrade,
  fetchProcessHistoryByHeat,
  getResponseSchema,
  normalizeProcessRecords,
  resolveParameterizedPath,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  FormattedValue,
  LimitationsBox,
  LoadingSkeleton,
  MonoValue,
  RouteEvidenceBadges,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  ProcessHistoryAnalysisResponse,
  ProcessHistoryRecord,
  ProcessHistoryResponse,
} from '@/src/types';
import {
  formatMissingProcessFieldsText,
  formatProvenanceReadable,
  humanizeKey,
  parsePythonLikeLiteral,
} from '@/src/utils/formatters';

export interface ProcessHistoryPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

type ProcessLookupMode = 'all' | 'heat' | 'grade';

function renderAnalysisValue(val: unknown) {
  if (val === null || val === undefined || val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = parsePythonLikeLiteral(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.length ? (
          <span className="mono">{parsed.map(String).join(', ')}</span>
        ) : (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            None
          </span>
        );
      }
      if (parsed && typeof parsed === 'object') {
        const entries = Object.entries(parsed as Record<string, unknown>);
        return entries.length ? (
          <span className="mono">
            {entries
              .map(([k, v]) => `${k}: ${v === null || v === undefined ? 'N/A' : String(v)}`)
              .join(' · ')}
          </span>
        ) : (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            None
          </span>
        );
      }
    }
    return <span className="mono">{val}</span>;
  }
  if (Array.isArray(val)) {
    if (!val.length) {
      return (
        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
          None
        </span>
      );
    }
    return (
      <span className="mono">
        {val
          .map((item) =>
            item && typeof item === 'object' ? JSON.stringify(item) : String(item)
          )
          .join(', ')}
      </span>
    );
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    if (!entries.length) {
      return (
        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
          None
        </span>
      );
    }
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {entries.map(([k, v]) => (
          <span key={k} className="prov-tag">
            {`${k}: ${v === null || v === undefined ? 'N/A' : String(v)}`}
          </span>
        ))}
      </div>
    );
  }
  return <span className="mono tabular">{String(val)}</span>;
}

export function ProcessHistoryPage({ onNavigate }: ProcessHistoryPageProps) {
  const { clientConfig, openapi } = useAppState();

  const [mode, setMode] = useState<ProcessLookupMode>('all');
  const [idInput, setIdInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [warnText, setWarnText] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [histRes, setHistRes] = useState<ProcessHistoryResponse | null>(null);
  const [analysisRes, setAnalysisRes] = useState<ProcessHistoryAnalysisResponse | null>(null);
  const [records, setRecords] = useState<ProcessHistoryRecord[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const runQuery = useCallback(
    async (targetMode: ProcessLookupMode, targetKey: string) => {
      const trimmedKey = targetKey.trim();
      setWarnText(null);
      setError(null);

      if (targetMode !== 'all' && !trimmedKey) {
        setWarnText('Enter a Heat ID or Grade ID to execute a targeted lookup.');
        setHistRes(null);
        setAnalysisRes(null);
        setRecords([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        let resolvedPath = resolvePath(
          openapi.paths,
          '/api/v1/process/history',
          ['/api/v1/process/history/', '/api/v1/process-history'],
          'GET'
        );
        if (targetMode === 'heat') {
          resolvedPath = resolveParameterizedPath(
            openapi.paths,
            '/api/v1/process/history/heat/{heat_id}',
            { heat_id: trimmedKey },
            ['/api/v1/process-history/heat/{heat_id}', '/api/v1/process/heat/{heat_id}'],
            'GET'
          );
        } else if (targetMode === 'grade') {
          resolvedPath = resolveParameterizedPath(
            openapi.paths,
            '/api/v1/process/history/grade/{grade_id}',
            { grade_id: trimmedKey },
            ['/api/v1/process-history/grade/{grade_id}', '/api/v1/process/grade/{grade_id}'],
            'GET'
          );
        }

        const [hData, aData] = await Promise.all([
          targetMode === 'heat'
            ? fetchProcessHistoryByHeat(clientConfig, trimmedKey)
            : targetMode === 'grade'
              ? fetchProcessHistoryByGrade(clientConfig, trimmedKey)
              : fetchProcessHistoryAll(clientConfig),
          targetMode === 'all'
            ? fetchProcessHistoryAnalysis(clientConfig).catch(() => null)
            : Promise.resolve(null),
        ]);

        const normalized = normalizeProcessRecords(hData, clientConfig, resolvedPath);
        setHistRes(hData);
        setAnalysisRes(aData);
        setRecords(normalized);
        setSelectedIdx(0);
      } catch (err) {
        setError(err as ApiError);
        setHistRes(null);
        setAnalysisRes(null);
        setRecords([]);
      } finally {
        setLoading(false);
      }
    },
    [clientConfig, openapi.paths]
  );

  useEffect(() => {
    void runQuery('all', '');
  }, [runQuery]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runQuery(mode, idInput);
  };

  const analysisPath = resolvePath(
    openapi.paths,
    '/api/v1/process/history/analysis',
    ['/api/v1/process/history/analysis/', '/api/v1/process-history/analysis'],
    'GET'
  );
  const analysisSchema = analysisRes
    ? getResponseSchema(openapi.spec, 'GET', analysisPath)
    : null;

  const analysisOrderedKeys: string[] = [];
  if (analysisRes && typeof analysisRes === 'object') {
    const schemaKeys = analysisSchema?.properties
      ? Object.keys(analysisSchema.properties)
      : [];
    const seen = new Set<string>();
    [...schemaKeys, ...Object.keys(analysisRes)].forEach((k) => {
      if (seen.has(k)) return;
      if (['records', 'items', 'data', 'limitations', 'notes'].includes(k)) return;
      if (Object.prototype.hasOwnProperty.call(analysisRes, k)) {
        seen.add(k);
        analysisOrderedKeys.push(k);
      }
    });
  }

  const analysisLims = analysisRes?.limitations
    ? Array.isArray(analysisRes.limitations)
      ? analysisRes.limitations
      : [analysisRes.limitations]
    : [];

  const backendStatus =
    histRes?.status !== undefined && histRes.status !== null && histRes.status !== ''
      ? String(histRes.status)
      : records.length
        ? 'MATCHED'
        : 'NO_MATCH';

  const selectedRec = records[selectedIdx] || records[0] || null;
  const provInfo = selectedRec ? formatProvenanceReadable(selectedRec.provenance) : null;
  const missingText = selectedRec
    ? formatMissingProcessFieldsText(selectedRec.missing_process_fields)
    : 'N/A';

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Process History</h1>
          <div className="text-secondary">
            Inspect documented heat-treatment and processing records across all records, heat IDs, and grade IDs.
          </div>
        </div>
      </div>

      <form className="filter-bar" onSubmit={handleSubmit}>
        <div className="field" style={{ minWidth: '160px' }}>
          <label className="field-label" htmlFor="proc-mode">
            Lookup Mode
          </label>
          <select
            id="proc-mode"
            className="select"
            value={mode}
            onChange={(e) => setMode(e.target.value as ProcessLookupMode)}
          >
            <option value="all">All Process History</option>
            <option value="heat">By Heat ID (/heat/{'{heat_id}'})</option>
            <option value="grade">By Grade ID (/grade/{'{grade_id}'})</option>
          </select>
        </div>
        <div className="field" style={{ flex: 1, minWidth: '200px' }}>
          <label className="field-label" htmlFor="proc-id-input">
            Heat ID or Grade ID
          </label>
          <input
            id="proc-id-input"
            className="input input-mono"
            type="text"
            value={idInput}
            disabled={mode === 'all'}
            placeholder={
              mode === 'heat'
                ? 'Enter Heat ID (e.g. HT-2026-014)'
                : mode === 'grade'
                  ? 'Enter Grade ID (e.g. EMK0007)'
                  : 'e.g. HT-2026-014 or EMK0007'
            }
            onChange={(e) => setIdInput(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          Query Process History
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton lines={4} />
      ) : warnText ? (
        <div className="notice-box notice-warn">{warnText}</div>
      ) : error ? (
        <BackendUnavailablePanel
          err={error}
          contextLabel="Unable to load process history."
          onRetry={() => void runQuery(mode, idInput)}
          onNavigate={onNavigate}
        />
      ) : (
        <div className="stack-lg">
          {analysisRes ? (
            <div className="panel stack-sm">
              <div className="panel-header">
                <h2 className="h4">Process History Analysis Summary</h2>
                {analysisRes.status ? (
                  <span className="prov-tag">{String(analysisRes.status)}</span>
                ) : null}
              </div>
              {analysisOrderedKeys.length ? (
                <div className="kv-grid">
                  {analysisOrderedKeys.map((k) => (
                    <div key={k} className="kv-item">
                      <div className="kv-key">{humanizeKey(k)}</div>
                      <div className="kv-val">
                        {renderAnalysisValue((analysisRes as Record<string, unknown>)[k])}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-secondary">No summary fields returned.</div>
              )}
              {analysisRes.notes ? (
                <div className="text-secondary" style={{ fontSize: '12px' }}>
                  {String(analysisRes.notes)}
                </div>
              ) : null}
              {analysisLims.length ? (
                <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
                  <strong>Analysis Limitations:</strong>
                  <ul className="lim-list">
                    {analysisLims.map((l, idx) => (
                      <li key={idx}>{String(l)}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="panel stack-md">
            <div className="panel-header">
              <div>
                <h2 className="h3">Documented Process History Records</h2>
                {histRes?.engine ? (
                  <div className="text-caption mono">{String(histRes.engine)}</div>
                ) : null}
              </div>
              <span
                className={`prov-tag ${records.length ? 'prov-SOURCE_VALUE' : 'prov-UNAVAILABLE'}`}
              >
                {backendStatus}
              </span>
            </div>

            {!records.length ? (
              <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
                No matching process records were returned. Missing process history does not prove that a thermal or mechanical step never occurred.
              </div>
            ) : null}

            <DataTable<ProcessHistoryRecord>
              columns={[
                { label: 'Heat ID', render: (r) => <MonoValue val={r.heat_id} /> },
                { label: 'Grade ID', render: (r) => <MonoValue val={r.grade_id} /> },
                { label: 'Steel family', render: (r) => <MonoValue val={r.steel_family} /> },
                { label: 'Source', render: (r) => <MonoValue val={r.source} /> },
                {
                  label: 'Austenitize T (°C)',
                  render: (r) => <FormattedValue val={r.austenitize_T} unit="°C" />,
                },
                { label: 'Quench medium', render: (r) => <MonoValue val={r.quench_medium} /> },
                {
                  label: 'Temper T (°C)',
                  render: (r) => <FormattedValue val={r.temper_T} unit="°C" />,
                },
                { label: 'Process status', render: (r) => <MonoValue val={r.process_status} /> },
                {
                  label: 'Documented route evidence',
                  render: (r) => <RouteEvidenceBadges val={r.documented_route_evidence} />,
                },
              ]}
              rows={records}
              rowId={(_r, idx) => String(idx)}
              selectedId={String(selectedIdx)}
              onRowClick={records.length > 1 ? (_r, idx) => setSelectedIdx(idx) : undefined}
              emptyTitle="No process records matched"
              emptyText="Verify the Heat ID or Grade ID, or check dataset availability."
            />

            {selectedRec ? (
              <div className="panel-recessed stack-sm" id="proc-record-meta">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <div className="text-label">
                    Record Metadata &amp; Provenance —{' '}
                    <span className="mono">
                      {selectedRec.heat_id || selectedRec.grade_id || 'Record'}
                    </span>
                  </div>
                  {selectedRec.documented_field_count !== undefined &&
                  selectedRec.documented_field_count !== null ? (
                    <span className="mono text-caption">
                      documented_field_count: {String(selectedRec.documented_field_count)}
                    </span>
                  ) : null}
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">Missing Process Fields</div>
                    <div className="kv-val mono">{missingText}</div>
                  </div>
                  {provInfo?.entries && provInfo.entries.length ? (
                    provInfo.entries.map(([k, v]) => (
                      <div key={k} className="kv-item">
                        <div className="kv-key">{k}</div>
                        <div className="kv-val mono">{v}</div>
                      </div>
                    ))
                  ) : (
                    <div className="kv-item">
                      <div className="kv-key">Provenance</div>
                      <div className="kv-val mono">{provInfo?.text || 'N/A'}</div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            <div className="panel-recessed stack-sm">
              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">Backend Status</div>
                  <div className="kv-val mono">{backendStatus}</div>
                </div>
                {histRes?.lookup_type ? (
                  <div className="kv-item">
                    <div className="kv-key">Lookup Type</div>
                    <div className="kv-val mono">{String(histRes.lookup_type)}</div>
                  </div>
                ) : null}
                {histRes?.record_count !== undefined && histRes.record_count !== null ? (
                  <div className="kv-item">
                    <div className="kv-key">Record Count</div>
                    <div className="kv-val mono tabular">
                      {String(histRes.record_count)}
                    </div>
                  </div>
                ) : null}
              </div>
              {histRes?.limitations ? (
                <LimitationsBox val={histRes.limitations} />
              ) : (
                <div className="text-caption">
                  No backend limitations reported for this query.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
