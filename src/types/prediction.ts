import type { ApiError } from './common';

export interface RegisteredModelRawInfo {
  status?: string | null;
  error?: string | null;
  name?: string;
  model_name?: string;
  id?: string;
  [key: string]: unknown;
}

export interface RegisteredModelEntry {
  name: string;
  status: string;
  isAvailable: boolean;
  error: string | null;
  raw: RegisteredModelRawInfo;
}

export interface ModelsResponsePayload {
  registered_models?: Record<string, RegisteredModelRawInfo>;
  models?: RegisteredModelRawInfo[];
  items?: RegisteredModelRawInfo[];
  [key: string]: unknown;
}

export interface ModelsState {
  loaded: boolean;
  items: RegisteredModelEntry[];
  byName: Record<string, RegisteredModelEntry>;
  raw: ModelsResponsePayload | RegisteredModelRawInfo[] | null;
  error: ApiError | null;
}

export interface StrengthPredictionRequest {
  C: number;
  Mn: number;
  Cr: number;
  Mo: number;
  Ni: number;
  Si: number;
  V: number;
  Cu: number;
  Al: number;
  austenitize_T: number;
  temper_T: number;
  quench_medium: string;
  steel_family: string;
  [key: string]: unknown;
}

export interface StrengthPredictionResponse {
  model?: string;
  predicted_value?: number | null;
  prediction?: number | null;
  value?: number | null;
  unit?: string | null;
  provenance_classification?: string | null;
  applicability?: string | Record<string, unknown> | null;
  limitations?: string | string[] | null;
}

export interface StrengthPredictionResultEntry {
  ok: boolean;
  model: 'tensile_strength' | 'yield_strength';
  endpoint: string;
  data?: StrengthPredictionResponse;
  err?: ApiError;
}

export interface InclusionPredictionRequest {
  features: Record<string, number>;
  material_id?: string | null;
}

export interface InclusionClassificationResponse {
  model?: string;
  predicted_class?: string | null;
  classification?: string | null;
  probabilities?: Record<string, number> | null;
  provenance_classification?: string | null;
  limitations?: string | string[] | null;
}
