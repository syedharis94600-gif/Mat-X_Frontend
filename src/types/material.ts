import type { InvestigationRecommendationResult, ExperimentGEvidence } from './investigation';

export interface SteelBenchProvenance {
  source_dataset?: string;
  source_record_id?: string;
  classification?: string;
  value_classification?: string;
  missing_values_imputed?: boolean;
  [key: string]: unknown;
}

export interface SteelBenchMechanicalItem {
  property: string;
  value: number | null;
  unit?: string | null;
  uncertainty?: string | null;
  provenance_classification?: string | null;
  method?: string | null;
}

export interface SteelBenchRecord {
  material_id?: string | null;
  designation?: string | null;
  heat_id?: string | null;
  grade_id?: string | null;
  steel_family?: string | null;
  material_family?: string | null;
  source?: string | null;
  source_dataset?: string | null;
  data_tier?: string | null;
  provenance_classification?: string | null;
  composition_wt_pct?: Record<string, number | null> | string | null;
  chemical_composition?: Record<string, number | null> | string | null;
  process_history?: Record<string, unknown> | string | null;
  default_process?: Record<string, unknown> | null;
  mechanical_properties?:
    | Record<string, unknown>
    | SteelBenchMechanicalItem[]
    | string
    | null;
  mechanical_source_values?:
    | Record<string, unknown>
    | SteelBenchMechanicalItem[]
    | string
    | null;
  source_provenance?: SteelBenchProvenance | string | null;
  provenance?: SteelBenchProvenance | string | null;
  process_history_refs?: string[];
  microstructure_map_refs?: string[];
  evidence_refs?: string[];
  investigation_context?: string | null;
  id?: string | number | null;
  [key: string]: unknown;
}

export interface IdentityCandidateRecommendation {
  rank?: number;
  grade_id?: string | null;
  steel_family?: string | null;
  reference_record_count?: number | null;
  source?: string | null;
  shared_elements?: string[] | null;
  shared_element_count?: number | null;
  query_element_count?: number | null;
  element_coverage?: number | null;
  normalized_composition_distance?: number | null;
  reference_composition?: Record<string, number | null> | null;
  match_type?: string | null;
}

export interface IdentityAssessmentMethodology {
  confidence_calibration?: string | null;
  definitive_identification?: boolean | null;
  [key: string]: unknown;
}

export interface MaterialIdentityAssessment {
  status?: string | null;
  assessment_status?: string | null;
  methodology?: IdentityAssessmentMethodology | null;
  recommendations?: IdentityCandidateRecommendation[] | null;
  limitations?: string[] | string | null;
}

export interface IdentityCandidatesResponse {
  status?: string | null;
  engine?: string | null;
  engine_version?: string | null;
  query_composition?: Record<string, number | null> | null;
  material_family_filter?: string | null;
  reference_grade_count?: number | null;
  eligible_candidate_count?: number | null;
  recommendations?: IdentityCandidateRecommendation[] | null;
  material_identity_assessment?: MaterialIdentityAssessment | null;
  limitations?: string[] | string | null;
}

export interface ProcessHistoryRecord {
  record_scope?: string;
  heat_id?: string | null;
  grade_id?: string | null;
  steel_family?: string | null;
  source?: string | null;
  austenitize_T?: number | null;
  quench_medium?: string | null;
  temper_T?: number | null;
  documented_field_count?: number | null;
  missing_process_fields?: string | string[] | null;
  process_status?: string | null;
  documented_route_evidence?: string | string[] | null;
  provenance?: Record<string, unknown> | string | null;
  [key: string]: unknown;
}

export interface ProcessHistoryResponse {
  engine?: string | null;
  status?: string | null;
  lookup_type?: string | null;
  heat_id?: string | null;
  grade_id?: string | null;
  record_count?: number | null;
  records?: ProcessHistoryRecord[];
  limitations?: string[] | string | null;
  // Flat fallback fields if backend returns single flat object
  austenitize_T?: number | null;
  temper_T?: number | null;
  process_status?: string | null;
  documented_route_evidence?: string | string[] | null;
}

export interface ProcessHistoryAnalysisResponse {
  engine?: string | null;
  status?: string | null;
  record_count?: number | null;
  unique_heats?: number | null;
  unique_grades?: number | null;
  complete_documented_records?: number | null;
  partial_documented_records?: number | null;
  notes?: string | null;
  limitations?: string[] | string | null;
  [key: string]: unknown;
}

export interface ProcessHistoryScopeBucket {
  heat_lookup_status?: string | null;
  grade_lookup_status?: string | null;
  lookup_status?: string | null;
  status?: string | null;
  records?: ProcessHistoryRecord[];
  limitations?: string[] | string | null;
}

export interface EvidenceCategoryBlock {
  status?: string | null;
  provenance?: Record<string, unknown> | string | null;
  source?: Record<string, unknown> | string | null;
  value?: {
    heat_lookup_status?: string | null;
    grade_lookup_status?: string | null;
    heat_level?: ProcessHistoryScopeBucket;
    grade_level?: ProcessHistoryScopeBucket;
    records?: ProcessHistoryRecord[];
    [key: string]: unknown;
  } | null;
  records?: ProcessHistoryRecord[];
}

export interface DamageAssessmentObservation {
  evidence_id?: string | null;
  measured_quantity?: string | null;
  value?: number | string | null;
  unit?: string | null;
  source_type?: string | null;
  provenance_classification?: string | null;
  [key: string]: unknown;
}

export interface DamageAssessmentResponse {
  status?: string | null;
  material_id?: string | null;
  evidence_status?: string | null;
  observation_count?: number | null;
  excluded_record_count?: number | null;
  diagnosis_performed?: boolean | null;
  severity_assessed?: boolean | null;
  remaining_life_predicted?: boolean | null;
  observations?: Array<DamageAssessmentObservation | string | number>;
  limitations?: string[] | string | null;
}

export interface ScientificScopeFlags {
  definitive_material_identification_claimed?: boolean;
  missing_evidence_imputed?: boolean;
  experimental_validation_completed?: boolean;
  automated_damage_diagnosis_enabled?: boolean;
  [key: string]: unknown;
}

export interface MaterialStateReconstructionInput {
  material_id: string;
  material_family: string;
  heat_id?: string | null;
  grade_id?: string | null;
  notes?: string | null;
  [key: string]: unknown;
}

export interface MaterialStateReconstructionResponse {
  status?: string | null;
  engine?: string | null;
  engine_version?: string | null;
  material_id?: string | null;
  material_family?: string | null;
  material?: {
    material_id?: string | null;
    material_family?: string | null;
    heat_id?: string | null;
    grade_id?: string | null;
  } | null;
  material_identity_assessment?: MaterialIdentityAssessment | null;
  evidence_summary?: {
    available_categories?: number | null;
    supported_categories?: number | null;
    category_coverage_fraction?: number | null;
    available_category_names?: string[] | null;
    missing_categories?: string[] | null;
    interpretation?: string | null;
  } | null;
  evidence?: Record<string, EvidenceCategoryBlock> | null;
  damage_condition_assessment?: DamageAssessmentResponse | null;
  active_investigation?: InvestigationRecommendationResult | null;
  experiment_g_evidence?: ExperimentGEvidence | null;
  scientific_scope?: ScientificScopeFlags | null;
  limitations?: string[] | string | null;
}
