import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  fetchProcessHistoryAllWithMeta,
  fetchProcessHistoryAnalysis,
  fetchProcessHistoryByGrade,
  fetchProcessHistoryByHeat,
  getResponseSchema,
  inspectProcessHistoryPayload,
  resolveParameterizedPath,
  resolvePath,
  type ProcessHistoryInspection,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  FormattedValue,
  LimitationsBox,
  LoadingSkeleton,
  MonoValue,
  RawResponseDetails,
  RouteEvidenceBadges,
} from '@/src/components';
import type { DataTableColumn } from '@/src/components';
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

const GRADE_SUMMARY_PAGE_SIZE = 25;

const KNOWN_ANALYSIS_TABLES: Array<{
  key: string;
  aliases: string[];
  title: string;
  kind: 'collapsible' | 'grade';
}> = [
  {
    key: 'top_observed_process_combinations',
    aliases: ['top_observed_process_combinations', 'top_process_combinations'],
    title: 'Top Observed Process Combinations',
    kind: 'collapsible',
  },
  {
    key: 'complete_documented_routes',
    aliases: ['complete_documented_routes', 'documented_routes'],
    title: 'Complete Documented Routes',
    kind: 'collapsible',
  },
  {
    key: 'steel_family_summary',
    aliases: ['steel_family_summary'],
    title: 'Steel Family Summary',
    kind: 'collapsible',
  },
  {
    key: 'grade_summary',
    aliases: ['grade_summary'],
    title: 'Grade Summary',
    kind: 'grade',
  },
];

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function tryParseArrayCandidate(val: unknown): unknown[] | null {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsedJson = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsedJson)) return parsedJson;
      } catch {
        const parsedPy = parsePythonLikeLiteral(trimmed);
        if (Array.isArray(parsedPy)) return parsedPy;
      }
    }
  }
  return null;
}

function parseObjectArray(val: unknown): Record<string, unknown>[] | null {
  const arr = tryParseArrayCandidate(val);
  if (!arr || arr.length === 0) return null;
  if (!arr.some((item) => isPlainObject(item))) return null;
  return arr.map((item) =>
    isPlainObject(item) ? item : { value: item }
  );
}

function renderCellValue(val: unknown) {
  if (val === null || val === undefined || val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  const nestedObjArr = parseObjectArray(val);
  if (nestedObjArr) {
    return <ObjectArrayTable rows={nestedObjArr} compact />;
  }
  if (typeof val === 'boolean') {
    return <span className="mono">{val ? 'true' : 'false'}</span>;
  }
  if (typeof val === 'number') {
    const formatted = Number.isInteger(val)
      ? String(val)
      : String(Number(val.toFixed(4)));
    return <span className="mono tabular">{formatted}</span>;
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
            item === null || item === undefined
              ? 'N/A'
              : typeof item === 'object'
                ? Object.entries(item as Record<string, unknown>)
                    .map(([k, v]) => `${k}: ${v === null || v === undefined ? 'N/A' : String(v)}`)
                    .join(', ')
                : String(item)
          )
          .join(', ')}
      </span>
    );
  }
  if (isPlainObject(val)) {
    const entries = Object.entries(val);
    if (!entries.length) {
      return (
        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
          None
        </span>
      );
    }
    return (
      <div className="stack-sm" style={{ gap: '4px' }}>
        {entries.map(([k, v]) => (
          <div key={k} className="mono" style={{ fontSize: '12px' }}>
            <span style={{ color: 'var(--ink-muted)' }}>{k}:</span>{' '}
            {renderCellValue(v)}
          </div>
        ))}
      </div>
    );
  }
  return <span className="mono">{String(val)}</span>;
}

