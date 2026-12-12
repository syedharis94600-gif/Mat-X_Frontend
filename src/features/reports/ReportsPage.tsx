import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  buildReportMarkdown,
  generateEngineeringReport,
  getEndpointSchema,
  normalizeReportData,
  resolvePath,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  DataTable,
  EmptyState,
  ExperimentGPanel,
  FormattedValue,
  LimitationsBox,
  LoadingSkeleton,
  ObjOrScalarValue,
  RawResponseDetails,
  RouteEvidenceBadges,
  SchemaFieldControl,
  StatusBadgesList,
  StatusTag,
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
  EngineeringReportResponse,
  EvidenceRecord,
  IdentityCandidateRecommendation,
  InvestigationRecommendationItem,
  ProcessHistoryRecord,
} from '@/src/types';
import { downloadFile, fmtDate } from '@/src/utils/formatters';
import {
  extractFieldsFromOpenApiSchema,
  getSelectedMaterialContext,
  mapServerFieldErrors,
  validateSchemaFieldValues,
} from '@/src/utils/validation';

export interface ReportsPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

function getReportFilenameStem(r: EngineeringReportResponse): string {
  const n = normalizeReportData(r);
  const raw = n.materialId || r.report_id || 'matx_report';
  return `matx_report_${String(raw).replace(/[^a-zA-Z0-9_-]+/g, '_')}`;
}

