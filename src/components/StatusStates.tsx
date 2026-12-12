import { useEffect, type ReactNode } from 'react';
import { DEFAULT_BASE_URL } from '@/src/api';
import { useAppState } from '@/src/hooks';
import type { ApiError, AppRouteKey, ExperimentGEvidence } from '@/src/types';
import {
  formatNumericValue,
  formatProvenanceReadable,
  getStatusBadgeClass,
  parsePythonLikeList,
  safeDisplayValue,
  toLimitationList,
} from '@/src/utils/formatters';
import {
  extractDatasetDetail,
  extractFeatureMismatchErrors,
  extractValidationErrors,
  isNetworkFailure,
} from '@/src/utils/validation';

export function ProvenanceTag({
  value,
}: {
  value: string | null | undefined;
}) {
  const label = value || 'UNAVAILABLE';
  const upper = String(label).toUpperCase();
  const extra =
    upper.includes('SOURCE') && label !== 'SOURCE_VALUE'
      ? ' prov-SOURCE_VALUE'
      : '';
  return <span className={`prov-tag prov-${label}${extra}`}>{label}</span>;
}

export function StatusTag({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="prov-tag prov-UNAVAILABLE">N/A</span>;
  }
  if (value === '') {
    return <span className="prov-tag">—</span>;
  }
  const str = String(value);
  return <span className={`prov-tag ${getStatusBadgeClass(str)}`}>{str}</span>;
}

export function ModelStatusBadge({
  status,
}: {
  status: string | null | undefined;
}) {
  const isAvail = String(status || '').toLowerCase() === 'available';
  return (
    <span
      className={`prov-tag ${isAvail ? 'prov-SOURCE_VALUE' : 'prov-UNAVAILABLE'}`}
    >
      {isAvail ? 'available' : 'not available'}
    </span>
  );
}

export function FormattedValue({
  val,
  unit,
  precision,
}: {
  val: unknown;
  unit?: string | null;
  precision?: number;
}) {
  const { settings } = useAppState();
  if (val === null || val === undefined || val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (typeof val === 'object') {
    return (
      <span className="mono" style={{ whiteSpace: 'pre-wrap' }}>
        {safeDisplayValue(val)}
      </span>
    );
  }
  const p = typeof precision === 'number' ? precision : settings.precision;
  const formatted = formatNumericValue(val, p);
  return (
    <>
      <span className="mono tabular">{formatted}</span>
      {unit ? (
        <>
          {' '}
          <span className="text-caption mono">{unit}</span>
        </>
      ) : null}
    </>
  );
}

export function MonoValue({ val }: { val: unknown }) {
  if (val === null || val === undefined || val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (typeof val === 'boolean') {
    return <span className="mono">{val ? 'true' : 'false'}</span>;
  }
  if (Array.isArray(val)) {
    if (!val.length) {
      return (
        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
          None
        </span>
      );
    }
    return <span className="mono">{safeDisplayValue(val)}</span>;
  }
  if (typeof val === 'object') {
    return (
      <pre
        className="mono"
        style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '11px' }}
      >
        {safeDisplayValue(val)}
      </pre>
    );
  }
  return <span className="mono">{String(val)}</span>;
}

export function StrictMonoValue({ val }: { val: unknown }) {
  if (val === null || val === undefined) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (typeof val === 'boolean') {
    return <span className="mono">{val ? 'true' : 'false'}</span>;
  }
  if (val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        —
      </span>
    );
  }
  return <span className="mono tabular">{String(val)}</span>;
}

export function StrictNumberValue({
  val,
  unit,
}: {
  val: unknown;
  unit?: string | null;
}) {
  if (val === null || val === undefined) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        —
      </span>
    );
  }
  const num = typeof val === 'number' ? val : Number(val);
  let txt = String(val);
  if (typeof val === 'number' && Number.isFinite(num)) {
    txt = Number.isInteger(num) ? String(num) : String(Number(num.toFixed(6)));
  }
  return (
    <>
      <span className="mono tabular">{txt}</span>
      {unit ? (
        <>
          {' '}
          <span className="text-caption mono">{unit}</span>
        </>
      ) : null}
    </>
  );
}

export function StrictTextValue({ val }: { val: unknown }) {
  if (val === null || val === undefined) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        —
      </span>
    );
  }
  if (typeof val === 'boolean') {
    return <span className="mono">{val ? 'true' : 'false'}</span>;
  }
  if (Array.isArray(val)) {
    return val.length ? (
      <>{val.map((x) => safeDisplayValue(x)).join(', ')}</>
    ) : (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        None
      </span>
    );
  }
  if (typeof val === 'object') {
    const pairs = Object.entries(val as Record<string, unknown>)
      .filter(([, vv]) => vv !== null && vv !== undefined && vv !== '')
      .map(([kk, vv]) => `${kk}: ${safeDisplayValue(vv)}`);
    return pairs.length ? (
      <span className="mono">{pairs.join(' · ')}</span>
    ) : (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        —
      </span>
    );
  }
  return <>{String(val)}</>;
}

