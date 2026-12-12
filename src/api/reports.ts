import { apiRequest, resolvePath, type ApiClientConfig } from './client';
import type {
  DamageAssessmentResponse,
  EngineeringReportActiveInvestigation,
  EngineeringReportExecutiveSummary,
  EngineeringReportResponse,
  EvidenceCategoryBlock,
  ExperimentGEvidence,
  InvestigationRecommendationResult,
  MaterialIdentityAssessment,
  NormalizedEngineeringReport,
  ProcessHistoryRecord,
  ProcessHistoryScopeBucket,
} from '@/src/types';
import { safeDisplayValue } from '@/src/utils/formatters';

export async function generateEngineeringReport(
  config: ApiClientConfig,
  payload: Record<string, unknown>
): Promise<EngineeringReportResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/engineering/report',
    ['/api/v1/engineering/report/', '/api/v1/engineering/reports', '/api/v1/reports'],
    'POST'
  );
  return apiRequest<EngineeringReportResponse>('POST', path, config, {
    body: payload,
  });
}

export function normalizeReportData(
  r: EngineeringReportResponse | null | undefined
): NormalizedEngineeringReport {
  const rep = r?.report && typeof r.report === 'object' ? r.report : {};
  const mat = r?.material && typeof r.material === 'object' ? r.material : {};
  const exec: EngineeringReportExecutiveSummary =
    r?.executive_summary && typeof r.executive_summary === 'object'
      ? r.executive_summary
      : {};
  const srcEv =
    r?.source_evidence && typeof r.source_evidence === 'object'
      ? r.source_evidence
      : {};
  const cats: Record<string, EvidenceCategoryBlock> =
    srcEv.categories &&
    typeof srcEv.categories === 'object' &&
    !Array.isArray(srcEv.categories)
      ? srcEv.categories
      : {};
  const valReg =
    r?.validated_evidence_registry !== undefined
      ? r.validated_evidence_registry
      : null;
  const idA: MaterialIdentityAssessment =
    r?.material_identity_assessment &&
    typeof r.material_identity_assessment === 'object'
      ? r.material_identity_assessment
      : {};
  const dmgA: DamageAssessmentResponse =
    r?.damage_condition_assessment &&
    typeof r.damage_condition_assessment === 'object'
      ? r.damage_condition_assessment
      : {};
  const actInv: EngineeringReportActiveInvestigation =
    r?.active_investigation && typeof r.active_investigation === 'object'
      ? r.active_investigation
      : {};
  const invRes: InvestigationRecommendationResult =
    actInv.result && typeof actInv.result === 'object'
      ? actInv.result
      : (actInv as unknown as InvestigationRecommendationResult);
  const expG: ExperimentGEvidence =
    actInv.experiment_g_evidence &&
    typeof actInv.experiment_g_evidence === 'object'
      ? actInv.experiment_g_evidence
      : {};
  const predRes =
    r?.prediction_results !== undefined ? r.prediction_results : null;
  const scope =
    r?.scientific_scope &&
    typeof r.scientific_scope === 'object' &&
    !Array.isArray(r.scientific_scope)
      ? r.scientific_scope
      : null;

  const procCat =
    cats.process_history && typeof cats.process_history === 'object'
      ? cats.process_history
      : r?.process_history &&
          typeof r.process_history === 'object' &&
          !Array.isArray(r.process_history)
        ? (r.process_history as unknown as EvidenceCategoryBlock)
        : null;

  const procVal =
    procCat?.value && typeof procCat.value === 'object'
      ? procCat.value
      : (procCat as unknown as Record<string, unknown>) || {};
  const heatLevel = (procVal as { heat_level?: ProcessHistoryScopeBucket })
    .heat_level;
  const gradeLevel = (procVal as { grade_level?: ProcessHistoryScopeBucket })
    .grade_level;

  const procRecords: ProcessHistoryRecord[] = [];
  if (Array.isArray(heatLevel?.records)) {
    heatLevel.records.forEach((rec) =>
      procRecords.push({ ...rec, record_scope: 'heat_level' })
    );
  }
  if (Array.isArray(gradeLevel?.records)) {
    gradeLevel.records.forEach((rec) =>
      procRecords.push({ ...rec, record_scope: 'grade_level' })
    );
  }
  if (!procRecords.length && Array.isArray((procVal as { records?: ProcessHistoryRecord[] }).records)) {
    (procVal as { records: ProcessHistoryRecord[] }).records.forEach((rec) =>
      procRecords.push({ ...rec, record_scope: 'documented' })
    );
  }
  if (!procRecords.length && Array.isArray(procCat?.records)) {
    procCat.records.forEach((rec) =>
      procRecords.push({ ...rec, record_scope: 'documented' })
    );
  }
  if (!procRecords.length && Array.isArray(r?.process_history)) {
    r.process_history.forEach((rec) =>
      procRecords.push({ ...rec, record_scope: 'documented' })
    );
  }

  return {
    title: rep.title !== undefined ? rep.title : r?.title !== undefined ? r.title : null,
    schemaVersion:
      rep.report_schema_version !== undefined
        ? rep.report_schema_version
        : r?.report_schema_version !== undefined
          ? r.report_schema_version
          : null,
    generatedAt:
      rep.generated_at !== undefined
        ? rep.generated_at
        : r?.generated_at !== undefined
          ? r.generated_at
          : null,
    reportStatus:
      rep.report_status !== undefined
        ? rep.report_status
        : r?.report_status !== undefined
          ? r.report_status
          : null,
    materialId:
      mat.material_id !== undefined
        ? mat.material_id
        : r?.material_id !== undefined
          ? r.material_id
          : null,
    materialFamily:
      mat.material_family !== undefined
        ? mat.material_family
        : r?.material_family !== undefined
          ? r.material_family
          : null,
    heatId:
      mat.heat_id !== undefined ? mat.heat_id : r?.heat_id !== undefined ? r.heat_id : null,
    gradeId:
      mat.grade_id !== undefined
        ? mat.grade_id
        : r?.grade_id !== undefined
          ? r.grade_id
          : null,
    exec,
    srcEv,
    cats,
    valReg,
    procRecords,
    idA,
    dmgA,
    actInv,
    invRes,
    expG,
    predRes,
    scope,
    limitations: r?.limitations ?? null,
    disclaimer: r?.engineering_disclaimer ?? null,
  };
}

