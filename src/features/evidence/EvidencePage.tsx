import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  downloadEvidenceFileBlob,
  fetchEvidenceList,
  getEndpointSchema,
  registerEvidenceRecord,
  resolvePath,
  uploadEvidenceArtifact,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  EmptyState,
  FormattedValue,
  LoadingSkeleton,
  Modal,
  MonoValue,
  ProvenanceTag,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type { ApiError, AppRouteKey, EvidenceRecord } from '@/src/types';
import { downloadFile, fmtDate } from '@/src/utils/formatters';
import { resolveSchemaRef } from '@/src/utils/validation';

export interface EvidencePageProps {
  onNavigate: (route: AppRouteKey) => void;
}

interface EvidenceFormState {
  material_id: string;
  evidence_category: string;
  measured_quantity: string;
  source_type: string;
  provenance_classification: string;
  value: string;
  unit: string;
  uncertainty_value: string;
  measurement_method: string;
  test_standard: string;
  source_name: string;
  source_record_id: string;
  doi_or_url: string;
  specimen_id: string;
  investigation_id: string;
  observed_at: string;
}

interface EvidenceEnums {
  evdPostPath: string;
  srcTypeOpts: string[];
  provOpts: string[];
  catOpts: string[] | null;
}

function buildInitialEvidenceForm(): EvidenceFormState {
  return {
    material_id: '',
    evidence_category: '',
    measured_quantity: '',
    source_type: '',
    provenance_classification: '',
    value: '',
    unit: '',
    uncertainty_value: '',
    measurement_method: '',
    test_standard: '',
    source_name: '',
    source_record_id: '',
    doi_or_url: '',
    specimen_id: '',
    investigation_id: '',
    observed_at: '',
  };
}

function validateEvidenceMetadataForm(form: EvidenceFormState): {
  ok: boolean;
  error?: string;
  invalidFields: Record<string, boolean>;
  payload?: Record<string, unknown>;
} {
  const invalid: Record<string, boolean> = {};
  const mat = form.material_id.trim();
  const cat = form.evidence_category.trim();
  const qty = form.measured_quantity.trim();
  const srcType = form.source_type.trim();
  const prov = form.provenance_classification.trim();

  if (!mat) invalid.material_id = true;
  if (!cat) invalid.evidence_category = true;
  if (!qty) invalid.measured_quantity = true;
  if (!srcType) invalid.source_type = true;
  if (!prov) invalid.provenance_classification = true;

  if (!mat || !cat || !qty || !srcType || !prov) {
    return {
      ok: false,
      invalidFields: invalid,
      error:
        'material_id, evidence_category, measured_quantity, source_type, and provenance_classification are required.',
    };
  }

  const payload: Record<string, unknown> = {
    material_id: mat,
    evidence_category: cat,
    measured_quantity: qty,
    source_type: srcType,
    provenance_classification: prov,
  };

  const rawVal = form.value.trim();
  if (rawVal !== '') {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) {
      invalid.value = true;
      return { ok: false, invalidFields: invalid, error: 'value must be a valid number.' };
    }
    payload.value = num;
  }

  const rawUnc = form.uncertainty_value.trim();
  if (rawUnc !== '') {
    const uncNum = Number(rawUnc);
    if (!Number.isFinite(uncNum)) {
      invalid.uncertainty_value = true;
      return {
        ok: false,
        invalidFields: invalid,
        error: 'uncertainty_value must be a valid number.',
      };
    }
    payload.uncertainty_value = uncNum;
  }

  const optionalKeys: Array<keyof EvidenceFormState> = [
    'unit',
    'measurement_method',
    'test_standard',
    'source_name',
    'source_record_id',
    'doi_or_url',
    'specimen_id',
    'investigation_id',
    'observed_at',
  ];
  optionalKeys.forEach((k) => {
    const v = form[k].trim();
    if (v !== '') payload[k] = v;
  });

  return { ok: true, invalidFields: {}, payload };
}

