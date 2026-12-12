import { apiRequest, extractCollection, resolvePath, type ApiClientConfig } from './client';
import type {
  DatasetQueryResponse,
  IdentityCandidatesResponse,
  MaterialStateReconstructionInput,
  MaterialStateReconstructionResponse,
  SteelBenchRecord,
} from '@/src/types';

export interface SteelBenchQueryOptions {
  search?: string;
  query?: string;
  steel_family?: string;
  grade_id?: string;
  heat_id?: string;
  source?: string;
  data_tier?: string;
  limit?: number;
  offset?: number;
}

export interface MaterialsFetchResult {
  records: SteelBenchRecord[];
  totalMatches: number | null;
  response: DatasetQueryResponse;
}

export async function fetchSteelBenchMaterials(
  config: ApiClientConfig,
  query?: SteelBenchQueryOptions
): Promise<MaterialsFetchResult> {
  const basePath = resolvePath(
    config.openapiPaths,
    '/api/v1/datasets/steelbench/records',
    ['/api/v1/datasets/steelbench/records/'],
    'GET'
  );
  const qs = new URLSearchParams();
  if (query?.search) qs.set('search', query.search);
  if (query?.query) qs.set('query', query.query);
  if (query?.grade_id) qs.set('grade_id', query.grade_id);
  if (query?.heat_id) qs.set('heat_id', query.heat_id);
  if (query?.steel_family) qs.set('steel_family', query.steel_family);
  if (query?.source) qs.set('source', query.source);
  if (query?.data_tier) qs.set('data_tier', query.data_tier);
  if (query?.limit !== undefined) qs.set('limit', String(query.limit));
  if (query?.offset !== undefined) qs.set('offset', String(query.offset));

  const queryStr = qs.toString();
  const fullPath = queryStr ? `${basePath}?${queryStr}` : basePath;
  const response = await apiRequest<DatasetQueryResponse>('GET', fullPath, config);
  const records = extractCollection<SteelBenchRecord>(
    response,
    config.openapiSpec,
    'GET',
    basePath,
    ['records', 'items', 'results', 'data']
  );
  const rawTotal =
    response?.total_matches ??
    response?.total ??
    response?.total_count ??
    response?.record_count ??
    response?.count;
  const totalMatches =
    typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : null;

  return { records, totalMatches, response };
}

export async function assessMaterialCandidates(
  config: ApiClientConfig,
  payload: Record<string, unknown>
): Promise<IdentityCandidatesResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/material/identity/candidates',
    ['/api/v1/material/identity/candidates/', '/api/v1/materials/identity/candidates'],
    'POST'
  );
  return apiRequest<IdentityCandidatesResponse>('POST', path, config, {
    body: payload,
  });
}

export async function reconstructMaterialState(
  config: ApiClientConfig,
  payload: MaterialStateReconstructionInput | Record<string, unknown>
): Promise<MaterialStateReconstructionResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/material/state/reconstruct',
    ['/api/v1/material/state/reconstruct/', '/api/v1/materials/state/reconstruct'],
    'POST'
  );
  return apiRequest<MaterialStateReconstructionResponse>('POST', path, config, {
    body: payload,
  });
}
