import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  assessMaterialCandidates,
  fetchSteelBenchMaterials,
  getEndpointSchema,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  buildInitialFieldValues,
  DataTable,
  EmptyState,
  FormattedValue,
  LoadingSkeleton,
  MonoValue,
  ProvenanceTag,
  RawResponseDetails,
  SchemaFieldControl,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  IdentityCandidateRecommendation,
  IdentityCandidatesResponse,
  SchemaFormField,
  SteelBenchRecord,
} from '@/src/types';
import {
  formatChipScalar,
  formatCompositionDisplay,
  hasValue,
  tryParseObjectValue,
} from '@/src/utils/formatters';
import {
  extractFieldsFromOpenApiSchema,
  getSelectedMaterialContext,
  mapServerFieldErrors,
  validateSchemaFieldValues,
} from '@/src/utils/validation';

export interface MaterialsPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

interface MaterialFiltersState {
  query: string;
  grade_id: string;
  heat_id: string;
  steel_family: string;
  source: string;
  data_tier: string;
}

const INITIAL_FILTERS: MaterialFiltersState = {
  query: '',
  grade_id: '',
  heat_id: '',
  steel_family: '',
  source: '',
  data_tier: '',
};

const IDENTITY_FALLBACK_FIELDS: SchemaFormField[] = [
  {
    name: 'material_id',
    path: 'material_id',
    label: 'Material ID',
    type: 'string',
    required: true,
    examples: ['MAT-4340-QT'],
    description: 'Material identifier or specimen label.',
    placeholder: 'e.g. MAT-4340-QT',
  },
  {
    name: 'material_family',
    path: 'material_family',
    label: 'Material Family',
    type: 'string',
    required: true,
    examples: ['low_alloy_steel'],
    description: 'Material alloy family classification.',
    placeholder: 'e.g. low_alloy_steel',
  },
];

function getSteelRecordKey(r: SteelBenchRecord, idx: number): string {
  return String(r.heat_id || r.material_id || r.grade_id || r.id || `row-${idx}`);
}

