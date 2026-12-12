import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  getEndpointSchema,
  reconstructMaterialState,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  buildInitialFieldValues,
  DataTable,
  EmptyState,
  ExperimentGPanel,
  FormattedValue,
  LimitationsBox,
  LoadingSkeleton,
  MonoValue,
  ObjOrScalarValue,
  RawResponseDetails,
  RouteEvidenceBadges,
  SchemaFieldControl,
  StatusBadgesList,
  StatusTag,
  StrictMonoValue,
  StrictNumberValue,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  IdentityCandidateRecommendation,
  InvestigationRecommendationItem,
  MaterialStateReconstructionResponse,
  ProcessHistoryRecord,
  SchemaFormField,
} from '@/src/types';
import { hasValue, toLimitationList } from '@/src/utils/formatters';
import {
  extractFieldsFromOpenApiSchema,
  getSelectedMaterialContext,
  mapServerFieldErrors,
  validateSchemaFieldValues,
} from '@/src/utils/validation';

export interface MaterialStatePageProps {
  onNavigate: (route: AppRouteKey) => void;
}

const FALLBACK_FIELDS: SchemaFormField[] = [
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

const KNOWN_EV_KEYS = [
  'chemical_composition',
  'mechanical_properties',
  'microstructure',
  'phase_information',
  'grain_characterization',
  'process_history',
  'damage_condition',
];

export function MaterialStatePage({ onNavigate }: MaterialStatePageProps) {
  const {
    clientConfig,
    openapi,
    selectedMaterialId,
    cache,
    lastReconstruction,
    setLastReconstruction,
    showToast,
  } = useAppState();

  const reconPath = useMemo(
    () =>
      resolvePath(
        openapi.paths,
        '/api/v1/material/state/reconstruct',
        ['/api/v1/material/state/reconstruct/', '/api/v1/material-state/reconstruct'],
        'POST'
      ),
    [openapi.paths]
  );

  const reqSchema = useMemo(
    () =>
      getEndpointSchema(openapi.spec, 'POST', reconPath, [
        'MaterialStateReconstructionInput',
        'MaterialStateReconstructInput',
        'MaterialStateReconstructRequest',
      ]),
    [openapi.spec, reconPath]
  );

  const fields = useMemo(
    () =>
      extractFieldsFromOpenApiSchema(reqSchema, FALLBACK_FIELDS, openapi.spec, {
        initialValues: getSelectedMaterialContext(selectedMaterialId, cache.materials),
      }),
    [reqSchema, openapi.spec, selectedMaterialId, cache.materials]
  );

  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    buildInitialFieldValues(fields)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [clientErrorList, setClientErrorList] = useState<
    Array<{ path: string; msg: string }>
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<ApiError | null>(null);

  useEffect(() => {
    setValues((prev) => buildInitialFieldValues(fields, prev));
  }, [fields]);

  const executeSubmit = useCallback(async () => {
    setApiError(null);
    const check = validateSchemaFieldValues(fields, values, reqSchema, openapi.spec);
    if (!check.valid || !check.payload) {
      setFieldErrors(check.fieldErrors);
      setClientErrorList(check.errors.map((er) => ({ path: er.path, msg: er.msg })));
      return;
    }
    setFieldErrors({});
    setClientErrorList([]);
    setSubmitting(true);
    try {
      const data = await reconstructMaterialState(clientConfig, check.payload);
      setLastReconstruction(data);
      showToast('Material state reconstruction completed.', 'ok');
    } catch (err) {
      const e = err as ApiError;
      setFieldErrors(mapServerFieldErrors(fields, e));
      setApiError(e);
    } finally {
      setSubmitting(false);
    }
  }, [fields, values, reqSchema, openapi.spec, clientConfig, setLastReconstruction, showToast]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeSubmit();
  };

  const renderOutput = (d: MaterialStateReconstructionResponse) => {
    const matObj = d.material || {};
    const matId = matObj.material_id !== undefined ? matObj.material_id : d.material_id;
    const matFamily =
      matObj.material_family !== undefined ? matObj.material_family : d.material_family;

    const idA = d.material_identity_assessment || {};
    const idStatus = idA.status !== undefined ? idA.status : idA.assessment_status;
    const idMeth = idA.methodology || {};
    const idRecs = Array.isArray(idA.recommendations) ? idA.recommendations : [];

    const evSum = d.evidence_summary || {};
    const ev = d.evidence || {};
    const allEvKeys = [
      ...KNOWN_EV_KEYS,
      ...Object.keys(ev).filter((k) => !KNOWN_EV_KEYS.includes(k)),
    ];

    const procBlock = ev.process_history || {};
    const procVal = procBlock.value || {};
    const heatLevel = procVal.heat_level || {};
    const gradeLevel = procVal.grade_level || {};
    const heatLookupStatus =
      procVal.heat_lookup_status ??
      heatLevel.heat_lookup_status ??
      heatLevel.lookup_status ??
      heatLevel.status;
    const gradeLookupStatus =
      procVal.grade_lookup_status ??
      gradeLevel.grade_lookup_status ??
      gradeLevel.lookup_status ??
      gradeLevel.status;
    const heatRecords = Array.isArray(heatLevel.records)
      ? heatLevel.records
      : Array.isArray(procBlock.records)
        ? procBlock.records
        : [];
    const gradeRecords = Array.isArray(gradeLevel.records) ? gradeLevel.records : [];

    const procColumns = [
      { label: 'Heat ID', render: (r: ProcessHistoryRecord) => <MonoValue val={r.heat_id} /> },
      { label: 'Grade ID', render: (r: ProcessHistoryRecord) => <MonoValue val={r.grade_id} /> },
      {
        label: 'Steel family',
        render: (r: ProcessHistoryRecord) => <MonoValue val={r.steel_family} />,
      },
      { label: 'Source', render: (r: ProcessHistoryRecord) => <MonoValue val={r.source} /> },
      {
        label: 'Austenitize T (°C)',
        render: (r: ProcessHistoryRecord) => (
          <FormattedValue val={r.austenitize_T} unit="°C" />
        ),
      },
      {
        label: 'Quench medium',
        render: (r: ProcessHistoryRecord) => <MonoValue val={r.quench_medium} />,
      },
      {
        label: 'Temper T (°C)',
        render: (r: ProcessHistoryRecord) => <FormattedValue val={r.temper_T} unit="°C" />,
      },
      {
        label: 'Process status',
        render: (r: ProcessHistoryRecord) => <MonoValue val={r.process_status} />,
      },
      {
        label: 'Documented route evidence',
        render: (r: ProcessHistoryRecord) => (
          <RouteEvidenceBadges val={r.documented_route_evidence} />
        ),
      },
    ];

    const dmgA = d.damage_condition_assessment || {};
    const inv = d.active_investigation || null;
    const invMeth =
      inv?.methodology && typeof inv.methodology === 'object' ? inv.methodology : {};
    const invRecs = inv && Array.isArray(inv.recommendations) ? inv.recommendations : [];
    const invStatus = inv
      ? inv.status || 'HEURISTIC_RECOMMENDATION_NOT_EXPERIMENTALLY_VALIDATED'
      : null;
    const matExpG = inv?.experiment_g_evidence || d.experiment_g_evidence || null;
    const scope = d.scientific_scope || null;

    const formatJoined = (val: unknown) => {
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
      return <span className="mono">{list.join(', ')}</span>;
    };

    return (
      <div className="stack-md">
        <div className="panel stack-md">
          <div className="panel-header">
            <div>
              <h2 className="h3">Reconstruction Header</h2>
              <div className="text-caption mono">POST /api/v1/material/state/reconstruct</div>
            </div>
            <StatusTag value={d.status} />
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">status</div>
              <div className="kv-val">
                <StrictMonoValue val={d.status} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">engine</div>
              <div className="kv-val">
                <StrictMonoValue val={d.engine} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">engine_version</div>
              <div className="kv-val">
                <StrictMonoValue val={d.engine_version} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">material.material_id</div>
              <div className="kv-val">
                <StrictMonoValue val={matId} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">material.material_family</div>
              <div className="kv-val">
                <StrictMonoValue val={matFamily} />
              </div>
            </div>
          </div>
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Candidate Identity Assessment</h2>
            <StatusTag value={idStatus} />
          </div>
          <div className="notice-box notice-info" style={{ fontSize: '12px' }}>
            <strong>Non-Definitive Identity Notice:</strong> Candidate matches reflect
            composition/evidence proximity rankings only and never represent a definitive
            material identification.
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">assessment.status</div>
              <div className="kv-val">
                <StrictMonoValue val={idStatus} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">methodology.confidence_calibration</div>
              <div className="kv-val">
                <StrictMonoValue val={idMeth.confidence_calibration} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">methodology.definitive_identification</div>
              <div className="kv-val">
                <StrictMonoValue val={idMeth.definitive_identification} />
              </div>
            </div>
          </div>
          <DataTable<IdentityCandidateRecommendation>
            columns={[
              { label: 'Rank', render: (_r, idx) => <StrictNumberValue val={idx + 1} /> },
              { label: 'grade_id', render: (r) => <StrictMonoValue val={r.grade_id} /> },
              { label: 'steel_family', render: (r) => <StrictMonoValue val={r.steel_family} /> },
              { label: 'source', render: (r) => <StrictMonoValue val={r.source} /> },
              {
                label: 'normalized_composition_distance',
                render: (r) => <StrictNumberValue val={r.normalized_composition_distance} />,
              },
              {
                label: 'element_coverage',
                render: (r) => <StrictNumberValue val={r.element_coverage} />,
              },
              { label: 'shared_elements', render: (r) => formatJoined(r.shared_elements) },
              {
                label: 'shared_element_count',
                render: (r) => <StrictNumberValue val={r.shared_element_count} />,
              },
              {
                label: 'query_element_count',
                render: (r) => <StrictNumberValue val={r.query_element_count} />,
              },
              { label: 'match_type', render: (r) => <StrictMonoValue val={r.match_type} /> },
            ]}
            rows={idRecs}
            emptyTitle="No candidate identity recommendations"
            emptyText="material_identity_assessment.recommendations returned zero candidate entries."
          />
          <LimitationsBox label="Candidate Identity Limitations" val={idA.limitations} />
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Evidence Summary</h2>
            <span className="mono text-caption">evidence_summary</span>
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">available_categories</div>
              <div className="kv-val">
                <StrictNumberValue val={evSum.available_categories} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">supported_categories</div>
              <div className="kv-val">
                <StrictNumberValue val={evSum.supported_categories} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">category_coverage_fraction</div>
              <div className="kv-val">
                <StrictNumberValue val={evSum.category_coverage_fraction} />
              </div>
            </div>
          </div>
          <div className="grid-2">
            <div className="panel-recessed stack-sm">
              <div className="text-label">available_category_names</div>
              <StatusBadgesList
                val={evSum.available_category_names}
                clsOverride="prov-SOURCE_VALUE"
              />
            </div>
            <div className="panel-recessed stack-sm">
              <div className="text-label">missing_categories</div>
              <StatusBadgesList
                val={evSum.missing_categories}
                clsOverride="prov-UNAVAILABLE"
              />
            </div>
          </div>
          <div className="panel-recessed text-secondary" style={{ fontSize: '12px' }}>
            <strong>Interpretation:</strong>{' '}
            {hasValue(evSum.interpretation) ? (
              String(evSum.interpretation)
            ) : (
              <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                N/A
              </span>
            )}
          </div>
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Evidence Categories</h2>
            <span className="mono text-caption">{allEvKeys.length} blocks</span>
          </div>
          <div className="grid-2">
            {allEvKeys.map((key) => {
              const blk = ev[key] || {};
              return (
                <div key={key} className="panel-recessed stack-sm">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="mono" style={{ fontWeight: 600, fontSize: '12px' }}>
                      {key}
                    </span>
                    <StatusTag value={blk.status} />
                  </div>
                  <div className="kv-grid">
                    <div className="kv-item">
                      <div className="kv-key">status</div>
                      <div className="kv-val">
                        <StrictMonoValue val={blk.status} />
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">provenance</div>
                      <div className="kv-val">
                        <ObjOrScalarValue val={blk.provenance} />
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">source</div>
                      <div className="kv-val">
                        <ObjOrScalarValue val={blk.source} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Evidence: Process History</h2>
            <StatusTag value={procBlock.status} />
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">heat_lookup_status</div>
              <div className="kv-val">
                <StrictMonoValue val={heatLookupStatus} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">grade_lookup_status</div>
              <div className="kv-val">
                <StrictMonoValue val={gradeLookupStatus} />
              </div>
            </div>
          </div>

          <div className="stack-sm">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <h3 className="h4">Heat-Level Records</h3>
              <span className="mono text-caption">{heatRecords.length} record(s)</span>
            </div>
            <DataTable
              columns={procColumns}
              rows={heatRecords}
              emptyTitle="No heat-level process records"
              emptyText="evidence.process_history.value.heat_level.records returned zero records."
            />
            <LimitationsBox label="Heat-Level Limitations" val={heatLevel.limitations} />
          </div>

          <div className="stack-sm">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <h3 className="h4">Grade-Level Records</h3>
              <span className="mono text-caption">{gradeRecords.length} record(s)</span>
            </div>
            <DataTable
              columns={procColumns}
              rows={gradeRecords}
              emptyTitle="No grade-level process records"
              emptyText="evidence.process_history.value.grade_level.records returned zero records."
            />
            <LimitationsBox label="Grade-Level Limitations" val={gradeLevel.limitations} />
          </div>
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Damage Condition Assessment</h2>
            <StatusTag value={dmgA.status} />
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <div className="kv-key">status</div>
              <div className="kv-val">
                <StrictMonoValue val={dmgA.status} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">evidence_status</div>
              <div className="kv-val">
                <StrictMonoValue val={dmgA.evidence_status} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">observation_count</div>
              <div className="kv-val">
                <StrictNumberValue val={dmgA.observation_count} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">diagnosis_performed</div>
              <div className="kv-val">
                <StrictMonoValue val={dmgA.diagnosis_performed} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">severity_assessed</div>
              <div className="kv-val">
                <StrictMonoValue val={dmgA.severity_assessed} />
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-key">remaining_life_predicted</div>
              <div className="kv-val">
                <StrictMonoValue val={dmgA.remaining_life_predicted} />
              </div>
            </div>
          </div>
          <LimitationsBox label="Damage Assessment Limitations" val={dmgA.limitations} />
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <div>
              <h2 className="h3">Active Investigation &amp; Planned Suggestions</h2>
              {inv && hasValue(inv.investigation_id) ? (
                <div className="mono text-caption">{String(inv.investigation_id)}</div>
              ) : null}
            </div>
            <StatusTag
              value={invStatus || 'HEURISTIC_RECOMMENDATION_NOT_EXPERIMENTALLY_VALIDATED'}
            />
          </div>
          <div className="notice-box notice-warn" style={{ fontSize: '12px' }}>
            <strong>
              Heuristic Planning Boundary (HEURISTIC_RECOMMENDATION_NOT_EXPERIMENTALLY_VALIDATED):
            </strong>{' '}
            Listed items are <strong>planned suggestions</strong> to address evidence gaps,{' '}
            <strong>not completed experiments</strong> or experimentally validated findings.
          </div>
          {inv ? (
            <>
              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">status</div>
                  <div className="kv-val">
                    <StrictMonoValue val={invStatus} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">methodology.scoring</div>
                  <div className="kv-val">
                    <StrictMonoValue val={invMeth.scoring} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">methodology.human_review_required</div>
                  <div className="kv-val">
                    <StrictMonoValue val={invMeth.human_review_required} />
                  </div>
                </div>
              </div>
              <DataTable<InvestigationRecommendationItem>
                columns={[
                  {
                    label: 'recommendation_rank',
                    render: (r) => (
                      <StrictNumberValue
                        val={
                          r.recommendation_rank !== undefined &&
                          r.recommendation_rank !== null
                            ? r.recommendation_rank
                            : r.rank
                        }
                      />
                    ),
                  },
                  { label: 'category', render: (r) => <StrictMonoValue val={r.category} /> },
                  { label: 'method', render: (r) => <StrictMonoValue val={r.method} /> },
                  {
                    label: 'suggested_techniques',
                    render: (r) => (
                      <StatusBadgesList
                        val={r.suggested_techniques}
                        clsOverride="prov-DERIVED_VALUE"
                      />
                    ),
                  },
                  { label: 'score', render: (r) => <StrictNumberValue val={r.score} /> },
                  {
                    label: 'score_type',
                    render: (r) => <StrictMonoValue val={r.score_type} />,
                  },
                  {
                    label: 'evidence_status',
                    render: (r) => <StatusTag value={r.evidence_status} />,
                  },
                  {
                    label: 'reason',
                    render: (r) =>
                      hasValue(r.reason) ? (
                        String(r.reason)
                      ) : (
                        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                          N/A
                        </span>
                      ),
                  },
                ]}
                rows={invRecs}
                emptyTitle="No investigation suggestions"
                emptyText="active_investigation.recommendations returned zero planned suggestions."
              />
              <LimitationsBox label="Investigation Limitations" val={inv.limitations} />
              {matExpG ? (
                <ExperimentGPanel expG={matExpG} onRetry={() => void executeSubmit()} />
              ) : null}
            </>
          ) : matExpG ? (
            <ExperimentGPanel expG={matExpG} onRetry={() => void executeSubmit()} />
          ) : (
            <div className="text-secondary">
              No active_investigation object returned by backend.
            </div>
          )}
        </div>

        <div className="panel stack-md">
          <div className="panel-header">
            <h2 className="h3">Scientific Scope &amp; Top-Level Limitations</h2>
            <span className="mono text-caption">scientific_scope</span>
          </div>
          {scope && Object.keys(scope).length ? (
            <div className="kv-grid">
              {Object.entries(scope).map(([k, v]) => (
                <div key={k} className="kv-item">
                  <div className="kv-key">{k}</div>
                  <div className="kv-val">
                    <StrictMonoValue val={v} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-secondary">No scientific_scope flags returned (N/A).</div>
          )}
          <LimitationsBox label="Top-Level Limitations" val={d.limitations} />
        </div>

        <RawResponseDetails summary="Raw backend response" data={d} />
      </div>
    );
  };

  return (
    <div className="stack-md">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Material State Reconstruction</h1>
          <div className="text-secondary">
            Reconstruct candidate identity, process history, damage condition, and active investigation context via POST /api/v1/material/state/reconstruct.
          </div>
        </div>
      </div>

      <div className="grid-split">
        <form className="panel stack-md" onSubmit={handleSubmit} noValidate>
          <div className="panel-header">
            <h2 className="h3">Reconstruction Query</h2>
            <span
              className={`prov-tag ${
                reqSchema ? 'prov-SOURCE_VALUE' : 'prov-AI_INTERPRETATION'
              }`}
            >
              {reqSchema ? 'OPENAPI SCHEMA' : 'MINIMAL FALLBACK'}
            </span>
          </div>
          {!reqSchema ? (
            <div className="notice-box notice-warn" style={{ fontSize: '12px' }}>
              OpenAPI schema for MaterialStateReconstructionInput was not loaded;
              showing required identifiers only.
            </div>
          ) : null}
          {fields.map((f) => (
            <SchemaFieldControl
              key={f.path}
              prefix="recform"
              field={f}
              value={values[f.path]}
              error={fieldErrors[f.path]}
              onChange={(path, val) => {
                setValues((prev) => ({ ...prev, [path]: val }));
                setFieldErrors((prev) => {
                  if (!prev[path]) return prev;
                  const next = { ...prev };
                  delete next[path];
                  return next;
                });
              }}
            />
          ))}
          <button type="submit" className="btn btn-accent" disabled={submitting}>
            Reconstruct Material State
          </button>
        </form>

        <div className="stack-md">
          {submitting ? (
            <LoadingSkeleton lines={5} />
          ) : clientErrorList.length ? (
            <div className="unavailable-panel" role="alert">
              <div className="status-inline status-err" style={{ fontSize: '14px' }}>
                ✖ Client-side validation blocked submission
              </div>
              <div className="panel-recessed stack-sm" style={{ fontSize: '12px' }}>
                {clientErrorList.map((er, i) => (
                  <div key={`${er.path}-${i}`}>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {er.path}
                    </span>
                    : {er.msg}
                  </div>
                ))}
              </div>
            </div>
          ) : apiError ? (
            <BackendUnavailablePanel
              err={apiError}
              contextLabel="State reconstruction request failed."
              onRetry={() => void executeSubmit()}
              onNavigate={onNavigate}
            />
          ) : lastReconstruction ? (
            renderOutput(lastReconstruction)
          ) : (
            <div className="panel">
              <EmptyState
                title="No reconstruction executed"
                description="Submit material identifiers to reconstruct known state and evidence gaps."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
