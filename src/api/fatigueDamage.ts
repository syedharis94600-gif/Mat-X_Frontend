import { apiRequest, extractCollection, resolvePath, type ApiClientConfig } from './client';
import type {
  DamageAssessmentResponse,
  FatigueResponsePayload,
  FatigueResponsePoint,
} from '@/src/types';

export interface FatigueFetchResult {
  raw: FatigueResponsePayload;
  points: FatigueResponsePoint[];
}

export async function fetchFatigueResponse(
  config: ApiClientConfig
): Promise<FatigueFetchResult> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/fatigue/response',
    ['/api/v1/fatigue/response/', '/api/v1/fatigue'],
    'GET'
  );
  const raw = await apiRequest<FatigueResponsePayload>('GET', path, config);
  const points = extractCollection<FatigueResponsePoint>(
    raw,
    config.openapiSpec,
    'GET',
    path,
    ['records', 'data', 'points', 'items']
  );
  return { raw, points };
}

export async function assessDamage(
  config: ApiClientConfig,
  payload: Record<string, unknown>
): Promise<DamageAssessmentResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/damage/assess',
    ['/api/v1/damage/assess/'],
    'POST'
  );
  return apiRequest<DamageAssessmentResponse>('POST', path, config, {
    body: payload,
  });
}