export function buildReportMarkdown(r: EngineeringReportResponse): string {
  const n = normalizeReportData(r);
  const isNullish = (v: unknown): boolean => v === null || v === undefined;
  const mdVal = (v: unknown): string => {
    if (isNullish(v)) return 'N/A';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (v === '') return '—';
    if (Array.isArray(v)) {
      return v.length ? v.map((x) => safeDisplayValue(x)).join(', ') : 'None';
    }
    if (typeof v === 'object') {
      const pairs = Object.entries(v as Record<string, unknown>)
        .filter(([, vv]) => !isNullish(vv) && vv !== '')
        .map(([kk, vv]) => `${kk}: ${safeDisplayValue(vv)}`);
      return pairs.length ? pairs.join('; ') : '—';
    }
    return String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  };
  const mdList = (val: unknown): string[] => {
    if (isNullish(val)) return ['- N/A'];
    if (Array.isArray(val)) return val.length ? val.map((x) => `- ${String(x)}`) : ['- None'];
    return [`- ${String(val)}`];
  };

  const lines: string[] = [
    `# ${mdVal(n.title)}`,
    '',
    `- **Report Schema Version:** ${mdVal(n.schemaVersion)}`,
    `- **Generated At:** ${mdVal(n.generatedAt)}`,
    `- **Report Status:** ${mdVal(n.reportStatus)}`,
    `- **Material ID:** ${mdVal(n.materialId)}`,
    `- **Material Family:** ${mdVal(n.materialFamily)}`,
    '',
    '## Executive Summary',
    '',
    `- **Categories Available:** ${mdVal(n.exec.evidence_categories_available)}`,
    `- **Categories Supported:** ${mdVal(n.exec.evidence_categories_supported)}`,
    `- **Coverage Fraction:** ${mdVal(n.exec.coverage_fraction)}`,
    `- **Missing Evidence Categories:** ${mdVal(n.exec.missing_evidence_categories)}`,
    `- **Coverage Interpretation:** ${mdVal(n.exec.coverage_interpretation)}`,
    `- **Engineering Decision:** ${mdVal(n.exec.engineering_decision)}`,
    '',
    '## Source Evidence',
    '',
  ];

  const catEntries = Object.entries(n.cats);
  if (catEntries.length) {
    lines.push('| Category | Status | Provenance | Source |');
    lines.push('| --- | --- | --- | --- |');
    catEntries.forEach(([catKey, catObj]) => {
      const c = catObj && typeof catObj === 'object' ? catObj : {};
      lines.push(
        `| ${mdVal(catKey)} | ${mdVal(c.status)} | ${mdVal(c.provenance)} | ${mdVal(c.source)} |`
      );
    });
  } else {
    lines.push('No source evidence categories returned.');
  }
  lines.push('', `- **Interpretation:** ${mdVal(n.srcEv.interpretation)}`, '');

  lines.push('## Process History Records', '');
  if (n.procRecords.length) {
    lines.push(
      '| Scope | Heat ID | Grade ID | Steel Family | Source | Austenitize T (°C) | Quench Medium | Temper T (°C) | Process Status |'
    );
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    n.procRecords.forEach((rec) => {
      lines.push(
        `| ${[
          mdVal(rec.record_scope),
          mdVal(rec.heat_id),
          mdVal(rec.grade_id),
          mdVal(rec.steel_family),
          mdVal(rec.source),
          mdVal(rec.austenitize_T),
          mdVal(rec.quench_medium),
          mdVal(rec.temper_T),
          mdVal(rec.process_status),
        ].join(' | ')} |`
      );
    });
  } else {
    lines.push('No process history records documented.');
  }
  lines.push('');

  lines.push('## Material Identity Candidates', '');
  lines.push(
    `- **Status:** ${mdVal(
      n.idA.status !== undefined ? n.idA.status : n.idA.assessment_status
    )}`
  );
  const idRecs = Array.isArray(n.idA.recommendations) ? n.idA.recommendations : [];
  if (idRecs.length) {
    lines.push(
      '',
      '| Rank | Grade ID | Steel Family | Source | Norm. Distance | Coverage | Shared Elements | Match Type |'
    );
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
    idRecs.forEach((rec, idx) => {
      lines.push(
        `| ${[
          idx + 1,
          mdVal(rec.grade_id),
          mdVal(rec.steel_family),
          mdVal(rec.source),
          mdVal(rec.normalized_composition_distance),
          mdVal(rec.element_coverage),
          mdVal(rec.shared_elements),
          mdVal(rec.match_type),
        ].join(' | ')} |`
      );
    });
  } else {
    lines.push('No identity candidate recommendations.');
  }
  lines.push('', '### Identity Limitations', ...mdList(n.idA.limitations), '');

  lines.push('## Damage Condition Assessment', '');
  lines.push(`- **Status:** ${mdVal(n.dmgA.status)}`);
  lines.push(`- **Evidence Status:** ${mdVal(n.dmgA.evidence_status)}`);
  lines.push(`- **Observation Count:** ${mdVal(n.dmgA.observation_count)}`);
  lines.push(
    `- **Excluded Record Count:** ${mdVal(n.dmgA.excluded_record_count)}`
  );
  lines.push(`- **Diagnosis Performed:** ${mdVal(n.dmgA.diagnosis_performed)}`);
  lines.push(`- **Severity Assessed:** ${mdVal(n.dmgA.severity_assessed)}`);
  lines.push(
    `- **Remaining Life Predicted:** ${mdVal(n.dmgA.remaining_life_predicted)}`
  );
  lines.push('', '### Damage Limitations', ...mdList(n.dmgA.limitations), '');

  lines.push('## Active Investigation', '');
  lines.push(`- **Status:** ${mdVal(n.invRes.status)}`);
  const invMeth =
    n.invRes.methodology && typeof n.invRes.methodology === 'object'
      ? n.invRes.methodology
      : {};
  Object.entries(invMeth).forEach(([k, v]) => {
    lines.push(`- **Methodology (${k}):** ${mdVal(v)}`);
  });
  const invRecs = Array.isArray(n.invRes.recommendations)
    ? n.invRes.recommendations
    : [];
  if (invRecs.length) {
    lines.push(
      '',
      '| Rank | Category | Method | Techniques | Score | Evidence Status | Reason |'
    );
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    invRecs.forEach((rec) => {
      lines.push(
        `| ${[
          mdVal(
            rec.recommendation_rank !== undefined && rec.recommendation_rank !== null
              ? rec.recommendation_rank
              : rec.rank
          ),
          mdVal(rec.category),
          mdVal(rec.method),
          mdVal(rec.suggested_techniques),
          mdVal(rec.score),
          mdVal(rec.evidence_status),
          mdVal(rec.reason),
        ].join(' | ')} |`
      );
    });
  }
  lines.push(
    '',
    '### Experiment G Evidence',
    `- **Status:** ${mdVal(n.expG.status)}`,
    `- **Reason:** ${mdVal(n.expG.reason)}`,
    ''
  );

  lines.push('## Prediction Results', '');
  if (n.predRes && typeof n.predRes === 'object') {
    Object.entries(n.predRes).forEach(([k, v]) =>
      lines.push(`- **${k}:** ${mdVal(v)}`)
    );
  } else {
    lines.push(`- **Status:** ${mdVal(n.predRes)}`);
  }
  lines.push('');

  lines.push('## Scientific Scope', '');
  if (n.scope && Object.keys(n.scope).length) {
    Object.entries(n.scope).forEach(([k, v]) =>
      lines.push(`- **${k}:** ${mdVal(v)}`)
    );
  } else {
    lines.push('- N/A');
  }
  lines.push('');

  lines.push('## Limitations', ...mdList(n.limitations), '');
  lines.push('## Engineering Disclaimer', '', mdVal(n.disclaimer), '');
  return lines.join('\n');
}