export function ObjOrScalarValue({ val }: { val: unknown }) {
  if (val === null || val === undefined) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        —
      </span>
    );
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    const entries = Object.entries(val as Record<string, unknown>);
    if (!entries.length) {
      return (
        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
          None
        </span>
      );
    }
    return (
      <span className="mono">
        {entries
          .map(
            ([k, v]) =>
              `${k}: ${
                v === null || v === undefined ? 'N/A' : safeDisplayValue(v)
              }`
          )
          .join(' · ')}
      </span>
    );
  }
  if (typeof val === 'string' && val.trim().startsWith('{')) {
    return <span className="mono">{formatProvenanceReadable(val).text}</span>;
  }
  if (Array.isArray(val)) {
    return val.length ? (
      <span className="mono">{val.map((x) => safeDisplayValue(x)).join(', ')}</span>
    ) : (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        None
      </span>
    );
  }
  return <span className="mono">{String(val)}</span>;
}

export function RouteEvidenceBadges({ val }: { val: unknown }) {
  if (val === null || val === undefined || val === '') {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  const items = parsePythonLikeList(val);
  if (!items) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (!items.length) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        None
      </span>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
      {items.map((item, idx) => {
        const text = String(item);
        const upper = text.toUpperCase();
        const cls =
          upper.includes('MISSING') || upper.includes('UNAVAILABLE')
            ? 'prov-UNAVAILABLE'
            : upper.includes('DOCUMENTED')
              ? 'prov-SOURCE_VALUE'
              : 'prov-DERIVED_VALUE';
        return (
          <span key={`${text}-${idx}`} className={`prov-tag ${cls}`}>
            {text}
          </span>
        );
      })}
    </div>
  );
}

export function StatusBadgesList({
  val,
  clsOverride,
}: {
  val: unknown;
  clsOverride?: string;
}) {
  const list = toLimitationList(val);
  if (list === null) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        N/A
      </span>
    );
  }
  if (!list.length) {
    return (
      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
        None
      </span>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
      {list.map((text, idx) => (
        <span
          key={`${text}-${idx}`}
          className={`prov-tag ${clsOverride || getStatusBadgeClass(text)}`}
        >
          {text}
        </span>
      ))}
    </div>
  );
}

export function LimitationsBox({
  label = 'Limitations',
  val,
}: {
  label?: string;
  val: unknown;
}) {
  const list = toLimitationList(val);
  if (list === null) {
    return (
      <div className="panel-recessed text-secondary" style={{ fontSize: '12px' }}>
        <strong>{label}:</strong> <span className="mono">N/A</span>
      </div>
    );
  }
  if (!list.length) {
    return (
      <div className="panel-recessed text-secondary" style={{ fontSize: '12px' }}>
        <strong>{label}:</strong> <span className="mono">None</span>
      </div>
    );
  }
  return (
    <div className="notice-box notice-warn" style={{ fontSize: '12px' }}>
      <strong>{label}:</strong>
      <ul className="lim-list">
        {list.map((l, idx) => (
          <li key={idx}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

export function RawResponseDetails({
  summary = 'Raw backend response',
  meta,
  data,
}: {
  summary?: string;
  meta?: ReactNode;
  data: unknown;
}) {
  return (
    <details className="panel-recessed no-print">
      <summary
        style={{
          cursor: 'pointer',
          fontWeight: 600,
          fontSize: '12px',
          color: 'var(--ink-primary)',
        }}
      >
        {summary}
      </summary>
      {meta ? (
        <div
          className="mono text-caption"
          style={{ marginTop: '8px', color: 'var(--ink-secondary)' }}
        >
          {meta}
        </div>
      ) : null}
      <pre
        className="mono"
        style={{
          fontSize: '11px',
          marginTop: '10px',
          overflow: 'auto',
          maxHeight: '420px',
          whiteSpace: 'pre-wrap',
        }}
      >
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  );
}

export function LoadingSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="panel stack-sm" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }).map((_, i) => {
        const w = i === 0 ? '42%' : i === lines - 1 ? '68%' : '94%';
        return <div key={i} className="skeleton-line" style={{ width: w }} />;
      })}
    </div>
  );
}

