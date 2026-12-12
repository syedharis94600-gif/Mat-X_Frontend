import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  assessDamage,
  fetchFatigueResponse,
  getEndpointSchema,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  DatasetNotProvisionedPanel,
  EmptyState,
  FatigueSNChartSvg,
  FormattedValue,
  LimitationsBox,
  LoadingSkeleton,
  MonoValue,
  ProvenanceTag,
  SchemaFieldControl,
  StrictMonoValue,
  StrictNumberValue,
  StrictTextValue,
  buildInitialFieldValues,
} from '@/src/components';
import type { DataTableColumn } from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  FatigueResponsePoint,
  OpenApiSchemaObject,
} from '@/src/types';
import { resolveSchemaRef } from '@/src/utils/validation';
import {
  extractDatasetDetail,
  extractFieldsFromOpenApiSchema,
  getSelectedMaterialContext,
  isDatasetNotProvisionedError,
  mapServerFieldErrors,
  validateSchemaFieldValues,
} from '@/src/utils/validation';

export interface FatigueDamagePageProps {
  onNavigate: (route: AppRouteKey) => void;
}

type FdTab = 'fatigue' | 'damage';

export function FatigueDamagePage({ onNavigate }: FatigueDamagePageProps) {
  const {
    clientConfig,
    openapi,
    selectedMaterialId,
    cache,
    setCacheSlice,
    updateDatasetStatus,
    lastDamage,
    setLastDamage,
    showToast,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<FdTab>('fatigue');

  // Fatigue tab state
  const [fatigueLoading, setFatigueLoading] = useState(true);
  const [fatiguePendingDetail, setFatiguePendingDetail] = useState<string | null>(null);
  const [fatigueError, setFatigueError] = useState<ApiError | null>(null);
  const [matFilter, setMatFilter] = useState('ALL');

  const fatiguePath = resolvePath(
    openapi.paths,
    '/api/v1/fatigue/response',
    ['/api/v1/fatigue/response/', '/api/v1/fatigue-response', '/api/v1/fatigue'],
    'GET'
  );

  const loadFatigue = useCallback(async () => {
    setFatigueLoading(true);
    setFatiguePendingDetail(null);
    setFatigueError(null);
    try {
      const { raw, points } = await fetchFatigueResponse(clientConfig);
      setCacheSlice('fatigue', points);
      if (
        !points.length ||
        String(raw.status || '').toUpperCase() === 'UNAVAILABLE'
      ) {
        const detailText =
          extractDatasetDetail(raw) || 'No fatigue response records returned (0 points).';
        updateDatasetStatus({ fatigue: 'pending', fatigueDetail: detailText });
        setFatiguePendingDetail(detailText);
        return;
      }
      updateDatasetStatus({ fatigue: 'ready', fatigueDetail: '' });
    } catch (err) {
      const apiErr = err as ApiError;
      if (isDatasetNotProvisionedError(apiErr)) {
        const detailText = extractDatasetDetail(apiErr) || apiErr.message;
        updateDatasetStatus({ fatigue: 'pending', fatigueDetail: detailText });
        setFatiguePendingDetail(detailText);
      } else {
        setFatigueError(apiErr);
      }
    } finally {
      setFatigueLoading(false);
    }
  }, [clientConfig, setCacheSlice, updateDatasetStatus]);

  useEffect(() => {
    if (activeTab === 'fatigue') {
      void loadFatigue();
    }
  }, [activeTab, loadFatigue]);

  // Damage assessment tab schema & form state (strictly ONLY {"material_id"})
  const damagePath = resolvePath(
    openapi.paths,
    '/api/v1/damage/assess',
    ['/api/v1/damage/assess/', '/api/v1/damage-assess'],
    'POST'
  );
  const reqSchema = getEndpointSchema(openapi.spec, 'POST', damagePath, [
    'DamageAssessmentInput',
    'DamageAssessInput',
    'DamageAssessmentRequest',
  ]);
  const matProp: OpenApiSchemaObject = reqSchema?.properties?.material_id
    ? resolveSchemaRef(reqSchema.properties.material_id, openapi.spec) || {}
    : {};
  const matOnlySchema: OpenApiSchemaObject = useMemo(
    () => ({
      type: 'object',
      required: ['material_id'],
      properties: {
        material_id: {
          type: 'string',
          description: 'Material identifier under assessment.',
          examples: ['MAT-4340-QT'],
          ...matProp,
        },
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reqSchema]
  );

  const damageFields = useMemo(
    () =>
      extractFieldsFromOpenApiSchema(
        matOnlySchema,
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
        ],
        openapi.spec,
        {
          initialValues: getSelectedMaterialContext(selectedMaterialId, cache.materials),
        }
      ),
    [matOnlySchema, openapi.spec, selectedMaterialId, cache.materials]
  );

  const [dmgValues, setDmgValues] = useState<Record<string, string | boolean>>(() =>
    buildInitialFieldValues(damageFields)
  );
  const [dmgFieldErrors, setDmgFieldErrors] = useState<Record<string, string>>({});
  const [dmgClientErrors, setDmgClientErrors] = useState<Array<{ path: string; msg: string }>>([]);
  const [dmgSubmitting, setDmgSubmitting] = useState(false);
  const [dmgError, setDmgError] = useState<ApiError | null>(null);

  useEffect(() => {
    setDmgValues((prev) => {
      const defaults = buildInitialFieldValues(damageFields);
      const next: Record<string, string | boolean> = { ...defaults };
      Object.keys(defaults).forEach((k) => {
        if (prev[k] !== undefined && prev[k] !== '') {
          next[k] = prev[k];
        }
      });
      return next;
    });
  }, [damageFields]);

  const handleDamageChange = (path: string, val: string | boolean) => {
    setDmgValues((prev) => ({ ...prev, [path]: val }));
    setDmgFieldErrors((prev) => {
      if (!prev[path]) return prev;
      const copy = { ...prev };
      delete copy[path];
      return copy;
    });
  };

  const executeDamageSubmit = useCallback(async () => {
    setDmgClientErrors([]);
    setDmgError(null);
    const check = validateSchemaFieldValues(
      damageFields,
      dmgValues,
      matOnlySchema,
      openapi.spec
    );
    if (!check.valid || !check.payload) {
      setDmgFieldErrors(check.fieldErrors);
      setDmgClientErrors(check.errors.map((er) => ({ path: er.path, msg: er.msg })));
      return;
    }

    const strictPayload = {
      material_id: String(check.payload.material_id || '').trim(),
    };
    setDmgSubmitting(true);
    try {
      const data = await assessDamage(clientConfig, strictPayload);
      setLastDamage(data);
      showToast('Damage assessment completed.', 'ok');
    } catch (err) {
      const apiErr = err as ApiError;
      setDmgFieldErrors(mapServerFieldErrors(damageFields, apiErr));
      setDmgError(apiErr);
    } finally {
      setDmgSubmitting(false);
    }
  }, [damageFields, dmgValues, matOnlySchema, openapi.spec, clientConfig, setLastDamage, showToast]);

  const handleDamageSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void executeDamageSubmit();
  };

  const allPts = cache.fatigue || [];
  const mats = Array.from(
    new Set(allPts.map((p) => p.material_id || p.grade_id).filter(Boolean) as string[])
  );
  const filteredPts =
    matFilter === 'ALL'
      ? allPts
      : allPts.filter((p) => (p.material_id || p.grade_id) === matFilter);

  const badgeText = lastDamage?.status
    ? String(lastDamage.status)
    : lastDamage?.evidence_status
      ? String(lastDamage.evidence_status)
      : 'UNSPECIFIED';
  const badgeUpper = badgeText.toUpperCase();
  const badgeCls =
    badgeUpper.includes('INVENTORY') || badgeUpper.includes('PARTIAL')
      ? 'prov-AI_INTERPRETATION'
      : 'prov-DERIVED_VALUE';

  const obsRaw = Array.isArray(lastDamage?.observations) ? lastDamage.observations : [];
  const obsRows: Record<string, unknown>[] = obsRaw.map((item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? (item as Record<string, unknown>)
      : { observation: item }
  );
  const obsKeys = Array.from(
    obsRows.reduce((set, r) => {
      Object.keys(r).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  );
  const obsCols: DataTableColumn<Record<string, unknown>>[] = obsKeys.map((k) => ({
    label: k,
    mono: true,
    render: (r) => <StrictTextValue val={r[k]} />,
  }));

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Fatigue Response &amp; Damage Assessment</h1>
          <div className="text-secondary">
            Inspect empirical fatigue S-N response records and run damage condition assessments.
          </div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          className="tab-btn"
          role="tab"
          aria-selected={activeTab === 'fatigue'}
          onClick={() => setActiveTab('fatigue')}
        >
          Fatigue Response (GET /api/v1/fatigue/response)
        </button>
        <button
          type="button"
          className="tab-btn"
          role="tab"
          aria-selected={activeTab === 'damage'}
          onClick={() => setActiveTab('damage')}
        >
          Damage Assessment (POST /api/v1/damage/assess)
        </button>
      </div>

      {activeTab === 'fatigue' ? (
        fatigueLoading ? (
          <LoadingSkeleton lines={5} />
        ) : fatiguePendingDetail !== null ? (
          <DatasetNotProvisionedPanel
            sectionLabel="Fatigue S-N Response Dataset"
            endpoint={`GET ${fatiguePath}`}
            detailText={fatiguePendingDetail}
            willShowText="Once the fatigue response dataset is added to the backend, this tab will display the empirical S-N fatigue curve and specimen failure/runout table."
            onRetry={() => void loadFatigue()}
          />
        ) : fatigueError ? (
          <BackendUnavailablePanel
            err={fatigueError}
            contextLabel={`Unable to fetch fatigue response from GET ${fatiguePath}.`}
            onRetry={() => void loadFatigue()}
            onNavigate={onNavigate}
          />
        ) : (
          <div className="stack-lg">
            <div className="filter-bar">
              <div className="field" style={{ minWidth: '220px' }}>
                <label className="field-label" htmlFor="fatigue-mat-filter">
                  Filter by Material / Grade
                </label>
                <select
                  id="fatigue-mat-filter"
                  className="select"
                  value={matFilter}
                  onChange={(e) => setMatFilter(e.target.value)}
                >
                  <option value="ALL">All Materials ({allPts.length} points)</option>
                  {mats.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-caption">
                Hollow circles with arrows indicate right-censored runout specimens.
              </div>
            </div>

            <div className="chart-frame">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '6px',
                  marginBottom: '8px',
                }}
              >
                <h2 className="h4">
                  S-N Fatigue Curve (Backend Returned Measurements Only)
                </h2>
                <span className="text-caption">
                  Hover points for exact (Nf, Sa) coordinates
                </span>
              </div>
              {filteredPts.length ? (
                <FatigueSNChartSvg points={filteredPts} />
              ) : (
                <EmptyState
                  title="No fatigue points"
                  description="No S-N response points available to plot."
                />
              )}
            </div>

            <div className="panel stack-sm">
              <h3 className="h4">Fatigue Response Data Table</h3>
              <DataTable<FatigueResponsePoint>
                columns={[
                  { label: 'Specimen ID', key: 'specimen_id', mono: true },
                  { label: 'Material ID', key: 'material_id', mono: true },
                  {
                    label: 'Stress Ratio (R)',
                    render: (r) => <FormattedValue val={r.r_ratio} precision={2} />,
                  },
                  {
                    label: 'Stress Amplitude',
                    render: (r) => (
                      <FormattedValue
                        val={r.stress_amplitude_mpa}
                        unit="MPa"
                        precision={1}
                      />
                    ),
                  },
                  {
                    label: 'Cycles (Nf)',
                    render: (r) => (
                      <FormattedValue
                        val={r.cycles_to_failure}
                        unit="cycles"
                        precision={0}
                      />
                    ),
                  },
                  {
                    label: 'Runout',
                    render: (r) => (
                      <span className="mono">{r.runout ? 'RUNOUT' : 'FAILED'}</span>
                    ),
                  },
                  {
                    label: 'Provenance',
                    render: (r) => (
                      <ProvenanceTag value={r.provenance_classification} />
                    ),
                  },
                ]}
                rows={filteredPts}
                rowId={(r, i) => r.specimen_id || i}
                emptyTitle="No fatigue response records"
                emptyText="No empirical fatigue S-N records matched the active material filter."
              />
            </div>
          </div>
        )
      ) : (
        <div className="grid-split">
          <form className="panel stack-md" onSubmit={handleDamageSubmit} noValidate>
            <div className="panel-header">
              <h2 className="h3">Damage Assessment</h2>
              <span
                className={`prov-tag ${reqSchema ? 'prov-SOURCE_VALUE' : 'prov-AI_INTERPRETATION'}`}
              >
                {'ONLY {"material_id"}'}
              </span>
            </div>
            {damageFields.map((field) => (
              <SchemaFieldControl
                key={field.path}
                prefix="dmgform"
                field={field}
                value={dmgValues[field.path]}
                error={dmgFieldErrors[field.path]}
                disabled={dmgSubmitting}
                onChange={handleDamageChange}
              />
            ))}
            <button type="submit" className="btn btn-accent" disabled={dmgSubmitting}>
              Assess Damage Condition
            </button>
          </form>

          <div className="panel stack-md">
            {dmgSubmitting ? (
              <LoadingSkeleton lines={4} />
            ) : dmgClientErrors.length > 0 ? (
              <div className="unavailable-panel" role="alert">
                <div className="status-inline status-err" style={{ fontSize: '14px' }}>
                  ✖ Client-side validation blocked submission
                </div>
                <div className="panel-recessed stack-sm" style={{ fontSize: '12px' }}>
                  {dmgClientErrors.map((er, i) => (
                    <div key={`${er.path}-${i}`}>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {er.path}
                      </span>
                      : {er.msg}
                    </div>
                  ))}
                </div>
              </div>
            ) : dmgError ? (
              <BackendUnavailablePanel
                err={dmgError}
                contextLabel="Damage assessment failed."
                onRetry={() => void executeDamageSubmit()}
                onNavigate={onNavigate}
              />
            ) : lastDamage ? (
              <>
                <div className="panel-header">
                  <div>
                    <h2 className="h3">Damage Assessment Result</h2>
                    {lastDamage.material_id ? (
                      <div className="text-caption mono">
                        {String(lastDamage.material_id)}
                      </div>
                    ) : null}
                  </div>
                  <span className={`prov-tag ${badgeCls}`}>{badgeText}</span>
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">status</div>
                    <div className="kv-val">
                      <MonoValue val={lastDamage.status} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">evidence_status</div>
                    <div className="kv-val">
                      <MonoValue val={lastDamage.evidence_status} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">observation_count</div>
                    <div className="kv-val">
                      <StrictNumberValue val={lastDamage.observation_count} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">excluded_record_count</div>
                    <div className="kv-val">
                      <StrictNumberValue val={lastDamage.excluded_record_count} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">diagnosis_performed</div>
                    <div className="kv-val">
                      <StrictMonoValue val={lastDamage.diagnosis_performed} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">severity_assessed</div>
                    <div className="kv-val">
                      <StrictMonoValue val={lastDamage.severity_assessed} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">remaining_life_predicted</div>
                    <div className="kv-val">
                      <StrictMonoValue val={lastDamage.remaining_life_predicted} />
                    </div>
                  </div>
                </div>
                {obsRows.length > 0 ? (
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
                      <h3 className="h4">Observations</h3>
                      <span className="mono text-caption">
                        {obsRows.length} observation(s)
                      </span>
                    </div>
                    <DataTable<Record<string, unknown>>
                      columns={obsCols}
                      rows={obsRows}
                      compact
                    />
                  </div>
                ) : null}
                {lastDamage.limitations ? (
                  <LimitationsBox val={lastDamage.limitations} />
                ) : null}
              </>
            ) : (
              <EmptyState
                title="No damage assessment run"
                description={`Enter material_id and submit to query POST ${damagePath}.`}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
