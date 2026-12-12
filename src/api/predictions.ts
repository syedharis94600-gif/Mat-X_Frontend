import { apiRequest, type ApiClientConfig } from './client';
import type {
  InclusionClassificationResponse,
  InclusionPredictionRequest,
  StrengthPredictionResponse,
} from '@/src/types';

export const PREDICTION_ENDPOINTS = {
  tensile_strength: '/api/v1/predict/tensile-strength',
  yield_strength: '/api/v1/predict/yield-strength',
  inclusion_classifier: '/api/v1/predict/inclusion',
} as const;

export async function predictTensileStrength(
  config: ApiClientConfig,
  payload: Record<string, unknown>
): Promise<StrengthPredictionResponse> {
  return apiRequest<StrengthPredictionResponse>(
    'POST',
    PREDICTION_ENDPOINTS.tensile_strength,
    config,
    { body: payload }
  );
}

export async function predictYieldStrength(
  config: ApiClientConfig,
  payload: Record<string, unknown>
): Promise<StrengthPredictionResponse> {
  return apiRequest<StrengthPredictionResponse>(
    'POST',
    PREDICTION_ENDPOINTS.yield_strength,
    config,
    { body: payload }
  );
}

export async function predictInclusion(
  config: ApiClientConfig,
  payload: InclusionPredictionRequest
): Promise<InclusionClassificationResponse> {
  return apiRequest<InclusionClassificationResponse>(
    'POST',
    PREDICTION_ENDPOINTS.inclusion_classifier,
    config,
    { body: payload }
  );
}