function EvidenceMetadataFields({
  prefix,
  form,
  enums,
  invalidFields,
  onChange,
}: {
  prefix: string;
  form: EvidenceFormState;
  enums: EvidenceEnums;
  invalidFields: Record<string, boolean>;
  onChange: (key: keyof EvidenceFormState, value: string) => void;
}) {
  const srcOpts =
    form.source_type && !enums.srcTypeOpts.includes(form.source_type)
      ? [form.source_type, ...enums.srcTypeOpts]
      : enums.srcTypeOpts;
  const provOpts =
    form.provenance_classification &&
    !enums.provOpts.includes(form.provenance_classification)
      ? [form.provenance_classification, ...enums.provOpts]
      : enums.provOpts;
  const catOpts =
    Array.isArray(enums.catOpts) && enums.catOpts.length
      ? form.evidence_category && !enums.catOpts.includes(form.evidence_category)
        ? [form.evidence_category, ...enums.catOpts]
        : enums.catOpts
      : null;

  return (
    <div className="form-grid-2">
      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-mat`}>
          material_id *
        </label>
        <input
          id={`${prefix}-mat`}
          className={`input input-mono${invalidFields.material_id ? ' is-invalid' : ''}`}
          value={form.material_id}
          placeholder="e.g. MAT-4340-QT"
          onChange={(e) => onChange('material_id', e.target.value)}
          required
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-cat`}>
          evidence_category *
        </label>
        {catOpts ? (
          <select
            id={`${prefix}-cat`}
            className={`select${invalidFields.evidence_category ? ' is-invalid' : ''}`}
            value={form.evidence_category}
            style={!form.evidence_category ? { color: 'var(--ink-muted)' } : undefined}
            onChange={(e) => onChange('evidence_category', e.target.value)}
            required
          >
            <option value="">e.g. {catOpts[0] || 'MECHANICAL_HARDNESS'}</option>
            {catOpts.map((opt) => (
              <option key={opt} value={opt} style={{ color: 'var(--ink-primary)' }}>
                {opt}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={`${prefix}-cat`}
            className={`input input-mono${invalidFields.evidence_category ? ' is-invalid' : ''}`}
            value={form.evidence_category}
            placeholder="e.g. MECHANICAL_HARDNESS"
            onChange={(e) => onChange('evidence_category', e.target.value)}
            required
          />
        )}
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-qty`}>
          measured_quantity *
        </label>
        <input
          id={`${prefix}-qty`}
          className={`input input-mono${invalidFields.measured_quantity ? ' is-invalid' : ''}`}
          value={form.measured_quantity}
          placeholder="e.g. rockwell_c_hardness"
          onChange={(e) => onChange('measured_quantity', e.target.value)}
          required
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-src`}>
          source_type *
        </label>
        <select
          id={`${prefix}-src`}
          className={`select${invalidFields.source_type ? ' is-invalid' : ''}`}
          value={form.source_type}
          style={!form.source_type ? { color: 'var(--ink-muted)' } : undefined}
          onChange={(e) => onChange('source_type', e.target.value)}
          required
        >
          <option value="">Select source_type...</option>
          {srcOpts.map((opt) => (
            <option key={opt} value={opt} style={{ color: 'var(--ink-primary)' }}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-prov`}>
          provenance_classification *
        </label>
        <select
          id={`${prefix}-prov`}
          className={`select${invalidFields.provenance_classification ? ' is-invalid' : ''}`}
          value={form.provenance_classification}
          style={!form.provenance_classification ? { color: 'var(--ink-muted)' } : undefined}
          onChange={(e) => onChange('provenance_classification', e.target.value)}
          required
        >
          <option value="">Select provenance_classification...</option>
          {provOpts.map((opt) => (
            <option key={opt} value={opt} style={{ color: 'var(--ink-primary)' }}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-val`}>
          value (optional number)
        </label>
        <input
          id={`${prefix}-val`}
          className={`input input-mono${invalidFields.value ? ' is-invalid' : ''}`}
          type="number"
          step="any"
          value={form.value}
          placeholder="Optional numeric e.g. 54.2"
          onChange={(e) => onChange('value', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-unit`}>
          unit
        </label>
        <input
          id={`${prefix}-unit`}
          className="input input-mono"
          value={form.unit}
          placeholder="Optional e.g. HRC, MPa, µm"
          onChange={(e) => onChange('unit', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-unc`}>
          uncertainty_value (optional number)
        </label>
        <input
          id={`${prefix}-unc`}
          className={`input input-mono${invalidFields.uncertainty_value ? ' is-invalid' : ''}`}
          type="number"
          step="any"
          value={form.uncertainty_value}
          placeholder="Optional numeric e.g. 1.5"
          onChange={(e) => onChange('uncertainty_value', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-method`}>
          measurement_method
        </label>
        <input
          id={`${prefix}-method`}
          className="input"
          value={form.measurement_method}
          placeholder="Optional apparatus or protocol"
          onChange={(e) => onChange('measurement_method', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-std`}>
          test_standard
        </label>
        <input
          id={`${prefix}-std`}
          className="input input-mono"
          value={form.test_standard}
          placeholder="Optional e.g. ASTM E18-22"
          onChange={(e) => onChange('test_standard', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-srcname`}>
          source_name
        </label>
        <input
          id={`${prefix}-srcname`}
          className="input"
          value={form.source_name}
          placeholder="Optional lab, instrument, or dataset name"
          onChange={(e) => onChange('source_name', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-srcrec`}>
          source_record_id
        </label>
        <input
          id={`${prefix}-srcrec`}
          className="input input-mono"
          value={form.source_record_id}
          placeholder="Optional external record ID"
          onChange={(e) => onChange('source_record_id', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-doi`}>
          doi_or_url
        </label>
        <input
          id={`${prefix}-doi`}
          className="input input-mono"
          value={form.doi_or_url}
          placeholder="Optional DOI or URL"
          onChange={(e) => onChange('doi_or_url', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-spec`}>
          specimen_id
        </label>
        <input
          id={`${prefix}-spec`}
          className="input input-mono"
          value={form.specimen_id}
          placeholder="Optional e.g. SP-4340-L1"
          onChange={(e) => onChange('specimen_id', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-inv`}>
          investigation_id
        </label>
        <input
          id={`${prefix}-inv`}
          className="input input-mono"
          value={form.investigation_id}
          placeholder="Optional e.g. INV-2026-09"
          onChange={(e) => onChange('investigation_id', e.target.value)}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-obs`}>
          observed_at
        </label>
        <input
          id={`${prefix}-obs`}
          className="input input-mono"
          value={form.observed_at}
          placeholder="Optional ISO timestamp e.g. 2026-11-29T12:00:00Z"
          onChange={(e) => onChange('observed_at', e.target.value)}
        />
      </div>
    </div>
  );
}

export function EvidencePage({ onNavigate }: EvidencePageProps) {
  const {
    clientConfig,
    openapi,
    cache,
    setCacheSlice,
    showToast,
  } = useAppState();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [qText, setQText] = useState('');
  const [srcFilter, setSrcFilter] = useState('ALL');
  const [provFilter, setProvFilter] = useState('ALL');
  const [selectedEvdId, setSelectedEvdId] = useState<string | null>(null);

  // Register modal state
  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState<EvidenceFormState | null>(null);
  const [regInvalid, setRegInvalid] = useState<Record<string, boolean>>({});
  const [regConfirmPayload, setRegConfirmPayload] = useState<Record<string, unknown> | null>(null);
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Upload modal state
  const [upOpen, setUpOpen] = useState(false);
  const [upForm, setUpForm] = useState<EvidenceFormState | null>(null);
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upFileInvalid, setUpFileInvalid] = useState(false);
  const [upInvalid, setUpInvalid] = useState<Record<string, boolean>>({});
  const [upSubmitting, setUpSubmitting] = useState(false);

  const evdGetPath = resolvePath(
    openapi.paths,
    '/api/v1/evidence',
    ['/api/v1/evidence/'],
    'GET'
  );

  const enums: EvidenceEnums = useMemo(() => {
    const evdPostPath = resolvePath(
      openapi.paths,
      '/api/v1/evidence',
      ['/api/v1/evidence/'],
      'POST'
    );
    const evdSchema = getEndpointSchema(openapi.spec, 'POST', evdPostPath, [
      'EvidenceCreate',
      'EvidenceCreateInput',
      'EvidenceInput',
      'EvidenceRecordInput',
    ]);
    const props = evdSchema?.properties || {};
    const getSchemaEnums = (
      propName: string,
      fallbackList: string[] | null
    ): string[] | null => {
      const p = props[propName]
        ? resolveSchemaRef(props[propName], openapi.spec) || props[propName]
        : null;
      return p && Array.isArray(p.enum) && p.enum.length
        ? p.enum.map(String)
        : fallbackList;
    };
    return {
      evdPostPath,
      srcTypeOpts:
        getSchemaEnums('source_type', [
          'LABORATORY',
          'USER_SUPPLIED',
          'DATASET',
          'COMPUTATIONAL',
        ]) || [],
      provOpts:
        getSchemaEnums('provenance_classification', [
          'SOURCE_VALUE',
          'DERIVED_VALUE',
          'AI_INTERPRETATION',
        ]) || [],
      catOpts: getSchemaEnums('evidence_category', null),
    };
  }, [openapi.paths, openapi.spec]);

  const loadEvidence = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchEvidenceList(clientConfig);
      setCacheSlice('evidence', list);
      setSelectedEvdId((prev) => {
        if (prev && list.some((e) => e.evidence_id === prev)) return prev;
        return list[0]?.evidence_id || null;
      });
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [clientConfig, setCacheSlice]);

  useEffect(() => {
    void loadEvidence();
  }, [loadEvidence]);

  const list = cache.evidence || [];
  const getSrc = (e: EvidenceRecord): string | null | undefined =>
    e.source_type !== undefined && e.source_type !== null
      ? e.source_type
      : e.source_category;

  const filtered = useMemo(() => {
    const q = qText.trim().toLowerCase();
    return list.filter((e) => {
      const srcVal = getSrc(e);
      const matchSrc = srcFilter === 'ALL' || srcVal === srcFilter;
      const matchProv =
        provFilter === 'ALL' || e.provenance_classification === provFilter;
      const matchQ =
        !q ||
        [
          e.evidence_id,
          e.material_id,
          e.investigation_id,
          e.evidence_category,
          e.measured_quantity,
          e.test_standard || e.standard,
          e.source_name,
          e.specimen_id,
          srcVal,
        ].some((v) => v && String(v).toLowerCase().includes(q));
      return matchSrc && matchProv && matchQ;
    });
  }, [list, qText, srcFilter, provFilter]);

  const sel =
    list.find((e) => e.evidence_id === selectedEvdId) || filtered[0] || null;

  const openRegisterModal = () => {
    setRegForm(buildInitialEvidenceForm());
    setRegInvalid({});
    setRegConfirmPayload(null);
    setRegOpen(true);
  };

  const openUploadModal = () => {
    setUpForm(buildInitialEvidenceForm());
    setUpFile(null);
    setUpFileInvalid(false);
    setUpInvalid({});
    setUpOpen(true);
  };

  const handleRequestRegisterConfirm = () => {
    if (!regForm) return;
    const res = validateEvidenceMetadataForm(regForm);
    setRegInvalid(res.invalidFields);
    if (!res.ok || !res.payload) {
      showToast(res.error || 'Complete required fields.', 'error');
      return;
    }
    setRegConfirmPayload(res.payload);
  };

  const handleConfirmRegisterSubmit = async () => {
    if (!regConfirmPayload) return;
    setRegSubmitting(true);
    try {
      const created = await registerEvidenceRecord(clientConfig, regConfirmPayload);
      setRegConfirmPayload(null);
      setRegOpen(false);
      if (created.evidence_id) setSelectedEvdId(created.evidence_id);
      showToast(
        `Appended evidence record ${created.evidence_id || ''}`.trim(),
        'ok'
      );
      await loadEvidence();
    } catch (err) {
      const apiErr = err as ApiError;
      const msg = apiErr.status
        ? `HTTP ${apiErr.status}: ${apiErr.message || 'Failed'}`
        : apiErr.message || 'Failed to register evidence.';
      showToast(msg, 'error');
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleUploadSubmit = async () => {
    if (!upForm) return;
    if (!upFile) {
      setUpFileInvalid(true);
      showToast('Select a file to upload.', 'error');
      return;
    }
    setUpFileInvalid(false);
    if (upFile.size > 25 * 1024 * 1024) {
      showToast('Selected file exceeds 25 MB client limit.', 'error');
      return;
    }
    const metaRes = validateEvidenceMetadataForm(upForm);
    setUpInvalid(metaRes.invalidFields);
    if (!metaRes.ok || !metaRes.payload) {
      showToast(metaRes.error || 'Complete required metadata fields.', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('metadata', JSON.stringify(metaRes.payload));
    fd.append('file', upFile);

    setUpSubmitting(true);
    try {
      const created = await uploadEvidenceArtifact(clientConfig, fd);
      setUpOpen(false);
      if (created.evidence_id) setSelectedEvdId(created.evidence_id);
      showToast(
        `Uploaded artifact to ${created.evidence_id || 'registry'}`,
        'ok'
      );
      await loadEvidence();
    } catch (err) {
      const apiErr = err as ApiError;
      const msg = apiErr.status
        ? `HTTP ${apiErr.status}: ${apiErr.message || 'Upload failed'}`
        : apiErr.message || 'Upload failed.';
      showToast(msg, 'error');
    } finally {
      setUpSubmitting(false);
    }
  };

  const handleDownloadFile = async (evd: EvidenceRecord) => {
    try {
      const blob = await downloadEvidenceFileBlob(clientConfig, evd.evidence_id);
      const filename =
        evd.file_metadata?.filename || `${evd.evidence_id}_artifact`;
      downloadFile(filename, blob);
      showToast(`Downloaded ${filename}`, 'ok');
    } catch (err) {
      const apiErr = err as ApiError;
      const msg = apiErr.status
        ? `HTTP ${apiErr.status}: ${apiErr.message || 'Download failed'}`
        : apiErr.message || 'Unable to download evidence file.';
      showToast(msg, 'error');
    }
  };

  const srcVal = sel ? getSrc(sel) : null;
  const uncVal = sel
    ? sel.uncertainty_value !== undefined && sel.uncertainty_value !== null
      ? sel.uncertainty_value
      : sel.uncertainty
    : null;
  const methodVal = sel
    ? sel.measurement_method !== undefined && sel.measurement_method !== null
      ? sel.measurement_method
      : sel.method
    : null;
  const stdVal = sel
    ? sel.test_standard !== undefined && sel.test_standard !== null
      ? sel.test_standard
      : sel.standard
    : null;
  const specVal = sel
    ? sel.specimen_id !== undefined && sel.specimen_id !== null
      ? sel.specimen_id
      : sel.specimen_info
    : null;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Evidence Registry</h1>
          <div className="text-secondary">
            Immutable append-only laboratory, dataset, computational, and user-supplied evidence records. Existing records cannot be modified or deleted.
          </div>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={openUploadModal}
          >
            Upload Evidence File
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={openRegisterModal}
          >
            Register Evidence Record
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton lines={5} />
      ) : error ? (
        <BackendUnavailablePanel
          err={error}
          contextLabel={`Unable to load evidence records from GET ${evdGetPath}.`}
          onRetry={() => void loadEvidence()}
          onNavigate={onNavigate}
        />
      ) : (
        <div className="stack-md">
          <div className="filter-bar">
            <div className="field" style={{ flex: 1, minWidth: '200px' }}>
              <label className="field-label" htmlFor="evd-search">
                Search ID, Material, Category, Quantity
              </label>
              <input
                id="evd-search"
                className="input"
                type="search"
                value={qText}
                placeholder="e.g. EVD-2026, MAT-4340, ASTM E8..."
                onChange={(e) => setQText(e.target.value)}
              />
            </div>
            <div className="field" style={{ minWidth: '160px' }}>
              <label className="field-label" htmlFor="evd-src-filter">
                Source Type
              </label>
              <select
                id="evd-src-filter"
                className="select"
                value={srcFilter}
                onChange={(e) => setSrcFilter(e.target.value)}
              >
                <option value="ALL">All Sources</option>
                <option value="LABORATORY">LABORATORY</option>
                <option value="DATASET">DATASET</option>
                <option value="COMPUTATIONAL">COMPUTATIONAL</option>
                <option value="USER_SUPPLIED">USER_SUPPLIED</option>
              </select>
            </div>
            <div className="field" style={{ minWidth: '170px' }}>
              <label className="field-label" htmlFor="evd-prov-filter">
                Provenance
              </label>
              <select
                id="evd-prov-filter"
                className="select"
                value={provFilter}
                onChange={(e) => setProvFilter(e.target.value)}
              >
                <option value="ALL">All Provenance</option>
                <option value="SOURCE_VALUE">SOURCE_VALUE</option>
                <option value="DERIVED_VALUE">DERIVED_VALUE</option>
                <option value="AI_INTERPRETATION">AI_INTERPRETATION</option>
                <option value="UNAVAILABLE">UNAVAILABLE</option>
              </select>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setQText('');
                setSrcFilter('ALL');
                setProvFilter('ALL');
              }}
            >
              Clear
            </button>
          </div>

          <div className="grid-split-wide">
            <div>
              <DataTable<EvidenceRecord>
                columns={[
                  { label: 'Evidence ID', key: 'evidence_id', mono: true },
                  { label: 'Material', key: 'material_id', mono: true },
                  { label: 'Quantity', key: 'measured_quantity', mono: true },
                  {
                    label: 'Value',
                    render: (r) => <FormattedValue val={r.value} unit={r.unit} />,
                  },
                  {
                    label: 'Source Type',
                    render: (r) => <MonoValue val={getSrc(r)} />,
                  },
                  {
                    label: 'Provenance',
                    render: (r) => (
                      <ProvenanceTag value={r.provenance_classification} />
                    ),
                  },
                ]}
                rows={filtered}
                rowId={(r) => r.evidence_id}
                selectedId={sel ? sel.evidence_id : null}
                onRowClick={(r) => setSelectedEvdId(r.evidence_id)}
                emptyTitle="No matching evidence records"
                emptyText="Clear filters or register a new append-only evidence record."
              />
            </div>

            <div>
              {sel ? (
                <div className="panel stack-md">
                  <div className="panel-header">
                    <div>
                      <div className="mono text-caption">
                        {sel.evidence_id} · Read-Only Append-Only Record
                      </div>
                      <h2 className="h3">
                        {sel.measured_quantity || sel.evidence_category || 'Evidence'}
                      </h2>
                    </div>
                    <ProvenanceTag value={sel.provenance_classification} />
                  </div>

                  <div className="kv-grid">
                    <div className="kv-item">
                      <div className="kv-key">Material ID</div>
                      <div className="kv-val mono">{sel.material_id || 'N/A'}</div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Investigation ID</div>
                      <div className="kv-val mono">
                        {sel.investigation_id || 'N/A'}
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Evidence Category</div>
                      <div className="kv-val mono">
                        {sel.evidence_category || 'N/A'}
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Measured Value</div>
                      <div className="kv-val">
                        <FormattedValue val={sel.value} unit={sel.unit} />
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Uncertainty Value</div>
                      <div className="kv-val">
                        <MonoValue val={uncVal} />
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Source Type</div>
                      <div className="kv-val mono">{srcVal || 'N/A'}</div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Test Standard</div>
                      <div className="kv-val mono">{stdVal || 'N/A'}</div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Specimen ID</div>
                      <div className="kv-val mono">{specVal || 'N/A'}</div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">Observed At</div>
                      <div className="kv-val mono">{fmtDate(sel.observed_at)}</div>
                    </div>
                  </div>

                  <div className="panel-recessed stack-sm" style={{ fontSize: '12px' }}>
                    <div>
                      <strong>Measurement Method:</strong> {methodVal || 'N/A'}
                    </div>
                    <div>
                      <strong>Source Name:</strong>{' '}
                      <span className="mono">{sel.source_name || 'N/A'}</span> ·{' '}
                      <strong>Source Record ID:</strong>{' '}
                      <span className="mono">{sel.source_record_id || 'N/A'}</span>
                    </div>
                    <div>
                      <strong>DOI / URL:</strong>{' '}
                      <span className="mono">{sel.doi_or_url || 'N/A'}</span>
                    </div>
                  </div>

                  {sel.file_metadata ? (
                    <div
                      className="panel-recessed"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ fontSize: '12px' }}>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {sel.file_metadata.filename || 'attached_file'}
                        </div>
                        <div className="text-caption mono">
                          {`${sel.file_metadata.content_type || 'unknown'} · ${
                            sel.file_metadata.size_bytes !== undefined &&
                            sel.file_metadata.size_bytes !== null
                              ? `${sel.file_metadata.size_bytes} bytes`
                              : 'size N/A'
                          }`}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void handleDownloadFile(sel)}
                      >
                        Download File
                      </button>
                    </div>
                  ) : (
                    <div className="text-caption">
                      No file artifact attached to this evidence record.
                    </div>
                  )}

                  <div
                    className="panel-recessed"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      flexWrap: 'wrap',
                      fontSize: '12px',
                    }}
                  >
                    <span className="text-secondary">
                      Read-only immutable record. To correct or supersede it, register a new append-only record.
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={openRegisterModal}
                    >
                      Register a new record
                    </button>
                  </div>
                </div>
              ) : (
                <div className="panel">
                  <EmptyState
                    title="Select an evidence record"
                    description="Choose an entry to inspect specimen metadata, provenance, and attached files."
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={regOpen && !regConfirmPayload}
        title="Register Immutable Evidence Record"
        onClose={() => setRegOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRegOpen(false)}
              disabled={regSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={handleRequestRegisterConfirm}
              disabled={regSubmitting}
            >
              Submit Evidence Record
            </button>
          </>
        }
      >
        {regForm ? (
          <form
            className="stack-md"
            onSubmit={(e) => {
              e.preventDefault();
              handleRequestRegisterConfirm();
            }}
            noValidate
          >
            <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
              Evidence records are <strong>append-only</strong>. Empty optional fields
              are omitted from POST {enums.evdPostPath}.
            </div>
            <EvidenceMetadataFields
              prefix="ne"
              form={regForm}
              enums={enums}
              invalidFields={regInvalid}
              onChange={(key, value) => {
                setRegForm((prev) => (prev ? { ...prev, [key]: value } : prev));
                setRegInvalid((prev) => {
                  if (!prev[key]) return prev;
                  const copy = { ...prev };
                  delete copy[key];
                  return copy;
                });
              }}
            />
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(regConfirmPayload)}
        title="Confirm Permanent Evidence Registration"
        onClose={() => {
          if (!regSubmitting) setRegConfirmPayload(null);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRegConfirmPayload(null)}
              disabled={regSubmitting}
            >
              Go Back
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => void handleConfirmRegisterSubmit()}
              disabled={regSubmitting}
            >
              {regSubmitting ? 'Submitting...' : 'Confirm & Submit'}
            </button>
          </>
        }
      >
        {regConfirmPayload ? (
          <div className="stack-md">
            <div className="notice-box notice-warn" style={{ fontSize: '13px' }}>
              <strong>This record is permanent and cannot be edited or deleted.</strong>
            </div>
            <div className="kv-grid">
              <div className="kv-item">
                <div className="kv-key">material_id</div>
                <div className="kv-val mono">
                  {String(regConfirmPayload.material_id || '')}
                </div>
              </div>
              <div className="kv-item">
                <div className="kv-key">evidence_category</div>
                <div className="kv-val mono">
                  {String(regConfirmPayload.evidence_category || '')}
                </div>
              </div>
              <div className="kv-item">
                <div className="kv-key">measured_quantity</div>
                <div className="kv-val mono">
                  {String(regConfirmPayload.measured_quantity || '')}
                </div>
              </div>
              <div className="kv-item">
                <div className="kv-key">source_type</div>
                <div className="kv-val mono">
                  {String(regConfirmPayload.source_type || '')}
                </div>
              </div>
              <div className="kv-item">
                <div className="kv-key">provenance_classification</div>
                <div className="kv-val mono">
                  {String(regConfirmPayload.provenance_classification || '')}
                </div>
              </div>
              {regConfirmPayload.value !== undefined ? (
                <div className="kv-item">
                  <div className="kv-key">value</div>
                  <div className="kv-val mono">
                    {`${String(regConfirmPayload.value)}${
                      regConfirmPayload.unit ? ` ${String(regConfirmPayload.unit)}` : ''
                    }`}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={upOpen}
        title="Upload Evidence Artifact"
        onClose={() => setUpOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setUpOpen(false)}
              disabled={upSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => void handleUploadSubmit()}
              disabled={upSubmitting}
            >
              Upload Artifact
            </button>
          </>
        }
      >
        {upForm ? (
          <form
            className="stack-md"
            onSubmit={(e) => {
              e.preventDefault();
              void handleUploadSubmit();
            }}
            noValidate
          >
            <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
              Multipart upload sends <code>metadata</code> (JSON string) and{' '}
              <code>file</code>. Supported artifacts: CSV, JSON, TXT, PDF, PNG, TIFF, or
              CTF/ANG EBSD exports (max 25 MB client check).
            </div>
            <div className="field">
              <label className="field-label" htmlFor="up-file">
                Select Artifact File *
              </label>
              <input
                id="up-file"
                className={`input${upFileInvalid ? ' is-invalid' : ''}`}
                type="file"
                accept=".csv,.json,.txt,.pdf,.png,.jpg,.jpeg,.tif,.tiff,.ctf,.ang"
                required
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setUpFile(f);
                  if (f) setUpFileInvalid(false);
                }}
              />
              <div className="field-hint">
                {upFile
                  ? `${upFile.name} (${upFile.size.toLocaleString()} bytes)`
                  : 'No file selected.'}
              </div>
            </div>
            <EvidenceMetadataFields
              prefix="up"
              form={upForm}
              enums={enums}
              invalidFields={upInvalid}
              onChange={(key, value) =>
                setUpForm((prev) => (prev ? { ...prev, [key]: value } : prev))
              }
            />
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