function ObjectArrayTable({
  rows,
  compact = true,
  emptyTitle = 'No records',
  emptyText = 'The backend returned 0 entries.',
  rowKeyPrefix = 'row',
}: {
  rows: Record<string, unknown>[];
  compact?: boolean;
  emptyTitle?: string;
  emptyText?: string;
  rowKeyPrefix?: string;
}) {
  const columnKeys = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  );

  const columns: DataTableColumn<Record<string, unknown>>[] = columnKeys.map((colKey) => ({
    label: colKey,
    mono: true,
    render: (row) => renderCellValue(row[colKey]),
  }));

  if (!columns.length && rows.length > 0) {
    columns.push({
      label: 'value',
      mono: true,
      render: (row) => renderCellValue(row),
    });
  }

  return (
    <DataTable<Record<string, unknown>>
      compact={compact}
      columns={columns}
      rows={rows}
      rowId={(_r, idx) => `${rowKeyPrefix}-${idx}`}
      emptyTitle={emptyTitle}
      emptyText={emptyText}
    />
  );
}

function renderAnalysisValue(val: unknown) {
  if (val === null || val === undefined || val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  const directObjArray = parseObjectArray(val);
  if (directObjArray) {
    return <ObjectArrayTable rows={directObjArray} compact />;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = parsePythonLikeLiteral(trimmed);
      const parsedObjArray = parseObjectArray(parsed);
      if (parsedObjArray) {
        return <ObjectArrayTable rows={parsedObjArray} compact />;
      }
      if (Array.isArray(parsed)) {
        return parsed.length ? (
          <span className="mono">{parsed.map((x) => (x === null || x === undefined ? 'N/A' : String(x))).join(', ')}</span>
        ) : (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            None
          </span>
        );
      }
      if (isPlainObject(parsed)) {
        return renderAnalysisValue(parsed);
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
        {val.map((item) => (item === null || item === undefined ? 'N/A' : String(item))).join(', ')}
      </span>
    );
  }
  if (isPlainObject(val)) {
    const entries = Object.entries(val);
    if (!entries.length) {
      return (
        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
          None
        </span>
      );
    }
    return (
      <div className="stack-sm" style={{ gap: '6px' }}>
        {entries.map(([k, v]) => {
          const nestedArr = parseObjectArray(v);
          if (nestedArr) {
            return (
              <div key={k} className="stack-sm" style={{ gap: '4px' }}>
                <span className="text-label">{k}</span>
                <ObjectArrayTable rows={nestedArr} compact />
              </div>
            );
          }
          if (isPlainObject(v) || Array.isArray(v)) {
            return (
              <div key={k} className="stack-sm" style={{ gap: '4px' }}>
                <span className="text-label">{k}</span>
                {renderCellValue(v)}
              </div>
            );
          }
          return (
            <span key={k} className="prov-tag">
              {`${k}: ${v === null || v === undefined ? 'N/A' : String(v)}`}
            </span>
          );
        })}
      </div>
    );
  }
  return <span className="mono tabular">{String(val)}</span>;
}

export function ProcessHistoryPage({ onNavigate }: ProcessHistoryPageProps) {
  const { clientConfig, openapi } = useAppState();

  const [mode, setMode] = useState<ProcessLookupMode>('all');
  const [executedMode, setExecutedMode] = useState<ProcessLookupMode>('all');
  const [idInput, setIdInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [warnText, setWarnText] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [histRes, setHistRes] = useState<ProcessHistoryResponse | null>(null);
  const [histHttpMeta, setHistHttpMeta] = useState<{
    status: number;
    statusText: string;
    url: string;
  } | null>(null);
  const [histInspection, setHistInspection] = useState<ProcessHistoryInspection | null>(null);
  const [analysisRes, setAnalysisRes] = useState<ProcessHistoryAnalysisResponse | null>(null);
  const [records, setRecords] = useState<ProcessHistoryRecord[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [gradeSearch, setGradeSearch] = useState('');
  const [gradePage, setGradePage] = useState(0);

  const runQuery = useCallback(
    async (targetMode: ProcessLookupMode, targetKey: string) => {
      const trimmedKey = targetKey.trim();
      setWarnText(null);
      setError(null);

      if (targetMode !== 'all' && !trimmedKey) {
        setWarnText('Enter a Heat ID or Grade ID to execute a targeted lookup.');
        setExecutedMode(targetMode);
        setHistRes(null);
        setHistHttpMeta(null);
        setHistInspection(null);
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

        const [histOutcome, aData] = await Promise.all([
          targetMode === 'heat'
            ? fetchProcessHistoryByHeat(clientConfig, trimmedKey).then((data) => ({
                data,
                meta: null,
              }))
            : targetMode === 'grade'
              ? fetchProcessHistoryByGrade(clientConfig, trimmedKey).then((data) => ({
                  data,
                  meta: null,
                }))
              : fetchProcessHistoryAllWithMeta(clientConfig).then((res) => ({
                  data: res.data,
                  meta: {
                    status: res.status,
                    statusText: res.statusText,
                    url: res.url,
                  },
                })),
          targetMode === 'all'
            ? fetchProcessHistoryAnalysis(clientConfig).catch(() => null)
            : Promise.resolve(null),
        ]);

        const hData = histOutcome.data;
        const inspection = inspectProcessHistoryPayload(hData, clientConfig, resolvedPath);
        setExecutedMode(targetMode);
        setHistRes(hData);
        setHistHttpMeta(histOutcome.meta);
        setHistInspection(inspection);
        setAnalysisRes(aData);
        setRecords(inspection.records);
        setSelectedIdx(0);
        setGradeSearch('');
        setGradePage(0);
      } catch (err) {
        setError(err as ApiError);
        setExecutedMode(targetMode);
        setHistRes(null);
        setHistHttpMeta(null);
        setHistInspection(null);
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

  const analysisRec =
    analysisRes && typeof analysisRes === 'object'
      ? (analysisRes as Record<string, unknown>)
      : {};
  const consumedAnalysisKeys = new Set<string>();

  const collapsibleSections: Array<{
    key: string;
    title: string;
    rows: Record<string, unknown>[];
  }> = [];
  let gradeSummarySection: {
    key: string;
    title: string;
    rows: Record<string, unknown>[];
  } | null = null;

  for (const cfg of KNOWN_ANALYSIS_TABLES) {
    const matchedKey = analysisOrderedKeys.find((k) =>
      cfg.aliases.includes(k.toLowerCase())
    );
    if (!matchedKey) continue;
    consumedAnalysisKeys.add(matchedKey);
    const rawVal = analysisRec[matchedKey];
    const parsedRows = parseObjectArray(rawVal);
    const emptyArr = Array.isArray(rawVal) && rawVal.length === 0;
    if (!parsedRows && !emptyArr) continue;
    const rows = parsedRows || [];
    if (cfg.kind === 'grade') {
      gradeSummarySection = { key: matchedKey, title: cfg.title, rows };
    } else {
      collapsibleSections.push({ key: matchedKey, title: cfg.title, rows });
    }
  }

  // Generic safeguard: any remaining key whose value is an array of objects becomes a collapsible table
  analysisOrderedKeys.forEach((k) => {
    if (consumedAnalysisKeys.has(k)) return;
    const parsedRows = parseObjectArray(analysisRec[k]);
    if (parsedRows) {
      consumedAnalysisKeys.add(k);
      collapsibleSections.push({
        key: k,
        title: humanizeKey(k),
        rows: parsedRows,
      });
    }
  });

  const analysisScalarKeys = analysisOrderedKeys.filter(
    (k) => !consumedAnalysisKeys.has(k)
  );

  const gradeQuery = gradeSearch.trim().toLowerCase();
  const gradeAllRows = gradeSummarySection ? gradeSummarySection.rows : [];
  const filteredGradeRows = gradeQuery
    ? gradeAllRows.filter((row) =>
        String(row.grade_id ?? row.grade ?? '')
          .toLowerCase()
          .includes(gradeQuery)
      )
    : gradeAllRows;
  const totalGradePages = Math.max(
    1,
    Math.ceil(filteredGradeRows.length / GRADE_SUMMARY_PAGE_SIZE)
  );
  const safeGradePage = Math.min(gradePage, totalGradePages - 1);
  const gradePageStart = safeGradePage * GRADE_SUMMARY_PAGE_SIZE;
  const pagedGradeRows = filteredGradeRows.slice(
    gradePageStart,
    gradePageStart + GRADE_SUMMARY_PAGE_SIZE
  );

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
            <div className="panel stack-md">
              <div className="panel-header">
                <h2 className="h4">Process History Analysis Summary</h2>
                {analysisRes.status ? (
                  <span className="prov-tag">{String(analysisRes.status)}</span>
                ) : null}
              </div>
              {analysisScalarKeys.length ? (
                <div className="kv-grid">
                  {analysisScalarKeys.map((k) => (
                    <div key={k} className="kv-item">
                      <div className="kv-key">{humanizeKey(k)}</div>
                      <div className="kv-val">
                        {renderAnalysisValue(analysisRec[k])}
                      </div>
                    </div>
                  ))}
                </div>
              ) : !collapsibleSections.length && !gradeSummarySection ? (
                <div className="text-secondary">No summary fields returned.</div>
              ) : null}

              {collapsibleSections.map((sec) => (
                <details key={sec.key} className="panel-recessed">
                  <summary
                    style={{
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: '13px',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {sec.title}
                    <span
                      className="mono text-caption tabular"
                      style={{ fontWeight: 400, marginLeft: '8px' }}
                    >
                      ({sec.rows.length} {sec.rows.length === 1 ? 'row' : 'rows'})
                    </span>
                  </summary>
                  <div style={{ marginTop: '12px' }}>
                    <ObjectArrayTable
                      rows={sec.rows}
                      compact
                      rowKeyPrefix={sec.key}
                      emptyTitle={`No ${sec.title.toLowerCase()} entries`}
                      emptyText={`The backend returned 0 rows for ${sec.key}.`}
                    />
                  </div>
                </details>
              ))}

              {gradeSummarySection ? (
                <div className="panel-recessed stack-sm">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <h3 className="h4">{gradeSummarySection.title}</h3>
                    <span className="mono text-caption tabular">
                      {gradeQuery
                        ? `${filteredGradeRows.length} of ${gradeAllRows.length} grades`
                        : `${gradeAllRows.length} grades`}
                    </span>
                  </div>

                  <div className="filter-bar" style={{ marginBottom: 0 }}>
                    <div className="field" style={{ flex: 1, minWidth: '200px' }}>
                      <label className="field-label" htmlFor="proc-grade-summary-search">
                        Search grade_id
                      </label>
                      <input
                        id="proc-grade-summary-search"
                        className="input input-mono"
                        type="search"
                        value={gradeSearch}
                        placeholder="Filter by grade_id (e.g. EMK0007, GR-4340)..."
                        onChange={(e) => {
                          setGradeSearch(e.target.value);
                          setGradePage(0);
                        }}
                      />
                    </div>
                    {gradeSearch ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setGradeSearch('');
                          setGradePage(0);
                        }}
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>

                  <ObjectArrayTable
                    rows={pagedGradeRows}
                    compact
                    rowKeyPrefix={`${gradeSummarySection.key}-p${safeGradePage}`}
                    emptyTitle="No matching grade summaries"
                    emptyText={
                      gradeQuery
                        ? `No grade_id matched "${gradeSearch}".`
                        : 'The backend returned 0 rows in grade_summary.'
                    }
                  />

                  {filteredGradeRows.length > 0 ? (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                        fontSize: '12px',
                      }}
                    >
                      <span className="text-secondary mono tabular">
                        {`Showing ${gradePageStart + 1}–${
                          gradePageStart + pagedGradeRows.length
                        } of ${filteredGradeRows.length} · Page ${safeGradePage + 1} of ${totalGradePages}`}
                      </span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={safeGradePage <= 0}
                          onClick={() => setGradePage((p) => Math.max(0, p - 1))}
                        >
                          ← Prev
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={safeGradePage >= totalGradePages - 1}
                          onClick={() =>
                            setGradePage((p) => Math.min(totalGradePages - 1, p + 1))
                          }
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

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

            {(() => {
              const fallbackCount =
                histRes?.record_count !== null && histRes?.record_count !== undefined
                  ? Number(histRes.record_count)
                  : NaN;
              const effectiveCount =
                histInspection?.recordCount ??
                (Number.isFinite(fallbackCount) ? fallbackCount : null);
              const hasUnrecognizedCountMismatch =
                !records.length && effectiveCount !== null && effectiveCount > 0;
              const receivedKeys =
                histInspection?.receivedKeys && histInspection.receivedKeys.length
                  ? histInspection.receivedKeys
                  : isPlainObject(histRes)
                    ? Object.keys(histRes)
                    : [];

              if (hasUnrecognizedCountMismatch) {
                return (
                  <div className="notice-box notice-warn" style={{ fontSize: '12px' }}>
                    <strong>Unrecognized records payload:</strong>{' '}
                    {`Backend reported record_count = ${effectiveCount}, but no recognizable records array was found. Keys received: ${
                      receivedKeys.length ? receivedKeys.join(', ') : '(none)'
                    }.`}
                  </div>
                );
              }

              return (
                <>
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
                        render: (r) => {
                          const objArr = parseObjectArray(r.documented_route_evidence);
                          if (objArr) {
                            return <ObjectArrayTable rows={objArr} compact />;
                          }
                          if (isPlainObject(r.documented_route_evidence)) {
                            return renderCellValue(r.documented_route_evidence);
                          }
                          return <RouteEvidenceBadges val={r.documented_route_evidence} />;
                        },
                      },
                    ]}
                    rows={records}
                    rowId={(_r, idx) => String(idx)}
                    selectedId={String(selectedIdx)}
                    onRowClick={records.length ? (_r, idx) => setSelectedIdx(idx) : undefined}
                    emptyTitle="No process records matched"
                    emptyText="Verify the Heat ID or Grade ID, or check dataset availability."
                  />
                </>
              );
            })()}

            {executedMode === 'all' && (histRes !== null || histHttpMeta !== null) ? (
              <RawResponseDetails
                summary={
                  histHttpMeta
                    ? `Raw backend response (HTTP ${histHttpMeta.status}${
                        histHttpMeta.statusText ? ` ${histHttpMeta.statusText}` : ''
                      })`
                    : 'Raw backend response'
                }
                meta={
                  histHttpMeta
                    ? `HTTP ${histHttpMeta.status}${
                        histHttpMeta.statusText ? ` ${histHttpMeta.statusText}` : ''
                      } · ${histHttpMeta.url}`
                    : undefined
                }
                data={histRes}
              />
            ) : null}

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
                    <div className="kv-key">Heat ID</div>
                    <div className="kv-val">
                      <MonoValue val={selectedRec.heat_id} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Grade ID</div>
                    <div className="kv-val">
                      <MonoValue val={selectedRec.grade_id} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Steel Family</div>
                    <div className="kv-val">
                      <MonoValue val={selectedRec.steel_family} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Source</div>
                    <div className="kv-val">
                      <MonoValue val={selectedRec.source} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Process Status</div>
                    <div className="kv-val">
                      <MonoValue val={selectedRec.process_status} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">Missing Process Fields</div>
                    <div className="kv-val mono">
                      {parseObjectArray(selectedRec.missing_process_fields) ? (
                        <ObjectArrayTable
                          rows={parseObjectArray(selectedRec.missing_process_fields) || []}
                          compact
                        />
                      ) : (
                        missingText
                      )}
                    </div>
                  </div>
                  {parseObjectArray(selectedRec.provenance) ? (
                    <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                      <div className="kv-key">Provenance</div>
                      <div className="kv-val">
                        <ObjectArrayTable
                          rows={parseObjectArray(selectedRec.provenance) || []}
                          compact
                        />
                      </div>
                    </div>
                  ) : provInfo?.entries && provInfo.entries.length ? (
                    provInfo.entries.map(([k, v]) => {
                      const rawProvVal =
                        isPlainObject(selectedRec.provenance)
                          ? selectedRec.provenance[k]
                          : undefined;
                      const nestedProvArr = parseObjectArray(rawProvVal);
                      return (
                        <div key={k} className="kv-item">
                          <div className="kv-key">{k}</div>
                          <div className="kv-val mono">
                            {nestedProvArr ? (
                              <ObjectArrayTable rows={nestedProvArr} compact />
                            ) : (
                              v
                            )}
                          </div>
                        </div>
                      );
                    })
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
