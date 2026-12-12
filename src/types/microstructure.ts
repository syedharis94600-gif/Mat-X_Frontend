export interface MicrostructureMap {
  map_id?: string;
  id?: string;
  material_id?: string | null;
  specimen_id?: string | null;
  technique?: string | null;
  scan_area_um2?: number | null;
  step_size_um?: number | null;
  indexing_rate_pct?: number | null;
  grain_count?: number | null;
  mean_grain_size_um?: number | null;
  std_grain_size_um?: number | null;
  primary_phase?: string | null;
  retained_austenite_pct?: number | null;
  provenance_classification?: string | null;
  observed_at?: string | null;
  [key: string]: unknown;
}

export interface MicrostructureMapsResponse {
  status?: string;
  map_count?: number;
  maps?: MicrostructureMap[];
  items?: MicrostructureMap[];
  records?: MicrostructureMap[];
  data?: MicrostructureMap[];
  detail?: string;
  message?: string;
  expected_path?: string;
  maps_dir?: string;
  [key: string]: unknown;
}

export interface MicrostructureProvenance {
  pipeline?: string | null;
  standards_referenced?: string[] | null;
  grain_boundary_threshold_deg?: number | null;
  minimum_grain_pixels?: number | null;
  caveat?: string | null;
  detail?: string;
  message?: string;
  [key: string]: unknown;
}

export interface GrainSizeBin {
  range: string;
  count: number;
}

export interface MicrostructureFeatureRow {
  feature_id?: string;
  metric?: string;
  value?: number | string | null;
  unit?: string | null;
  provenance_classification?: string | null;
  [key: string]: unknown;
}

export interface MicrostructureUnifiedSummary {
  summary?: string | null;
  data_quality?: string | null;
  limitations?: string | null;
  [key: string]: unknown;
}

export interface MicrostructureMapFeaturesResponse {
  map_id?: string;
  grain_size_bins_um?: GrainSizeBin[];
  features?: MicrostructureFeatureRow[];
  items?: MicrostructureFeatureRow[];
  records?: MicrostructureFeatureRow[];
  data?: MicrostructureFeatureRow[];
  unified?: MicrostructureUnifiedSummary;
}

export interface FatigueResponsePoint {
  specimen_id?: string | null;
  material_id?: string | null;
  grade_id?: string | null;
  r_ratio?: number | null;
  stress_amplitude_mpa?: number | null;
  cycles_to_failure?: number | null;
  runout?: boolean;
  provenance_classification?: string | null;
  [key: string]: unknown;
}

export interface FatigueResponsePayload {
  status?: string;
  records?: FatigueResponsePoint[];
  data?: FatigueResponsePoint[];
  points?: FatigueResponsePoint[];
  items?: FatigueResponsePoint[];
  detail?: string;
  message?: string;
  expected_path?: string;
  [key: string]: unknown;
}