export function MaterialsPage({ onNavigate }: MaterialsPageProps) {
  const {
    clientConfig,
    openapi,
    cache,
    setCacheSlice,
    selectedMaterialId,
    setSelectedMaterialId,
    showToast,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<'catalog' | 'identity'>('catalog');
  const [formFilters, setFormFilters] = useState<MaterialFiltersState>(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<MaterialFiltersState>(INITIAL_FILTERS);
  const [limitInput, setLimitInput] = useState('25');
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [scientificNotice, setScientificNotice] = useState<string | Record<string, unknown> | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<ApiError | null>(null);

  const loadCatalog = useCallback(
    async (
      nextFilters: MaterialFiltersState,
      nextLimit: number,
      nextOffset: number
    ) => {
      setLoadingCatalog(true);
      setCatalogError(null);
      try {
        const res = await fetchSteelBenchMaterials(clientConfig, {
          query: nextFilters.query.trim() || undefined,
          grade_id: nextFilters.grade_id.trim() || undefined,
          heat_id: nextFilters.heat_id.trim() || undefined,
          steel_family: nextFilters.steel_family.trim() || undefined,
          source: nextFilters.source.trim() || undefined,
          data_tier: nextFilters.data_tier.trim() || undefined,
          limit: nextLimit,
          offset: nextOffset,
        });
        setCacheSlice('materials', res.records);
        setCacheSlice('materialsTotalMatches', res.totalMatches);
        setTotalCount(res.totalMatches);
        setScientificNotice(res.response.scientific_notice ?? null);
      } catch (err) {
        setCatalogError(err as ApiError);
      } finally {
        setLoadingCatalog(false);
      }
    },
    [clientConfig, setCacheSlice]
  );

  useEffect(() => {
    void loadCatalog(appliedFilters, limit, offset);
  }, [loadCatalog, appliedFilters, limit, offset]);

  const items = useMemo(() => cache.materials || [], [cache.materials]);
  const selected = useMemo(() => {
    if (!selectedMaterialId) return null;
    return items.find((m, idx) => getSteelRecordKey(m, idx) === selectedMaterialId) || null;
  }, [items, selectedMaterialId]);

  const selectedKey = selected
    ? getSteelRecordKey(selected, items.indexOf(selected))
    : null;

  const hasMore =
    totalCount !== null ? offset + items.length < totalCount : items.length >= limit;

  // Identity assessment tab state
  const identityPath = useMemo(
    () =>
      resolvePath(
        openapi.paths,
        '/api/v1/material/identity/candidates',
        [
          '/api/v1/material/identity/candidates/',
          '/api/v1/materials/identity/candidates',
          '/api/v1/material/identity-candidates',
          '/api/v1/materials/identity-candidates',
          '/api/v1/material/identity',
        ],
        'POST'
      ),
    [openapi.paths]
  );

  const identityReqSchema = useMemo(
    () =>
      getEndpointSchema(openapi.spec, 'POST', identityPath, [
        'MaterialIdentityCandidatesInput',
        'IdentityCandidatesInput',
        'MaterialIdentityInput',
        'MaterialStateReconstructionInput',
      ]),
    [openapi.spec, identityPath]
  );

  const identityFields = useMemo(
    () =>
      extractFieldsFromOpenApiSchema(
        identityReqSchema,
        IDENTITY_FALLBACK_FIELDS,
        openapi.spec,
        {
          initialValues: getSelectedMaterialContext(selectedMaterialId, cache.materials),
        }
      ),
    [identityReqSchema, openapi.spec, selectedMaterialId, cache.materials]
  );

  const [idValues, setIdValues] = useState<Record<string, string | boolean>>(() =>
    buildInitialFieldValues(identityFields)
  );
  const [idErrors, setIdErrors] = useState<Record<string, string>>({});
  const [idClientErrorList, setIdClientErrorList] = useState<
    Array<{ path: string; msg: string }>
  >([]);
  const [idSubmitting, setIdSubmitting] = useState(false);
  const [idApiError, setIdApiError] = useState<ApiError | null>(null);
  const [idResult, setIdResult] = useState<IdentityCandidatesResponse | null>(null);
  const [expandedCandidateIdxs, setExpandedCandidateIdxs] = useState<Set<number>>(
    () => new Set()
  );

  useEffect(() => {
    setIdValues((prev) => buildInitialFieldValues(identityFields, prev));
  }, [identityFields]);

  const handleCatalogSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedLim = Number(limitInput);
    const cleanLim =
      Number.isFinite(parsedLim) && parsedLim > 0 ? Math.trunc(parsedLim) : 25;
    setLimit(cleanLim);
    setOffset(0);
    setAppliedFilters({ ...formFilters });
  };

  const handleClearFilters = () => {
    setFormFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setOffset(0);
  };

  const executeIdentitySubmit = useCallback(async () => {
    setIdApiError(null);
    const check = validateSchemaFieldValues(
      identityFields,
      idValues,
      identityReqSchema,
      openapi.spec
    );
    if (!check.valid || !check.payload) {
      setIdErrors(check.fieldErrors);
      setIdClientErrorList(check.errors.map((er) => ({ path: er.path, msg: er.msg })));
      return;
    }
    setIdErrors({});
    setIdClientErrorList([]);
    setIdSubmitting(true);
    setExpandedCandidateIdxs(new Set());
    try {
      const data = await assessMaterialCandidates(clientConfig, check.payload);
      setIdResult(data);
      showToast('Candidate identity assessment completed.', 'ok');
    } catch (err) {
      const apiErr = err as ApiError;
      setIdErrors(mapServerFieldErrors(identityFields, apiErr));
      setIdApiError(apiErr);
    } finally {
      setIdSubmitting(false);
    }
  }, [identityFields, idValues, identityReqSchema, openapi.spec, clientConfig, showToast]);

  const handleIdentitySubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeIdentitySubmit();
  };

  const sortedCandidates = useMemo(() => {
    if (!idResult) return [];
    const rawRecs = Array.isArray(idResult.recommendations)
      ? idResult.recommendations
      : Array.isArray(idResult.material_identity_assessment?.recommendations)
        ? idResult.material_identity_assessment.recommendations
        : null;
    if (!rawRecs) return [];
    return rawRecs.slice().sort((a, b) => {
      const da = Number(a?.normalized_composition_distance);
      const db = Number(b?.normalized_composition_distance);
      const aValid =
        a?.normalized_composition_distance !== null &&
        a?.normalized_composition_distance !== undefined &&
        Number.isFinite(da);
      const bValid =
        b?.normalized_composition_distance !== null &&
        b?.normalized_composition_distance !== undefined &&
        Number.isFinite(db);
      if (aValid && bValid) return da - db;
      if (aValid) return -1;
      if (bValid) return 1;
      return 0;
    });
  }, [idResult]);

  const top10Candidates = useMemo(
    () => sortedCandidates.slice(0, 10),
    [sortedCandidates]
  );

  const catalogColumns = [
    {
      label: 'Heat ID',
      render: (r: SteelBenchRecord) => <MonoValue val={r.heat_id} />,
    },
    {
      label: 'Grade ID',
      render: (r: SteelBenchRecord) => <MonoValue val={r.grade_id} />,
    },
    {
      label: 'Steel Family',
      render: (r: SteelBenchRecord) => <MonoValue val={r.steel_family} />,
    },
    {
      label: 'Source',
      render: (r: SteelBenchRecord) => <MonoValue val={r.source} />,
    },
    {
      label: 'Data Tier',
      render: (r: SteelBenchRecord) => <MonoValue val={r.data_tier} />,
    },
    {
      label: 'Provenance',
      render: (r: SteelBenchRecord) => {
        const prov = tryParseObjectValue(r.source_provenance);
        const cls =
          (prov &&
            ((prov.classification as string | undefined) ||
              (prov.value_classification as string | undefined))) ||
          r.provenance_classification ||
          null;
        return cls ? (
          <ProvenanceTag value={cls} />
        ) : (
          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
            N/A
          </span>
        );
      },
    },
  ];

  const renderMaterialDetail = (m: SteelBenchRecord) => {
    const compObj =
      tryParseObjectValue(m.composition_wt_pct) ||
      tryParseObjectValue(m.chemical_composition);
    const compEntries = compObj ? Object.entries(compObj) : [];
    const procObj = tryParseObjectValue(m.process_history);
    const procEntries = procObj ? Object.entries(procObj) : [];

    const mechRaw =
      m.mechanical_properties !== undefined
        ? m.mechanical_properties
        : m.mechanical_source_values;
    const mechObj = tryParseObjectValue(mechRaw);
    const mechArr = Array.isArray(mechRaw) ? mechRaw : null;

    const provObj =
      tryParseObjectValue(m.source_provenance) || tryParseObjectValue(m.provenance);
    const provEntries = provObj ? Object.entries(provObj) : [];
    const provBadgeCls =
      (provObj &&
        ((provObj.classification as string | undefined) ||
          (provObj.value_classification as string | undefined))) ||
      m.provenance_classification ||
      null;
    const provClsKey =
      provObj && provObj.classification ? 'classification' : 'value_classification';

    const headingId = m.grade_id || m.material_id || m.heat_id || 'Record Detail';
    const subId = [
      m.heat_id ? `heat: ${m.heat_id}` : null,
      m.grade_id ? `grade: ${m.grade_id}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div className="panel stack-md">
        <div className="panel-header">
          <div>
            <div className="mono text-caption">{subId || 'SteelBench record'}</div>
            <h2 className="h3">{String(headingId)}</h2>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('material-state')}
          >
            Reconstruct State
          </button>
        </div>

        <div className="kv-grid">
          <div className="kv-item">
            <div className="kv-key">heat_id</div>
            <div className="kv-val">
              <MonoValue val={m.heat_id} />
            </div>
          </div>
          <div className="kv-item">
            <div className="kv-key">grade_id</div>
            <div className="kv-val">
              <MonoValue val={m.grade_id} />
            </div>
          </div>
          <div className="kv-item">
            <div className="kv-key">steel_family</div>
            <div className="kv-val">
              <MonoValue val={m.steel_family} />
            </div>
          </div>
          <div className="kv-item">
            <div className="kv-key">source</div>
            <div className="kv-val">
              <MonoValue val={m.source} />
            </div>
          </div>
          <div className="kv-item">
            <div className="kv-key">data_tier</div>
            <div className="kv-val">
              <MonoValue val={m.data_tier} />
            </div>
          </div>
          <div className="kv-item">
            <div className="kv-key">{provClsKey}</div>
            <div className="kv-val">
              {provBadgeCls ? (
                <ProvenanceTag value={provBadgeCls} />
              ) : (
                <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                  N/A
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="stack-sm">
          <h3 className="h4">Chemical Composition (wt.%)</h3>
          {compEntries.length ? (
            <div className="kv-grid">
              {compEntries.map(([el, val]) => {
                const formatted = formatCompositionDisplay(val);
                return (
                  <div key={el} className="kv-item">
                    <div className="kv-key">{el}</div>
                    <div className="kv-val">
                      {formatted !== null ? (
                        <>
                          <span className="mono tabular">{formatted}</span>{' '}
                          <span className="text-caption mono">wt.%</span>
                        </>
                      ) : (
                        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                          N/A
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-secondary">
              Chemical composition not documented (N/A).
            </div>
          )}
        </div>

        <div className="stack-sm">
          <h3 className="h4">Process History</h3>
          {procEntries.length ? (
            <div className="kv-grid">
              {procEntries.map(([k, val]) => (
                <div key={k} className="kv-item">
                  <div className="kv-key">{k}</div>
                  <div className="kv-val">
                    {hasValue(val) ? (
                      <span className="mono">{formatChipScalar(val)}</span>
                    ) : (
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        N/A
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-secondary">
              Process history not documented (N/A).
            </div>
          )}
        </div>

        <div className="stack-sm">
          <h3 className="h4">Mechanical Source Values</h3>
          {mechArr && mechArr.length ? (
            <DataTable
              compact
              columns={[
                { label: 'Property', key: 'property', mono: true },
                {
                  label: 'Value',
                  render: (r) => <FormattedValue val={r.value} unit={r.unit} />,
                },
                {
                  label: 'Provenance',
                  render: (r) => (
                    <ProvenanceTag
                      value={r.provenance_classification || provBadgeCls}
                    />
                  ),
                },
              ]}
              rows={mechArr}
              emptyTitle="No mechanical properties"
              emptyText="No mechanical source records documented."
            />
          ) : mechObj && Object.keys(mechObj).length ? (
            <div className="kv-grid">
              {Object.entries(mechObj).map(([k, val]) => (
                <div key={k} className="kv-item">
                  <div className="kv-key">{k}</div>
                  <div className="kv-val">
                    {hasValue(val) ? (
                      <span className="mono">{formatChipScalar(val)}</span>
                    ) : (
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        N/A
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-secondary">
              Mechanical source values not documented (null).
            </div>
          )}
        </div>

        <div className="stack-sm">
          <h3 className="h4">Source Provenance</h3>
          {provEntries.length ? (
            <div className="kv-grid">
              {provEntries.map(([k, val]) => (
                <div key={k} className="kv-item">
                  <div className="kv-key">{k}</div>
                  <div className="kv-val">
                    {k === 'classification' || k === 'value_classification' ? (
                      <ProvenanceTag value={val ? String(val) : null} />
                    ) : hasValue(val) ? (
                      <span className="mono">{formatChipScalar(val)}</span>
                    ) : (
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        N/A
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-secondary">
              Provenance metadata not documented (N/A).
            </div>
          )}
          <RawResponseDetails summary="Raw record JSON" data={m} />
        </div>
      </div>
    );
  };

  const renderIdentityResult = () => {
    if (idSubmitting) return <LoadingSkeleton lines={4} />;
    if (idClientErrorList.length) {
      return (
        <div className="unavailable-panel" role="alert">
          <div className="status-inline status-err" style={{ fontSize: '14px' }}>
            ✖ Client-side validation blocked submission
          </div>
          <div className="panel-recessed stack-sm" style={{ fontSize: '12px' }}>
            {idClientErrorList.map((er, i) => (
              <div key={`${er.path}-${i}`}>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {er.path}
                </span>
                : {er.msg}
              </div>
            ))}
          </div>
        </div>
      );
    }
    if (idApiError) {
      return (
        <BackendUnavailablePanel
          err={idApiError}
          contextLabel="Identity assessment request failed."
          onRetry={() => void executeIdentitySubmit()}
          onNavigate={onNavigate}
        />
      );
    }
    if (!idResult) {
      return (
        <EmptyState
          title="No assessment executed"
          description="Complete required schema fields and submit to inspect backend candidate identity assessment."
        />
      );
    }

    const idAssess = idResult.material_identity_assessment || {};
    const statusBadge =
      idAssess.assessment_status ||
      idAssess.status ||
      idResult.status ||
      'UNKNOWN';
    const isAmbiguous = String(statusBadge).toUpperCase().includes('AMBIGUOUS');
    const top = top10Candidates.length ? top10Candidates[0] : null;

    const fmtDist = (v: unknown): string => {
      if (v === null || v === undefined || v === '') return 'N/A';
      const n = Number(v);
      return Number.isFinite(n) ? n.toFixed(4) : 'N/A';
    };
    const fmtCov = (v: unknown): string => {
      if (v === null || v === undefined || v === '') return 'N/A';
      const n = Number(v);
      return Number.isFinite(n) ? `${Number((n * 100).toFixed(1))}%` : 'N/A';
    };
    const fmtCnt = (v: unknown): string => {
      if (v === null || v === undefined || v === '') return 'N/A';
      const n = Number(v);
      return Number.isFinite(n) ? String(n) : 'N/A';
    };
    const fmtShared = (r: IdentityCandidateRecommendation): string => {
      if (
        r.shared_element_count !== null &&
        r.shared_element_count !== undefined &&
        r.query_element_count !== null &&
        r.query_element_count !== undefined &&
        Number.isFinite(Number(r.shared_element_count)) &&
        Number.isFinite(Number(r.query_element_count))
      ) {
        return `${Number(r.shared_element_count)} of ${Number(r.query_element_count)}`;
      }
      return 'N/A';
    };

    const topIdentity = top && hasValue(top.grade_id) ? String(top.grade_id) : 'N/A';
    const topFamily =
      top && hasValue(top.steel_family) ? String(top.steel_family) : 'N/A';
    const supportingEvidence = top
      ? `Distance ${fmtDist(top.normalized_composition_distance)}, coverage ${fmtCov(
          top.element_coverage
        )}, ${fmtCnt(top.reference_record_count)} reference record(s), source ${
          hasValue(top.source) ? String(top.source) : 'N/A'
        }`
      : 'None';

    const engineName = hasValue(idResult.engine) ? String(idResult.engine) : 'N/A';
    const engineVer = hasValue(idResult.engine_version)
      ? String(idResult.engine_version)
      : 'N/A';
    const refGradeCount = fmtCnt(idResult.reference_grade_count);
    const eligCandCount = fmtCnt(idResult.eligible_candidate_count);
    const limsRaw = idAssess.limitations ?? idResult.limitations;
    const limsText = Array.isArray(limsRaw)
      ? limsRaw.join('; ')
      : limsRaw || 'None specified by backend.';

    return (
      <div className="stack-md">
        <div className="panel-header">
          <div>
            <h2 className="h3">Identity Assessment Result</h2>
            <div className="text-caption mono" style={{ marginTop: '4px' }}>
              Engine: {engineName} · Version: {engineVer} · Reference grades:{' '}
              {refGradeCount} · Eligible candidates: {eligCandCount}
            </div>
          </div>
          <span
            className={`prov-tag ${
              isAmbiguous ? 'prov-AI_INTERPRETATION' : 'prov-DERIVED_VALUE'
            }`}
          >
            {statusBadge}
          </span>
        </div>

        {isAmbiguous ? (
          <div className="notice-box notice-warn">
            <strong>Ambiguous or incomplete identity:</strong> Backend evidence is
            insufficient to confirm a single material grade. Do not treat candidate
            labels as confirmed.
          </div>
        ) : null}

        <div className="kv-grid">
          <div className="kv-item">
            <div className="kv-key">Candidate Identity</div>
            <div className="kv-val mono">{topIdentity}</div>
            <div className="text-caption" style={{ marginTop: '2px' }}>
              Closest chemistry candidate
            </div>
          </div>
          <div className="kv-item">
            <div className="kv-key">Material Family</div>
            <div className="kv-val mono">{topFamily}</div>
          </div>
          <div className="kv-item">
            <div className="kv-key">Supporting Evidence</div>
            <div className="kv-val mono">{supportingEvidence}</div>
          </div>
        </div>

        <div className="stack-sm">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div className="text-caption" style={{ color: 'var(--ink-secondary)' }}>
              Click any candidate row to expand{' '}
              <span className="mono">reference_composition</span>.
            </div>
            <div
              className="text-caption"
              style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}
            >
              Normalized distance is not a probability.
            </div>
          </div>

          <DataTable<IdentityCandidateRecommendation>
            columns={[
              {
                label: 'Rank',
                mono: true,
                render: (_r, idx) => {
                  const isExp = expandedCandidateIdxs.has(idx);
                  return (
                    <span>
                      <span
                        style={{
                          display: 'inline-block',
                          width: '14px',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {isExp ? '▾' : '▸'}
                      </span>
                      {idx + 1}
                    </span>
                  );
                },
              },
              {
                label: 'grade_id',
                mono: true,
                render: (r) => <MonoValue val={r.grade_id} />,
              },
              {
                label: 'steel_family',
                mono: true,
                render: (r) => <MonoValue val={r.steel_family} />,
              },
              {
                label: 'source',
                mono: true,
                render: (r) => <MonoValue val={r.source} />,
              },
              {
                label: 'Normalized Distance',
                mono: true,
                render: (r) => fmtDist(r.normalized_composition_distance),
              },
              {
                label: 'Element Coverage',
                mono: true,
                render: (r) => fmtCov(r.element_coverage),
              },
              {
                label: 'Shared Elements',
                mono: true,
                render: (r) => fmtShared(r),
              },
              {
                label: 'Reference Record Count',
                mono: true,
                render: (r) => fmtCnt(r.reference_record_count),
              },
            ]}
            rows={top10Candidates}
            rowId={(_r, idx) => idx}
            selectedId={null}
            onRowClick={(_r, idx) => {
              setExpandedCandidateIdxs((prev) => {
                const next = new Set(prev);
                if (next.has(idx)) next.delete(idx);
                else next.add(idx);
                return next;
              });
            }}
            isExpanded={(_r, idx) => expandedCandidateIdxs.has(idx)}
            renderExpandedRow={(r, idx) => {
              const refCompEntries =
                r.reference_composition &&
                typeof r.reference_composition === 'object' &&
                !Array.isArray(r.reference_composition)
                  ? Object.entries(r.reference_composition)
                  : [];
              const sharedTitle =
                Array.isArray(r.shared_elements) && r.shared_elements.length
                  ? r.shared_elements.join(', ')
                  : '';
              return (
                <div className="stack-sm">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: 'var(--ink-primary)',
                      }}
                    >
                      Reference Composition (
                      {hasValue(r.grade_id)
                        ? String(r.grade_id)
                        : `Candidate #${idx + 1}`}
                      )
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      {sharedTitle ? (
                        <span className="text-caption mono">
                          shared_elements: {sharedTitle}
                        </span>
                      ) : null}
                      {hasValue(r.match_type) ? (
                        <span className="prov-tag prov-DERIVED_VALUE">
                          {String(r.match_type)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {refCompEntries.length ? (
                    <div
                      className="kv-grid"
                      style={{
                        gridTemplateColumns:
                          'repeat(auto-fill,minmax(130px,1fr))',
                      }}
                    >
                      {refCompEntries.map(([el, val]) => {
                        const formatted = formatCompositionDisplay(val);
                        return (
                          <div key={el} className="kv-item">
                            <div className="kv-key">{el}</div>
                            <div className="kv-val">
                              {val === null || val === undefined ? (
                                <span
                                  className="mono"
                                  style={{ color: 'var(--ink-muted)' }}
                                >
                                  not in reference
                                </span>
                              ) : formatted !== null ? (
                                <>
                                  <span className="mono tabular">
                                    {formatted}
                                  </span>{' '}
                                  <span className="text-caption mono">
                                    wt.%
                                  </span>
                                </>
                              ) : (
                                <span className="mono">{String(val)}</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className="text-secondary"
                      style={{ fontSize: '12px' }}
                    >
                      No reference_composition returned by backend.
                    </div>
                  )}
                </div>
              );
            }}
            emptyTitle="No candidates returned"
            emptyText="Backend returned zero candidate recommendations."
          />
        </div>

        <div className="panel-recessed text-secondary" style={{ fontSize: '12px' }}>
          <strong>Limitations &amp; Uncertainty:</strong> {limsText}
        </div>
      </div>
    );
  };

  return (
    <div className="stack-md">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Materials Workspace</h1>
          <div className="text-secondary">
            Search and filter SteelBench material records (/api/v1/datasets/steelbench/records), inspect composition, process history, mechanical source values, and provenance, or assess candidate identity.
          </div>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (activeTab === 'catalog') {
                void loadCatalog(appliedFilters, limit, offset);
              }
            }}
          >
            Refresh Materials
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          className="tab-btn"
          role="tab"
          aria-selected={activeTab === 'catalog'}
          onClick={() => setActiveTab('catalog')}
        >
          Material Records
        </button>
        <button
          type="button"
          className="tab-btn"
          role="tab"
          aria-selected={activeTab === 'identity'}
          onClick={() => setActiveTab('identity')}
        >
          Material Identity Assessment
        </button>
      </div>

      {activeTab === 'catalog' ? (
        <div className="stack-md">
          <form
            className="filter-bar"
            style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}
            onSubmit={handleCatalogSubmit}
            noValidate
          >
            <div className="field" style={{ flex: 1.4, minWidth: '190px' }}>
              <label className="field-label" htmlFor="mat-f-query">
                Search (query)
              </label>
              <input
                id="mat-f-query"
                className="input input-mono"
                type="search"
                value={formFilters.query}
                onChange={(e) =>
                  setFormFilters((f) => ({ ...f, query: e.target.value }))
                }
                placeholder="e.g. EMK0007, 4340, water..."
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: '130px' }}>
              <label className="field-label" htmlFor="mat-f-grade">
                grade_id
              </label>
              <input
                id="mat-f-grade"
                className="input input-mono"
                type="text"
                value={formFilters.grade_id}
                onChange={(e) =>
                  setFormFilters((f) => ({ ...f, grade_id: e.target.value }))
                }
                placeholder="e.g. GR-4340"
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: '130px' }}>
              <label className="field-label" htmlFor="mat-f-heat">
                heat_id
              </label>
              <input
                id="mat-f-heat"
                className="input input-mono"
                type="text"
                value={formFilters.heat_id}
                onChange={(e) =>
                  setFormFilters((f) => ({ ...f, heat_id: e.target.value }))
                }
                placeholder="e.g. HT-2026-014"
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: '140px' }}>
              <label className="field-label" htmlFor="mat-f-family">
                steel_family
              </label>
              <input
                id="mat-f-family"
                className="input input-mono"
                type="text"
                value={formFilters.steel_family}
                onChange={(e) =>
                  setFormFilters((f) => ({ ...f, steel_family: e.target.value }))
                }
                placeholder="e.g. low_alloy_steel"
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: '120px' }}>
              <label className="field-label" htmlFor="mat-f-source">
                source
              </label>
              <input
                id="mat-f-source"
                className="input input-mono"
                type="text"
                value={formFilters.source}
                onChange={(e) =>
                  setFormFilters((f) => ({ ...f, source: e.target.value }))
                }
                placeholder="e.g. SteelBench_v1"
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: '130px' }}>
              <label className="field-label" htmlFor="mat-f-tier">
                data_tier
              </label>
              <input
                id="mat-f-tier"
                className="input input-mono"
                type="text"
                value={formFilters.data_tier}
                onChange={(e) =>
                  setFormFilters((f) => ({ ...f, data_tier: e.target.value }))
                }
                placeholder="e.g. TIER_1"
              />
            </div>
            <div className="field" style={{ width: '92px' }}>
              <label className="field-label" htmlFor="mat-f-limit">
                limit
              </label>
              <input
                id="mat-f-limit"
                className="input input-mono"
                type="number"
                min={1}
                max={200}
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-accent">
              Search
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClearFilters}
            >
              Clear
            </button>
          </form>

          {loadingCatalog ? (
            <LoadingSkeleton lines={5} />
          ) : catalogError ? (
            <BackendUnavailablePanel
              err={catalogError}
              contextLabel="Unable to fetch SteelBench material records from GET /api/v1/datasets/steelbench/records."
              onRetry={() => void loadCatalog(appliedFilters, limit, offset)}
              onNavigate={onNavigate}
            />
          ) : (
            <>
              {scientificNotice ? (
                <div
                  className="notice-box notice-info"
                  style={{ fontSize: '12px' }}
                >
                  <strong>Scientific Notice:</strong>{' '}
                  {typeof scientificNotice === 'object'
                    ? JSON.stringify(scientificNotice)
                    : String(scientificNotice)}
                </div>
              ) : null}
              <div className="grid-split-wide">
                <div className="stack-sm">
                  <DataTable
                    columns={catalogColumns}
                    rows={items}
                    rowId={(r, idx) => getSteelRecordKey(r, idx)}
                    selectedId={selectedKey}
                    onRowClick={(r, idx) =>
                      setSelectedMaterialId(getSteelRecordKey(r, idx))
                    }
                    emptyTitle="No matching SteelBench material records"
                    emptyText="Adjust or clear active filters to inspect SteelBench records."
                  />
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: '10px',
                      fontSize: '12px',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <span className="text-secondary mono">
                      Showing {items.length ? offset + 1 : 0}–
                      {offset + items.length}
                      {totalCount !== null ? ` of ${totalCount}` : ''} · limit{' '}
                      {limit}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={offset <= 0}
                        onClick={() =>
                          setOffset((prev) => Math.max(0, prev - limit))
                        }
                      >
                        ← Prev
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!hasMore}
                        onClick={() => setOffset((prev) => prev + limit)}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                </div>
                <div>
                  {selected ? (
                    renderMaterialDetail(selected)
                  ) : (
                    <div className="panel">
                      <EmptyState
                        title="Select a material"
                        description="Click a SteelBench record row to inspect composition, process history, mechanical source values, and provenance."
                      />
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="grid-split">
          <form
            className="panel stack-md"
            onSubmit={handleIdentitySubmit}
            noValidate
          >
            <div className="panel-header">
              <h2 className="h3">Candidate Assessment Inputs</h2>
              <span
                className={`prov-tag ${
                  identityReqSchema
                    ? 'prov-SOURCE_VALUE'
                    : 'prov-AI_INTERPRETATION'
                }`}
              >
                {identityReqSchema ? 'OPENAPI SCHEMA' : 'MINIMAL FALLBACK'}
              </span>
            </div>
            <div className="text-caption mono">POST {identityPath}</div>
            {identityFields.map((f) => (
              <SchemaFieldControl
                key={f.path}
                prefix="idform"
                field={f}
                value={idValues[f.path]}
                error={idErrors[f.path]}
                onChange={(path, val) => {
                  setIdValues((prev) => ({ ...prev, [path]: val }));
                  setIdErrors((prev) => {
                    if (!prev[path]) return prev;
                    const next = { ...prev };
                    delete next[path];
                    return next;
                  });
                }}
              />
            ))}
            <button type="submit" className="btn btn-accent">
              Assess Candidate Identity
            </button>
          </form>

          <div className="panel">{renderIdentityResult()}</div>
        </div>
      )}
    </div>
  );
}
