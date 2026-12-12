import type {
  DamageAssessmentResponse,
  EvidenceCategoryBlock,
  MaterialIdentityAssessment,
  ProcessHistoryRecord,
  ProcessHistoryScopeBucket,
  ScientificScopeFlags,
} from './material';
import type { EvidenceRecord } from './evidence';
import type { ExperimentGEvidence, InvestigationRecommendationResult } from './investigation';

export interface EngineeringReportMeta {
  title?: string | null;
  report_schema_version?: string | null;
  generated_at?: string | null;
  report_status?: string | null;
}

export interface EngineeringReportExecutiveSummary {
  evidence_categories_available?: number | null;
  evidence_categories_supported?: number | null;
  missing_evidence_categories?: string[] | null;
  coverage_fraction?: number | null;
  coverage_interpretation?: string | null;
  engineering_decision?: string | null;
}

export interface EngineeringReportValidatedRegistryObject {
  status?: string | null;
  record_count?: number | null;
  records?: EvidenceRecord[];
  [key: string]: unknown;
}

export interface EngineeringReportActiveInvestigation {
  result?: InvestigationRecommendationResult | null;
  experiment_g_evidence?: ExperimentGEvidence | null;
  interpretation?: string | null;
  status?: string | null;
  methodology?: InvestigationRecommendationResult['methodology'];
  recommendations?: InvestigationRecommendationResult['recommendations'];
  limitations?: string[] | string | null;
}

export interface EngineeringReportResponse {
  report_id?: string | null;
  title?: string | null;
  report_schema_version?: string | null;
  generated_at?: string | null;
  report_status?: string | null;
  material_id?: string | null;
  material_family?: string | null;
  heat_id?: string | null;
  grade_id?: string | null;
  report?: EngineeringReportMeta | null;
  material?: {
    material_id?: string | null;
    material_family?: string | null;
    heat_id?: string | null;
    grade_id?: string | null;
  } | null;
  executive_summary?: EngineeringReportExecutiveSummary | null;
  source_evidence?: {
    categories?: Record<string, EvidenceCategoryBlock> | null;
    interpretation?: string | null;
  } | null;
  validated_evidence_registry?:
    | EvidenceRecord[]
    | EngineeringReportValidatedRegistryObject
    | null;
  process_history?:
    | ProcessHistoryRecord[]
    | {
        value?: {
          heat_level?: ProcessHistoryScopeBucket;
          grade_level?: ProcessHistoryScopeBucket;
          records?: ProcessHistoryRecord[];
        };
        records?: ProcessHistoryRecord[];
      }
    | null;
  material_identity_assessment?: MaterialIdentityAssessment | null;
  damage_condition_assessment?: DamageAssessmentResponse | null;
  active_investigation?: EngineeringReportActiveInvestigation | null;
  prediction_results?: Record<string, unknown> | string | null;
  scientific_scope?: ScientificScopeFlags | null;
  limitations?: string[] | string | null;
  engineering_disclaimer?: string | null;
}

export interface NormalizedEngineeringReport {
  title: string | null;
  schemaVersion: string | null;
  generatedAt: string | null;
  reportStatus: string | null;
  materialId: string | null;
  materialFamily: string | null;
  heatId: string | null;
  gradeId: string | null;
  exec: EngineeringReportExecutiveSummary;
  srcEv: {
    categories?: Record<string, EvidenceCategoryBlock> | null;
    interpretation?: string | null;
  };
  cats: Record<string, EvidenceCategoryBlock>;
  valReg: EvidenceRecord[] | EngineeringReportValidatedRegistryObject | null;
  procRecords: ProcessHistoryRecord[];
  idA: MaterialIdentityAssessment;
  dmgA: DamageAssessmentResponse;
  actInv: EngineeringReportActiveInvestigation;
  invRes: InvestigationRecommendationResult;
  expG: ExperimentGEvidence;
  predRes: Record<string, unknown> | string | null;
  scope: ScientificScopeFlags | null;
  limitations: string[] | string | null;
  disclaimer: string | null;
}
