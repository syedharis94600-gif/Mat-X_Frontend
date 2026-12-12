import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  findOpenApiPathKey,
  getEndpointSchema,
  recommendInvestigation,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  EmptyState,
  ExperimentGPanel,
  LimitationsBox,
  LoadingSkeleton,
  RawResponseDetails,
  SchemaFieldControl,
  StatusBadgesList,
  StatusTag,
  StrictMonoValue,
  StrictNumberValue,
  buildInitialFieldValues,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  InvestigationRecommendationItem,
} from '@/src/types';
import { getStatusBadgeClass, hasValue, safeDisplayValue } from '@/src/utils/formatters';
import {
  extractFieldsFromOpenApiSchema,
  getSelectedMaterialContext,
  mapServerFieldErrors,
  validateSchemaFieldValues,
} from '@/src/utils/validation';

export interface InvestigationsPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

export function InvestigationsPage({ onNavigate }: InvestigationsPageProps) {
  const {
    settings,
    clientConfig,
    openapi,
    selectedMaterialId,
    cache,
    lastInvestigation,
    setLastInvestigation,
    lastInvestigationMeta,
    setLastInvestigationMeta,
    showToast,
  } = useAppState();

  const invPath = resolvePath(
    openapi.paths,
    '/api/v1/investigation/recommend',
    ['/api/v1/investigation/recommend/', '/api/v1/investigations/recommend'],
    'POST'
  );
  const persistPathKey = findOpenApiPathKey(
    openapi.paths,
    '/api/v1/investigation/recommend/persist',
    'POST'
  );
  const canPersist = Boolean(persistPathKey || settings.demoMode);

  const reqSchema = getEndpointSchema(openapi.spec, 'POST', invPath, [
    'InvestigationRecommendInput',
    'InvestigationRecommendationInput',
    'InvestigationRecommendRequest',
  ]);

  const fields = useMemo(
    () =>
      extractFieldsFromOpenApiSchema(
        reqSchema,
        [
          {
            name: 'material_id',
            path: 'material_id',
            label: 'Material ID',
            type: 'string',
            required: true,
            examples: ['MAT-4340-QT'],
            placeholder: 'e.g. MAT-4340-QT',
          },
          {
            name: 'material_family',
            path: 'material_family',
            label: 'Material Family',
            type: 'string',
            required: false,
            examples: ['low_alloy_steel'],
            placeholder: 'Optional e.g. low_alloy_steel',
          },
          {
            name: 'investigation_goal',
            path: 'investigation_goal',
            label: 'Investigation Goal',
            type: 'string',
            required: false,
            isTextarea: true,
            examples: [
              'Verify subsurface fatigue crack initiation mechanism and resolve missing hardness records.',
            ],
          },
        ],
        openapi.spec,
        {
          initialValues: getSelectedMaterialContext(selectedMaterialId, cache.materials),
        }
      ),
    [reqSchema, openapi.spec, selectedMaterialId, cache.materials]
  );

  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    buildInitialFieldValues(fields)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [clientErrors, setClientErrors] = useState<Array<{ path: string; msg: string }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [lastPersistMode, setLastPersistMode] = useState(false);

  useEffect(() => {
    setValues((prev) => {
      const defaults = buildInitialFieldValues(fields);
      const next: Record<string, string | boolean> = { ...defaults };
      Object.keys(defaults).forEach((k) => {
        if (prev[k] !== undefined && prev[k] !== '') {
          next[k] = prev[k];
        }
      });
      return next;
    });
  }, [fields]);

  const handleFieldChange = (path: string, val: string | boolean) => {
    setValues((prev) => ({ ...prev, [path]: val }));
    setFieldErrors((prev) => {
      if (!prev[path]) return prev;
      const copy = { ...prev };
      delete copy[path];
      return copy;
    });
  };

  const submitInvestigation = async (persist: boolean) => {
    setClientErrors([]);
    setError(null);
    setLastPersistMode(persist);

    const check = validateSchemaFieldValues(fields, values, reqSchema, openapi.spec);
    if (!check.valid || !check.payload) {
      setFieldErrors(check.fieldErrors);
      setClientErrors(check.errors.map((er) => ({ path: er.path, msg: er.msg })));
      return;
    }

    setSubmitting(true);
    try {
      const { endpoint, data } = await recommendInvestigation(
        clientConfig,
        check.payload,
        persist
      );
      setLastInvestigation(data);
      setLastInvestigationMeta({
        endpoint,
        isPersisted: persist || endpoint.includes('/persist'),
        submittedPayload: check.payload,
      });
      showToast(
        persist || endpoint.includes('/persist')
          ? 'Investigation recommendations persisted.'
          : 'Investigation recommendations generated.',
        'ok'
      );
    } catch (err) {
      const apiErr = err as ApiError;
      setFieldErrors(mapServerFieldErrors(fields, apiErr));
      setError(apiErr);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitInvestigation(false);
  };

  const d = lastInvestigation;
  const isPersisted = Boolean(
    lastInvestigationMeta?.isPersisted ||
      lastInvestigationMeta?.endpoint?.includes('/persist')
  );
  const evSum = d?.evidence_summary || {};
  const recs = Array.isArray(d?.recommendations) ? d.recommendations : [];

  const suppliedEvidenceKeys = Array.isArray(evSum.available_category_names)
    ? evSum.available_category_names
    : Array.isArray(evSum.existing_categories)
      ? evSum.existing_categories
      : Array.isArray(evSum.provided_category_names)
        ? evSum.provided_category_names
        : Array.isArray(evSum.supplied_categories)
          ? evSum.supplied_categories
          : d?.supplied_evidence && typeof d.supplied_evidence === 'object'
            ? Object.keys(d.supplied_evidence)
            : d?.evidence && typeof d.evidence === 'object'
              ? Object.keys(d.evidence)
              : lastInvestigationMeta?.submittedPayload?.evidence &&
                  typeof lastInvestigationMeta.submittedPayload.evidence === 'object'
                ? Object.keys(
                    lastInvestigationMeta.submittedPayload.evidence as Record<
                      string,
                      unknown
                    >
                  )
                : null;

  const availableCount =
    evSum.available_categories !== undefined && evSum.available_categories !== null
      ? evSum.available_categories
      : Array.isArray(suppliedEvidenceKeys)
        ? suppliedEvidenceKeys.length
        : null;

  const goalText =
    d?.investigation_goal !== undefined ? d.investigation_goal : d?.goal;
  const recCount =
    d?.recommendation_count !== undefined && d.recommendation_count !== null
      ? d.recommendation_count
      : recs.length;

  const methEntries =
    d?.methodology && typeof d.methodology === 'object' && !Array.isArray(d.methodology)
      ? (() => {
          const m = d.methodology as Record<string, unknown>;
          const preferred = [
            'scoring',
            'score_range',
            'interpretation',
            'human_review_required',
            'empirical_context',
          ];
          const ordered = [...preferred.filter((k) => k in m)];
          Object.keys(m).forEach((k) => {
            if (!ordered.includes(k)) ordered.push(k);
          });
          return ordered.map((k) => ({ key: k, val: m[k] }));
        })()
      : null;

  const headerSub =
    [
      hasValue(d?.investigation_id) ? String(d?.investigation_id) : null,
      hasValue(d?.engine) ? String(d?.engine) : null,
      hasValue(d?.engine_version) ? `v${String(d?.engine_version)}` : null,
    ]
      .filter(Boolean)
      .join(' · ') || (isPersisted ? 'PERSISTED' : 'UNPERSISTED');

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Active Investigations</h1>
          <div className="text-secondary">
            Request evidence-gap recommendations across evidence categories via POST /api/v1/investigation/recommend.
          </div>
        </div>
      </div>

      <div className="notice-box notice-warn" style={{ fontSize: '12px' }}>
        <strong>Methodology &amp; Scientific Limitation:</strong> Recommendation ranking is{' '}
        <strong>heuristic and not experimentally validated</strong>. The methodology is{' '}
        <strong>not Shannon information gain</strong>.{' '}
        <strong>Suggestions only. Not completed experiments.</strong>
      </div>

      <div className="grid-split">
        <form className="panel stack-md" onSubmit={handleSubmit} noValidate>
          <div className="panel-header">
            <h2 className="h3">Investigation Scope</h2>
            <span
              className={`prov-tag ${reqSchema ? 'prov-SOURCE_VALUE' : 'prov-AI_INTERPRETATION'}`}
            >
              {reqSchema ? 'OPENAPI SCHEMA' : 'MINIMAL FALLBACK'}
            </span>
          </div>
          {fields.map((field) => (
            <SchemaFieldControl
              key={field.path}
              prefix="invform"
              field={field}
              value={values[field.path]}
              error={fieldErrors[field.path]}
              disabled={submitting}
              onChange={handleFieldChange}
            />
          ))}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-accent" disabled={submitting}>
              Generate Recommendations
            </button>
            {canPersist ? (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submitting}
                onClick={() => void submitInvestigation(true)}
              >
                Recommend &amp; Persist
              </button>
            ) : null}
          </div>
        </form>

        <div className="stack-md">
          {submitting ? (
            <LoadingSkeleton lines={4} />
          ) : clientErrors.length > 0 ? (
            <div className="unavailable-panel" role="alert">
              <div className="status-inline status-err" style={{ fontSize: '14px' }}>
                ✖ Client-side validation blocked submission
              </div>
              <div className="panel-recessed stack-sm" style={{ fontSize: '12px' }}>
                {clientErrors.map((er, i) => (
                  <div key={`${er.path}-${i}`}>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {er.path}
                    </span>
                    : {er.msg}
                  </div>
                ))}
              </div>
            </div>
          ) : error ? (
            <BackendUnavailablePanel
              err={error}
              contextLabel="Investigation recommendation request failed."
              onRetry={() => void submitInvestigation(lastPersistMode)}
              onNavigate={onNavigate}
            />
          ) : d ? (
            <div className="panel stack-md">
              <div className="panel-header">
                <div>
                  <div className="mono text-caption">{headerSub}</div>
                  <h2 className="h3">Investigation Recommendations</h2>
                </div>
                <StatusTag
                  value={
                    hasValue(d.status)
                      ? d.status
                      : 'HEURISTIC_RECOMMENDATION_NOT_EXPERIMENTALLY_VALIDATED'
                  }
                />
              </div>

              <div className="notice-box notice-warn" style={{ fontSize: '12px' }}>
                <strong>Scientific Note:</strong> Suggestions only. Not completed experiments.
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">material_id</div>
                  <div className="kv-val">
                    <StrictMonoValue val={d.material_id} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">material_family</div>
                  <div className="kv-val">
                    <StrictMonoValue val={d.material_family} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">recommendation_count</div>
                  <div className="kv-val">
                    <StrictNumberValue val={recCount} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">investigation_goal</div>
                  <div className="kv-val">
                    {hasValue(goalText) ? (
                      String(goalText)
                    ) : (
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        N/A
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="panel-recessed stack-sm">
                <div className="text-label">Evidence Summary</div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">available_categories</div>
                    <div className="kv-val">
                      <StrictNumberValue val={availableCount} />
                      {Array.isArray(suppliedEvidenceKeys) &&
                      suppliedEvidenceKeys.length ? (
                        <div style={{ marginTop: '6px' }}>
                          <StatusBadgesList
                            val={suppliedEvidenceKeys}
                            clsOverride="prov-SOURCE_VALUE"
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">supported_categories</div>
                    <div className="kv-val">
                      <StrictNumberValue val={evSum.supported_categories} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">evaluated_categories</div>
                    <div className="kv-val">
                      <StrictNumberValue val={evSum.evaluated_categories} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">provided_categories</div>
                    <div className="kv-val">
                      <StrictNumberValue val={evSum.provided_categories} />
                    </div>
                  </div>
                </div>
                <div className="stack-sm" style={{ marginTop: '6px' }}>
                  <div className="kv-key">missing_categories</div>
                  <StatusBadgesList
                    val={evSum.missing_categories}
                    clsOverride="prov-UNAVAILABLE"
                  />
                </div>
              </div>

              <div className="stack-sm">
                <div className="text-label">Methodology</div>
                {methEntries && methEntries.length ? (
                  <div className="table-wrap">
                    <table className="data-table">
                      <tbody>
                        {methEntries.map(({ key, val }) => (
                          <tr key={key}>
                            <th
                              className="mono"
                              style={{
                                width: '210px',
                                textAlign: 'left',
                                verticalAlign: 'top',
                                color: 'var(--ink-secondary)',
                              }}
                            >
                              {key}
                            </th>
                            <td>
                              {!hasValue(val) ? (
                                <span
                                  className="mono"
                                  style={{ color: 'var(--ink-muted)' }}
                                >
                                  N/A
                                </span>
                              ) : key === 'score_range' && Array.isArray(val) ? (
                                <span className="mono tabular">
                                  [{val.map((x) => safeDisplayValue(x)).join(', ')}]
                                </span>
                              ) : typeof val === 'boolean' ? (
                                <span className="mono">{val ? 'true' : 'false'}</span>
                              ) : typeof val === 'object' ? (
                                <pre
                                  className="mono"
                                  style={{
                                    margin: 0,
                                    whiteSpace: 'pre-wrap',
                                    fontSize: '11px',
                                  }}
                                >
                                  {JSON.stringify(val, null, 2)}
                                </pre>
                              ) : (
                                <span>{String(val)}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : hasValue(d.methodology) ? (
                  <div style={{ fontSize: '12px' }}>{String(d.methodology)}</div>
                ) : (
                  <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                    N/A
                  </span>
                )}
              </div>

              <DataTable<InvestigationRecommendationItem>
                columns={[
                  {
                    label: 'recommendation_rank',
                    mono: true,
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
                  {
                    label: 'category',
                    mono: true,
                    render: (r) => (
                      <StrictMonoValue
                        val={
                          r.category !== undefined && r.category !== null
                            ? r.category
                            : r.evidence_category
                        }
                      />
                    ),
                  },
                  {
                    label: 'method',
                    render: (r) => {
                      const m =
                        r.method !== undefined && r.method !== null ? r.method : r.action;
                      return hasValue(m) ? (
                        <>{String(m)}</>
                      ) : (
                        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                          N/A
                        </span>
                      );
                    },
                  },
                  {
                    label: 'suggested_techniques',
                    render: (r) => (
                      <StatusBadgesList
                        val={r.suggested_techniques}
                        clsOverride="prov-DERIVED_VALUE"
                      />
                    ),
                  },
                  {
                    label: 'score',
                    mono: true,
                    render: (r) => <StrictNumberValue val={r.score} />,
                  },
                  {
                    label: 'score_type',
                    mono: true,
                    render: (r) => <StrictMonoValue val={r.score_type} />,
                  },
                  {
                    label: 'evidence_status',
                    render: (r) => {
                      if (isPersisted) {
                        const pStatus = hasValue(r.experiment_status)
                          ? String(r.experiment_status)
                          : hasValue(r.status)
                            ? String(r.status)
                            : 'PLANNED';
                        return (
                          <span className={`prov-tag ${getStatusBadgeClass(pStatus)}`}>
                            {pStatus}
                          </span>
                        );
                      }
                      return <StatusTag value={r.evidence_status} />;
                    },
                  },
                  {
                    label: 'reason',
                    render: (r) => {
                      const txt =
                        r.reason !== undefined && r.reason !== null
                          ? r.reason
                          : r.rationale;
                      return hasValue(txt) ? (
                        <>{String(txt)}</>
                      ) : (
                        <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                          N/A
                        </span>
                      );
                    },
                  },
                ]}
                rows={recs}
                rowId={(r, idx) =>
                  `${r.recommendation_rank ?? r.rank ?? idx}-${r.category || idx}`
                }
                emptyTitle="No recommendations"
                emptyText="Backend returned zero recommendations."
              />

              {d.limitations ? <LimitationsBox val={d.limitations} /> : null}

              {d.experiment_g_evidence &&
              typeof d.experiment_g_evidence === 'object' ? (
                <ExperimentGPanel
                  expG={d.experiment_g_evidence}
                  onRetry={() => void submitInvestigation(isPersisted)}
                />
              ) : null}

              <RawResponseDetails data={d} />
            </div>
          ) : (
            <div className="panel">
              <EmptyState
                title="No recommendations generated"
                description="Specify required parameters to inspect heuristic next-experiment recommendations."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