export function SpinnerNotice({
  text,
}: {
  text: string;
}) {
  return (
    <div className="panel stack-sm" aria-busy="true" role="status">
      <div className="meta-line" style={{ gap: '10px' }}>
        <span className="spinner" aria-hidden="true" />
        <span style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>
          {text}
        </span>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="h4">{title}</div>
      <div className="text-secondary" style={{ maxWidth: '56ch' }}>
        {description}
      </div>
      {action || null}
    </div>
  );
}

export function HttpErrorPanel({
  err,
  contextLabel,
  onRetry,
}: {
  err: ApiError;
  contextLabel?: string;
  onRetry?: () => void;
}) {
  const status = err.status || 'Error';
  const statusText = err.statusText ? ` ${err.statusText}` : '';
  const url = err.url || '';
  const valItems = extractValidationErrors(err);
  const featErr = extractFeatureMismatchErrors(err);
  const hasFeatureMismatch =
    featErr.missing_features.length > 0 ||
    featErr.unexpected_features.length > 0;
  const detail =
    err.message ||
    (typeof err.payload === 'string'
      ? err.payload
      : err.payload
        ? JSON.stringify(err.payload, null, 2)
        : 'No detail provided.');

  return (
    <div className="http-error-panel" role="alert">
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
            ○ HTTP {String(status)}
            {statusText}
          </div>
          <div className="text-secondary" style={{ marginTop: '4px' }}>
            {contextLabel || 'Backend returned an HTTP error response.'}
          </div>
        </div>
        {onRetry ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRetry}
          >
            Retry
          </button>
        ) : null}
      </div>
      <div className="panel-recessed" style={{ fontSize: '12px' }}>
        <div>
          <strong>HTTP Status:</strong>{' '}
          <span className="mono">
            {String(status)}
            {statusText}
          </span>
        </div>
        <div style={{ marginTop: '4px' }}>
          <strong>Endpoint:</strong> <span className="mono">{url}</span>
        </div>

        {hasFeatureMismatch ? (
          <div className="stack-sm" style={{ marginTop: '8px' }}>
            {featErr.detailMessage ? (
              <div>
                <strong>Backend Detail:</strong>{' '}
                <span className="mono">{featErr.detailMessage}</span>
              </div>
            ) : null}
            {featErr.missing_features.length ? (
              <div>
                <div>
                  <strong>
                    missing_features ({featErr.missing_features.length}):
                  </strong>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '4px',
                    marginTop: '4px',
                  }}
                >
                  {featErr.missing_features.map((f) => (
                    <span key={f} className="prov-tag prov-UNAVAILABLE">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            {featErr.unexpected_features.length ? (
              <div>
                <div>
                  <strong>
                    unexpected_features ({featErr.unexpected_features.length}):
                  </strong>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '4px',
                    marginTop: '4px',
                  }}
                >
                  {featErr.unexpected_features.map((f) => (
                    <span key={f} className="prov-tag prov-AI_INTERPRETATION">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {valItems.length ? (
          <div style={{ marginTop: '8px' }}>
            <strong>Field Validation Details ({valItems.length}):</strong>
            <div className="stack-sm" style={{ marginTop: '6px' }}>
              {valItems.map((item, idx) => (
                <div
                  key={`${item.locPath}-${idx}`}
                  style={{
                    padding: '6px 8px',
                    background: 'var(--surface-panel)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {item.locPath || item.fieldName || 'request'}
                    </span>
                    {item.type ? (
                      <span className="prov-tag prov-UNAVAILABLE">
                        {item.type}
                      </span>
                    ) : null}
                  </div>
                  <div style={{ marginTop: '3px' }}>{item.msg}</div>
                </div>
              ))}
            </div>
          </div>
        ) : !hasFeatureMismatch ? (
          <div style={{ marginTop: '4px' }}>
            <strong>Backend Detail:</strong>{' '}
            <span className="mono" style={{ whiteSpace: 'pre-wrap' }}>
              {detail}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function BackendUnavailablePanel({
  err,
  contextLabel,
  onRetry,
  onNavigate,
}: {
  err: ApiError | null | undefined;
  contextLabel?: string;
  onRetry?: () => void;
  onNavigate?: (route: AppRouteKey) => void;
}) {
  const { settings, probeBackend } = useAppState();

  if (err && !isNetworkFailure(err)) {
    return (
      <HttpErrorPanel
        err={err}
        contextLabel={contextLabel}
        onRetry={onRetry}
      />
    );
  }

  const targetDisplay = settings.baseUrl || 'Relative (/api/v1)';
  const url = err?.url || targetDisplay;
  const msg = err?.message || 'Backend service did not respond.';
  const defaultLabel = DEFAULT_BASE_URL || 'relative /api/v1';

  return (
    <div className="unavailable-panel" role="alert">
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
          <div className="status-inline status-err" style={{ fontSize: '14px' }}>
            ✖ Backend unavailable
          </div>
          <div className="text-secondary" style={{ marginTop: '4px' }}>
            {contextLabel || 'Unable to load backend scientific data.'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => {
              void probeBackend().then(() => {
                onRetry?.();
              });
            }}
          >
            Retry
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate?.('settings')}
          >
            Settings (BASE_URL)
          </button>
        </div>
      </div>
      <div className="panel-recessed" style={{ fontSize: '12px' }}>
        <div>
          <strong>Target BASE_URL:</strong>{' '}
          <span className="mono">{targetDisplay}</span>
        </div>
        <div style={{ marginTop: '4px' }}>
          <strong>Attempted endpoint:</strong> <span className="mono">{url}</span>
        </div>
        <div style={{ marginTop: '4px' }}>
          <strong>Diagnostic:</strong> {msg}
        </div>
      </div>
      <div className="text-caption">
        Real data is never fabricated when the backend is unreachable. Configure{' '}
        <code>BASE_URL</code> in Settings (default{' '}
        <span className="mono">{defaultLabel}</span>) or enable{' '}
        <strong>Demo fixture mode</strong> in Settings to inspect synthetic
        demonstration workflows.
      </div>
    </div>
  );
}

export function DatasetNotProvisionedPanel({
  sectionLabel = 'Dataset pending on this backend.',
  endpoint,
  detailText = 'No additional detail returned by backend.',
  willShowText = 'Once provisioned, empirical records from this dataset will appear here.',
  onRetry,
  extra,
}: {
  sectionLabel?: string;
  endpoint?: string;
  detailText?: string;
  willShowText?: string;
  onRetry?: () => void;
  extra?: ReactNode;
}) {
  return (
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
            ○ Dataset not provisioned on this backend
          </div>
          <div className="text-secondary" style={{ marginTop: '4px' }}>
            {sectionLabel}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <span className="prov-tag prov-PENDING">Dataset pending</span>
          {onRetry ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onRetry}
            >
              Retry
            </button>
          ) : null}
        </div>
      </div>
      <div className="panel-recessed stack-sm" style={{ fontSize: '12px' }}>
        {endpoint ? (
          <div>
            <strong>Endpoint:</strong> <span className="mono">{endpoint}</span>
          </div>
        ) : null}
        <div>
          <strong>Backend detail:</strong>{' '}
          <span className="mono" style={{ whiteSpace: 'pre-wrap' }}>
            {detailText}
          </span>
        </div>
        <div>
          <strong>Once added:</strong> {willShowText}
        </div>
      </div>
      {extra || null}
    </div>
  );
}

export function ExperimentGPanel({
  expG,
  onRetry,
}: {
  expG: ExperimentGEvidence | null | undefined;
  onRetry?: () => void;
}) {
  const { updateDatasetStatus } = useAppState();
  const g = expG && typeof expG === 'object' ? expG : {};
  const statusUpper = String(g.status || '').toUpperCase();
  const isUnavailable =
    !statusUpper ||
    statusUpper === 'UNAVAILABLE' ||
    statusUpper.includes('NOT_PROVISIONED') ||
    statusUpper.includes('MISSING');
  const detailStr = extractDatasetDetail(g) || 'status: UNAVAILABLE';

  useEffect(() => {
    if (isUnavailable) {
      updateDatasetStatus({
        experimentG: 'pending',
        experimentGDetail: detailStr,
      });
    } else {
      updateDatasetStatus({ experimentG: 'ready', experimentGDetail: '' });
    }
  }, [isUnavailable, detailStr, updateDatasetStatus]);

  if (isUnavailable) {
    return (
      <DatasetNotProvisionedPanel
        sectionLabel="Experiment G empirical validation evidence"
        detailText={detailStr}
        willShowText="Once Experiment G empirical validation data is added to the backend, this section will display experimental confirmation records and linked evidence metrics."
        onRetry={onRetry}
      />
    );
  }

  return (
    <div className="panel-recessed stack-sm" style={{ marginTop: '4px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span className="text-label">Experiment G Evidence</span>
        <span className="prov-tag prov-SOURCE_VALUE">{String(g.status)}</span>
      </div>
      <div className="text-secondary" style={{ fontSize: '12px' }}>
        <strong>Details:</strong> {extractDatasetDetail(g) || 'Available'}
      </div>
    </div>
  );
}