export function ReportsPage({ onNavigate }: ReportsPageProps) {
  const {
    clientConfig,
    openapi,
    selectedMaterialId,
    cache,
    lastReport,
    setLastReport,
    showToast,
  } = useAppState();

  const reportPath = resolvePath(
    openapi.paths,
    '/api/v1/engineering/report',
    ['/api/v1/engineering/report/', '/api/v1/engineering/reports', '/api/v1/reports'],
    'POST'
  );
  const reconPath = resolvePath(
    openapi.paths,
    '/api/v1/material/state/reconstruct',
    ['/api/v1/material/state/reconstruct/'],
    'POST'
  );
  const reqSchema =
    getEndpointSchema(openapi.spec, 'POST', reportPath, [
      'MaterialStateReconstructionInput',
      'EngineeringReportInput',
      'EngineeringReportRequest',
    ]) ||
    getEndpointSchema(openapi.spec, 'POST', reconPath, [
      'MaterialStateReconstructionInput',
      'MaterialStateReconstructInput',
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
  const [printNotice, setPrintNotice] = useState<string | null>(null);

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

  const submitReport = useCallback(async () => {
    setClientErrors([]);
    setError(null);
    const check = validateSchemaFieldValues(fields, values, reqSchema, openapi.spec);
    if (!check.valid || !check.payload) {
      setFieldErrors(check.fieldErrors);
      setClientErrors(check.errors.map((er) => ({ path: er.path, msg: er.msg })));
      return;
    }

    setSubmitting(true);
    try {
      const data = await generateEngineeringReport(clientConfig, check.payload);
      setLastReport(data);
      showToast('Engineering report generated.', 'ok');
    } catch (err) {
      const apiErr = err as ApiError;
      setFieldErrors(mapServerFieldErrors(fields, apiErr));
      setError(apiErr);
    } finally {
      setSubmitting(false);
    }
  }, [clientConfig, fields, openapi.spec, reqSchema, setLastReport, showToast, values]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitReport();
  };

  const norm = useMemo(
    () => (lastReport ? normalizeReportData(lastReport) : null),
    [lastReport]
  );

  const srcRows = norm
    ? Object.entries(norm.cats).map(([catKey, catObj]) => {
        const c = catObj && typeof catObj === 'object' ? catObj : {};
        return {
          category: catKey,
          status: c.status !== undefined ? c.status : null,
          provenance: c.provenance !== undefined ? c.provenance : null,
          source: c.source !== undefined ? c.source : null,
        };
      })
    : [];

  const idStatus = norm
    ? norm.idA.status !== undefined
      ? norm.idA.status
      : norm.idA.assessment_status
    : null;
  const idMeth =
    norm?.idA.methodology && typeof norm.idA.methodology === 'object'
      ? norm.idA.methodology
      : {};
  const idRecs =
    norm && Array.isArray(norm.idA.recommendations) ? norm.idA.recommendations : [];

  const dmgObs =
    norm && Array.isArray(norm.dmgA.observations) ? norm.dmgA.observations : [];
  const obsRows: Record<string, unknown>[] = dmgObs.map((item) =>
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
    render: (row) => <StrictTextValue val={row[k]} />,
  }));

  const invStatus = norm && norm.invRes.status !== undefined ? norm.invRes.status : null;
  const invMeth =
    norm?.invRes.methodology && typeof norm.invRes.methodology === 'object'
      ? (norm.invRes.methodology as Record<string, unknown>)
      : {};
  const invMethRows = Object.entries(invMeth).map(([key, value]) => ({ key, value }));
  const invRecs =
    norm && Array.isArray(norm.invRes.recommendations)
      ? norm.invRes.recommendations
      : [];

  return (
    <div className="stack-lg">
      <div className="page-header no-print">
        <div className="page-header-meta">
          <h1>Engineering Reports</h1>
          <div className="text-secondary">
            Generate structured technical reports from backend material state, evidence, and analysis records via POST /api/v1/engineering/report.
          </div>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!lastReport}
            onClick={() => {
              if (!lastReport) return;
              const filename = `${getReportFilenameStem(lastReport)}.md`;
              downloadFile(
                filename,
                buildReportMarkdown(lastReport),
                'text/markdown;charset=utf-8'
              );
              showToast(`Exported ${filename}`, 'ok');
            }}
          >
            Export Markdown
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!lastReport}
            onClick={() => {
              if (!lastReport) return;
              const filename = `${getReportFilenameStem(lastReport)}.json`;
              downloadFile(
                filename,
                JSON.stringify(lastReport, null, 2),
                'application/json'
              );
              showToast(`Exported ${filename}`, 'ok');
            }}
          >
            Export JSON
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!lastReport}
            onClick={() => {
              if (!lastReport) return;
              setPrintNotice(null);
              const fallbackMsg = 'Open the app in its own tab and press Ctrl+P';
              const inIframe = (() => {
                try {
                  return window.self !== window.top;
                } catch {
                  return true;
                }
              })();
              let beforePrintFired = false;
              const onBeforePrint = () => {
                beforePrintFired = true;
              };
              const startedAt = Date.now();
              try {
                window.addEventListener('beforeprint', onBeforePrint);
                window.print();
              } catch {
                setPrintNotice(fallbackMsg);
                showToast(fallbackMsg, 'info');
                return;
              } finally {
                window.removeEventListener('beforeprint', onBeforePrint);
              }
              if (inIframe && !beforePrintFired && Date.now() - startedAt < 50) {
                setPrintNotice(fallbackMsg);
                showToast(fallbackMsg, 'info');
              }
            }}
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {printNotice ? (
        <div
          className="notice-box notice-info no-print"
          role="status"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <span>{printNotice}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setPrintNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="grid-split">
        <form
          className="panel stack-md no-print"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="panel-header">
            <h2 className="h3">Report Configuration</h2>
            <span
              className={`prov-tag ${reqSchema ? 'prov-SOURCE_VALUE' : 'prov-AI_INTERPRETATION'}`}
            >
              {reqSchema ? 'OPENAPI SCHEMA' : 'MINIMAL FALLBACK'}
            </span>
          </div>
          {fields.map((field) => (
            <SchemaFieldControl
              key={field.path}
              prefix="rptform"
              field={field}
              value={values[field.path]}
              error={fieldErrors[field.path]}
              disabled={submitting}
              onChange={handleFieldChange}
            />
          ))}
          <button type="submit" className="btn btn-accent" disabled={submitting}>
            Generate Engineering Report
          </button>
        </form>

        <div>
          {submitting ? (
            <LoadingSkeleton lines={6} />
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
              contextLabel={`Unable to generate report via POST ${reportPath}.`}
              onRetry={() => void submitReport()}
              onNavigate={onNavigate}
            />
          ) : lastReport && norm ? (
            <article className="report-sheet stack-md">
              {/* 1. Report Header */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: '12px',
                  paddingBottom: '12px',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div className="mono text-caption">
                    {`Schema ${
                      norm.schemaVersion === null ? 'N/A' : String(norm.schemaVersion)
                    } · Generated ${
                      norm.generatedAt === null ? 'N/A' : fmtDate(norm.generatedAt)
                    }`}
                  </div>
                  <h2 className="h2" style={{ marginTop: '4px' }}>
                    {norm.title === null ? 'N/A' : String(norm.title)}
                  </h2>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    alignItems: 'center',
                  }}
                >
                  <StatusTag value={norm.reportStatus} />
                  <span className="prov-tag">
                    {norm.materialId === null ? 'N/A' : String(norm.materialId)}
                  </span>
                </div>
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">material.material_id</div>
                  <div className="kv-val">
                    <StrictMonoValue val={norm.materialId} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">material.material_family</div>
                  <div className="kv-val">
                    <StrictMonoValue val={norm.materialFamily} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">report.report_status</div>
                  <div className="kv-val">
                    <StrictMonoValue val={norm.reportStatus} />
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">report.generated_at</div>
                  <div className="kv-val mono">
                    {norm.generatedAt === null ? (
                      <span style={{ color: 'var(--ink-muted)' }}>N/A</span>
                    ) : (
                      fmtDate(norm.generatedAt)
                    )}
                  </div>
                </div>
                {norm.heatId !== null && norm.heatId !== undefined ? (
                  <div className="kv-item">
                    <div className="kv-key">material.heat_id</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.heatId} />
                    </div>
                  </div>
                ) : null}
                {norm.gradeId !== null && norm.gradeId !== undefined ? (
                  <div className="kv-item">
                    <div className="kv-key">material.grade_id</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.gradeId} />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* 2. Executive Summary */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Executive Summary</h3>
                  {norm.exec.engineering_decision !== null &&
                  norm.exec.engineering_decision !== undefined ? (
                    <StatusTag value={norm.exec.engineering_decision} />
                  ) : null}
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">evidence_categories_available</div>
                    <div className="kv-val">
                      <StrictNumberValue
                        val={norm.exec.evidence_categories_available}
                      />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">evidence_categories_supported</div>
                    <div className="kv-val">
                      <StrictNumberValue
                        val={norm.exec.evidence_categories_supported}
                      />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">coverage_fraction</div>
                    <div className="kv-val">
                      <StrictNumberValue val={norm.exec.coverage_fraction} />
                    </div>
                  </div>
                </div>
                <div className="panel-recessed stack-sm">
                  <div className="text-label">missing_evidence_categories</div>
                  <StatusBadgesList
                    val={norm.exec.missing_evidence_categories}
                    clsOverride="prov-UNAVAILABLE"
                  />
                </div>
                <div
                  className="panel-recessed text-secondary"
                  style={{ fontSize: '12px' }}
                >
                  <div>
                    <strong>Coverage Interpretation:</strong>{' '}
                    <StrictTextValue val={norm.exec.coverage_interpretation} />
                  </div>
                  <div style={{ marginTop: '4px' }}>
                    <strong>Engineering Decision:</strong>{' '}
                    <StrictMonoValue val={norm.exec.engineering_decision} />
                  </div>
                </div>
              </section>

              {/* 3. Source Evidence & Validated Registry */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Source Evidence</h3>
                  <span className="mono text-caption">
                    {srcRows.length} category entries
                  </span>
                </div>
                <DataTable
                  columns={[
                    {
                      label: 'category',
                      render: (row) => <StrictMonoValue val={row.category} />,
                    },
                    {
                      label: 'status',
                      render: (row) => <StatusTag value={row.status} />,
                    },
                    {
                      label: 'provenance',
                      render: (row) => <ObjOrScalarValue val={row.provenance} />,
                    },
                    {
                      label: 'source',
                      render: (row) => <ObjOrScalarValue val={row.source} />,
                    },
                  ]}
                  rows={srcRows}
                  compact
                  emptyTitle="No source evidence categories"
                  emptyText="source_evidence.categories returned zero entries."
                />
                <div
                  className="panel-recessed text-secondary"
                  style={{ fontSize: '12px' }}
                >
                  <strong>Source Evidence Interpretation:</strong>{' '}
                  <StrictTextValue val={norm.srcEv.interpretation} />
                </div>
                <div className="stack-sm" style={{ marginTop: '4px' }}>
                  <div className="text-label">Validated Evidence Registry</div>
                  {Array.isArray(norm.valReg) ? (
                    <DataTable<EvidenceRecord>
                      columns={[
                        {
                          label: 'Evidence ID',
                          render: (x) => <StrictMonoValue val={x.evidence_id} />,
                        },
                        {
                          label: 'Category',
                          render: (x) => (
                            <StrictMonoValue val={x.evidence_category} />
                          ),
                        },
                        {
                          label: 'Quantity',
                          render: (x) => (
                            <StrictMonoValue val={x.measured_quantity} />
                          ),
                        },
                        {
                          label: 'Value',
                          render: (x) => <FormattedValue val={x.value} unit={x.unit} />,
                        },
                        {
                          label: 'Provenance',
                          render: (x) => (
                            <StatusTag value={x.provenance_classification} />
                          ),
                        },
                      ]}
                      rows={norm.valReg}
                      compact
                      emptyTitle="No validated evidence records"
                      emptyText="validated_evidence_registry returned 0 records."
                    />
                  ) : norm.valReg && typeof norm.valReg === 'object' ? (
                    (() => {
                      const regObj = norm.valReg as Record<string, unknown>;
                      const regScalars = Object.entries(regObj).filter(
                        ([, v]) =>
                          !Array.isArray(v) && (typeof v !== 'object' || v === null)
                      );
                      const regArrKey = Object.keys(regObj).find((k) =>
                        Array.isArray(regObj[k])
                      );
                      const regRecords = regArrKey
                        ? (regObj[regArrKey] as Record<string, unknown>[])
                        : null;
                      return (
                        <>
                          {regScalars.length ? (
                            <div className="kv-grid">
                              {regScalars.map(([k, v]) => (
                                <div key={k} className="kv-item">
                                  <div className="kv-key">{k}</div>
                                  <div className="kv-val">
                                    <StrictMonoValue val={v} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}
                          {Array.isArray(regRecords) ? (
                            <DataTable<Record<string, unknown>>
                              columns={[
                                {
                                  label: 'Evidence ID',
                                  render: (x) => (
                                    <StrictMonoValue
                                      val={
                                        x.evidence_id !== undefined
                                          ? x.evidence_id
                                          : x
                                      }
                                    />
                                  ),
                                },
                                {
                                  label: 'Category',
                                  render: (x) => (
                                    <StrictMonoValue val={x.evidence_category} />
                                  ),
                                },
                                {
                                  label: 'Quantity',
                                  render: (x) => (
                                    <StrictMonoValue val={x.measured_quantity} />
                                  ),
                                },
                                {
                                  label: 'Value',
                                  render: (x) =>
                                    x.value !== undefined ? (
                                      <FormattedValue
                                        val={x.value}
                                        unit={x.unit as string | undefined}
                                      />
                                    ) : (
                                      <StrictMonoValue val={null} />
                                    ),
                                },
                                {
                                  label: 'Source',
                                  render: (x) => (
                                    <StrictMonoValue
                                      val={x.source_name || x.source_type}
                                    />
                                  ),
                                },
                                {
                                  label: 'Provenance',
                                  render: (x) => (
                                    <StatusTag value={x.provenance_classification} />
                                  ),
                                },
                              ]}
                              rows={regRecords}
                              compact
                              emptyTitle="No validated evidence records"
                              emptyText="validated_evidence_registry has 0 records."
                            />
                          ) : null}
                        </>
                      );
                    })()
                  ) : (
                    <div className="text-secondary" style={{ fontSize: '12px' }}>
                      validated_evidence_registry:{' '}
                      <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                        N/A
                      </span>
                    </div>
                  )}
                </div>
              </section>

              {/* 4. Process History Records */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Process History Records</h3>
                  <span className="mono text-caption">
                    {norm.procRecords.length} record(s)
                  </span>
                </div>
                <DataTable<ProcessHistoryRecord>
                  columns={[
                    {
                      label: 'Scope',
                      render: (rec) => <StrictMonoValue val={rec.record_scope} />,
                    },
                    {
                      label: 'Heat ID',
                      render: (rec) => <StrictMonoValue val={rec.heat_id} />,
                    },
                    {
                      label: 'Grade ID',
                      render: (rec) => <StrictMonoValue val={rec.grade_id} />,
                    },
                    {
                      label: 'Steel family',
                      render: (rec) => <StrictMonoValue val={rec.steel_family} />,
                    },
                    {
                      label: 'Source',
                      render: (rec) => <StrictMonoValue val={rec.source} />,
                    },
                    {
                      label: 'Austenitize T (°C)',
                      render: (rec) => (
                        <StrictNumberValue val={rec.austenitize_T} unit="°C" />
                      ),
                    },
                    {
                      label: 'Quench medium',
                      render: (rec) => <StrictMonoValue val={rec.quench_medium} />,
                    },
                    {
                      label: 'Temper T (°C)',
                      render: (rec) => (
                        <StrictNumberValue val={rec.temper_T} unit="°C" />
                      ),
                    },
                    {
                      label: 'Process status',
                      render: (rec) => <StrictMonoValue val={rec.process_status} />,
                    },
                    {
                      label: 'Documented route evidence',
                      render: (rec) => (
                        <RouteEvidenceBadges val={rec.documented_route_evidence} />
                      ),
                    },
                  ]}
                  rows={norm.procRecords}
                  compact
                  emptyTitle="No process history records"
                  emptyText="No heat-level or grade-level process records documented in this report."
                />
              </section>

              {/* 5. Identity Candidates */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Material Identity Candidates</h3>
                  <StatusTag value={idStatus} />
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">status</div>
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
                    {
                      label: 'Rank',
                      render: (_row, idx) => <StrictNumberValue val={idx + 1} />,
                    },
                    {
                      label: 'grade_id',
                      render: (row) => <StrictMonoValue val={row.grade_id} />,
                    },
                    {
                      label: 'steel_family',
                      render: (row) => <StrictMonoValue val={row.steel_family} />,
                    },
                    {
                      label: 'source',
                      render: (row) => <StrictMonoValue val={row.source} />,
                    },
                    {
                      label: 'normalized_composition_distance',
                      render: (row) => (
                        <StrictNumberValue
                          val={row.normalized_composition_distance}
                        />
                      ),
                    },
                    {
                      label: 'element_coverage',
                      render: (row) => (
                        <StrictNumberValue val={row.element_coverage} />
                      ),
                    },
                    {
                      label: 'shared_elements',
                      render: (row) => (
                        <StrictTextValue val={row.shared_elements} />
                      ),
                    },
                    {
                      label: 'shared_element_count',
                      render: (row) => (
                        <StrictNumberValue val={row.shared_element_count} />
                      ),
                    },
                    {
                      label: 'query_element_count',
                      render: (row) => (
                        <StrictNumberValue val={row.query_element_count} />
                      ),
                    },
                    {
                      label: 'match_type',
                      render: (row) => <StrictMonoValue val={row.match_type} />,
                    },
                  ]}
                  rows={idRecs}
                  compact
                  emptyTitle="No identity candidates"
                  emptyText="material_identity_assessment.recommendations returned zero candidates."
                />
                <LimitationsBox
                  label="Identity Assessment Limitations"
                  val={norm.idA.limitations}
                />
              </section>

              {/* 6. Damage Condition Assessment */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Damage Condition Assessment</h3>
                  <StatusTag value={norm.dmgA.status} />
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-key">status</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.dmgA.status} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">evidence_status</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.dmgA.evidence_status} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">observation_count</div>
                    <div className="kv-val">
                      <StrictNumberValue val={norm.dmgA.observation_count} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">excluded_record_count</div>
                    <div className="kv-val">
                      <StrictNumberValue val={norm.dmgA.excluded_record_count} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">diagnosis_performed</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.dmgA.diagnosis_performed} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">severity_assessed</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.dmgA.severity_assessed} />
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-key">remaining_life_predicted</div>
                    <div className="kv-val">
                      <StrictMonoValue val={norm.dmgA.remaining_life_predicted} />
                    </div>
                  </div>
                </div>
                {obsRows.length ? (
                  <DataTable<Record<string, unknown>>
                    columns={obsCols}
                    rows={obsRows}
                    compact
                  />
                ) : null}
                <LimitationsBox
                  label="Damage Assessment Limitations"
                  val={norm.dmgA.limitations}
                />
              </section>

              {/* 7. Active Investigation & Experiment G Evidence */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Active Investigation</h3>
                  <StatusTag value={invStatus} />
                </div>
                {invMethRows.length ? (
                  <DataTable
                    columns={[
                      {
                        label: 'Methodology Parameter',
                        render: (row) => <StrictMonoValue val={row.key} />,
                      },
                      {
                        label: 'Value',
                        render: (row) => <StrictTextValue val={row.value} />,
                      },
                    ]}
                    rows={invMethRows}
                    compact
                  />
                ) : (
                  <div className="text-secondary" style={{ fontSize: '12px' }}>
                    Methodology: <span className="mono">N/A</span>
                  </div>
                )}
                <DataTable<InvestigationRecommendationItem>
                  columns={[
                    {
                      label: 'recommendation_rank',
                      render: (row) => (
                        <StrictNumberValue
                          val={
                            row.recommendation_rank !== undefined &&
                            row.recommendation_rank !== null
                              ? row.recommendation_rank
                              : row.rank
                          }
                        />
                      ),
                    },
                    {
                      label: 'category',
                      render: (row) => <StrictMonoValue val={row.category} />,
                    },
                    {
                      label: 'method',
                      render: (row) => <StrictMonoValue val={row.method} />,
                    },
                    {
                      label: 'suggested_techniques',
                      render: (row) => (
                        <StatusBadgesList
                          val={row.suggested_techniques}
                          clsOverride="prov-DERIVED_VALUE"
                        />
                      ),
                    },
                    {
                      label: 'score',
                      render: (row) => <StrictNumberValue val={row.score} />,
                    },
                    {
                      label: 'score_type',
                      render: (row) => <StrictMonoValue val={row.score_type} />,
                    },
                    {
                      label: 'evidence_status',
                      render: (row) => <StatusTag value={row.evidence_status} />,
                    },
                    {
                      label: 'reason',
                      render: (row) => <StrictTextValue val={row.reason} />,
                    },
                  ]}
                  rows={invRecs}
                  compact
                  emptyTitle="No investigation recommendations"
                  emptyText="active_investigation.result.recommendations returned zero recommendations."
                />
                {norm.actInv.interpretation !== null &&
                norm.actInv.interpretation !== undefined ? (
                  <div
                    className="panel-recessed text-secondary"
                    style={{ fontSize: '12px' }}
                  >
                    <strong>Investigation Interpretation:</strong>{' '}
                    <StrictTextValue val={norm.actInv.interpretation} />
                  </div>
                ) : null}
                <LimitationsBox
                  label="Investigation Limitations"
                  val={norm.invRes.limitations}
                />
                <ExperimentGPanel
                  expG={norm.expG}
                  onRetry={() => void submitReport()}
                />
              </section>

              {/* 8. Prediction Results Status */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Prediction Results</h3>
                  {norm.predRes &&
                  typeof norm.predRes === 'object' &&
                  'status' in norm.predRes &&
                  norm.predRes.status !== undefined ? (
                    <StatusTag value={norm.predRes.status} />
                  ) : null}
                </div>
                {norm.predRes &&
                typeof norm.predRes === 'object' &&
                !Array.isArray(norm.predRes) ? (
                  (() => {
                    const entries = Object.entries(norm.predRes);
                    const predScalars = entries.filter(
                      ([, v]) =>
                        !Array.isArray(v) && (typeof v !== 'object' || v === null)
                    );
                    const predSubObjs = entries
                      .filter(
                        ([, v]) => v && typeof v === 'object' && !Array.isArray(v)
                      )
                      .map(([k, v]) => ({
                        model_or_section: k,
                        ...(v as Record<string, unknown>),
                      }));
                    return (
                      <>
                        {predScalars.length ? (
                          <div className="kv-grid">
                            {predScalars.map(([k, v]) => (
                              <div key={k} className="kv-item">
                                <div className="kv-key">{k}</div>
                                <div className="kv-val">
                                  {k === 'status' ? (
                                    <StatusTag value={v} />
                                  ) : (
                                    <StrictMonoValue val={v} />
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {predSubObjs.length ? (
                          <DataTable<Record<string, unknown>>
                            columns={[
                              {
                                label: 'Target',
                                render: (x) => (
                                  <StrictMonoValue val={x.model_or_section} />
                                ),
                              },
                              {
                                label: 'Status',
                                render: (x) => <StatusTag value={x.status} />,
                              },
                              {
                                label: 'Details',
                                render: (x) => (
                                  <ObjOrScalarValue
                                    val={Object.fromEntries(
                                      Object.entries(x).filter(
                                        ([kk]) =>
                                          kk !== 'model_or_section' && kk !== 'status'
                                      )
                                    )}
                                  />
                                ),
                              },
                            ]}
                            rows={predSubObjs}
                            compact
                          />
                        ) : null}
                      </>
                    );
                  })()
                ) : (
                  <div className="kv-grid">
                    <div className="kv-item">
                      <div className="kv-key">status</div>
                      <div className="kv-val">
                        <StrictMonoValue val={norm.predRes} />
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* 9. Scientific Scope Flags */}
              <section className="report-section stack-sm">
                <div className="panel-header" style={{ marginBottom: '4px' }}>
                  <h3 className="h3">Scientific Scope</h3>
                  <span className="mono text-caption">scientific_scope</span>
                </div>
                {norm.scope && Object.keys(norm.scope).length ? (
                  <div className="kv-grid">
                    {Object.entries(norm.scope).map(([k, v]) => (
                      <div key={k} className="kv-item">
                        <div className="kv-key">{k}</div>
                        <div className="kv-val">
                          <StrictMonoValue val={v} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-secondary" style={{ fontSize: '12px' }}>
                    scientific_scope: <span className="mono">N/A</span>
                  </div>
                )}
              </section>

              {/* 10. Top-Level Limitations */}
              <section className="report-section stack-sm">
                <LimitationsBox label="Limitations" val={norm.limitations} />
              </section>

              {/* 11. Engineering Disclaimer */}
              <section className="report-section">
                <div
                  className="notice-box notice-warn"
                  style={{ fontSize: '13px', padding: '14px 16px' }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      marginBottom: '4px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      fontSize: '11px',
                    }}
                  >
                    Engineering Disclaimer
                  </div>
                  <div>
                    <StrictTextValue val={norm.disclaimer} />
                  </div>
                </div>
              </section>

              {/* 12. Collapsible Raw Backend Response */}
              <RawResponseDetails data={lastReport} />
            </article>
          ) : (
            <div className="panel">
              <EmptyState
                title="No report generated"
                description="Submit material state parameters to request a structured engineering report from the backend."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
