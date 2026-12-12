export interface ExperimentGEvidence {
  status?: string | null;
  reason?: string | null;
  detail?: string | null;
  message?: string | null;
  expected_path?: string | null;
  path?: string | null;
  file_path?: string | null;
  directory?: string | null;
  count?: number | null;
  records?: unknown[];
  [key: string]: unknown;
}

export interface InvestigationMethodology {
  scoring?: string | null;
  score_range?: [number, number] | number[] | null;
  interpretation?: string | null;
  human_review_required?: boolean | null;
  empirical_context?: string | null;
  [key: string]: unknown;
}

export interface InvestigationEvidenceSummary {
  supported_categories?: number | null;
  evaluated_categories?: number | null;
  provided_categories?: number | null;
  available_categories?: number | null;
  available_category_names?: string[] | null;
  existing_categories?: string[] | null;
  provided_category_names?: string[] | null;
  supplied_categories?: string[] | null;
  missing_categories?: string[] | null;
}

export interface InvestigationRecommendationItem {
  recommendation_rank?: number | null;
  rank?: number | null;
  priority_rank?: number | null;
  category?: string | null;
  evidence_category?: string | null;
  method?: string | null;
  action?: string | null;
  suggested_techniques?: string[] | null;
  score?: number | null;
  missing_evidence_score?: number | null;
  uncertainty_score?: number | null;
  score_type?: string | null;
  information_gain?: number | null;
  evidence_status?: string | null;
  experiment_status?: string | null;
  status?: string | null;
  empirical_evidence?: Record<string, unknown> | null;
  reason?: string | null;
  rationale?: string | null;
}

export interface InvestigationRecommendationResult {
  engine?: string | null;
  engine_version?: string | null;
  material_id?: string | null;
  material_family?: string | null;
  investigation_goal?: string | null;
  goal?: string | null;
  investigation_id?: string | null;
  status?: string | null;
  evidence_summary?: InvestigationEvidenceSummary | null;
  supplied_evidence?: Record<string, unknown> | null;
  evidence?: Record<string, unknown> | null;
  methodology?: InvestigationMethodology | string | null;
  recommendations?: InvestigationRecommendationItem[];
  recommendation_count?: number | null;
  limitations?: string[] | string | null;
  experiment_g_evidence?: ExperimentGEvidence | null;
}

export interface InvestigationSubmitMeta {
  endpoint: string;
  isPersisted: boolean;
  submittedPayload: Record<string, unknown>;
}
