import { apiRequest, resolvePath, type ApiClientConfig } from './client';
import type { DatasetQueryResponse, DatasetSourceKey } from '@/src/types';
import { parseElementsList } from '@/src/utils/formatters';

export const EXTERNAL_PROVIDER_TIMEOUT_MS = 60000;

export interface DatasetQueryRequest {
  source: DatasetSourceKey;
  filters: Record<string, string>;
  limit: number;
  offset: number;
}

export interface DatasetQueryResult {
  endpointUrl: string;
  response: DatasetQueryResponse;
  isExternalProvider: boolean;
}

export function buildDatasetQueryPath(
  config: ApiClientConfig,
  req: DatasetQueryRequest
): { path: string; isExternalProvider: boolean } {
  const { source, filters, limit, offset } = req;

  if (source === 'steelbench') {
    const base = resolvePath(
      config.openapiPaths,
      '/api/v1/datasets/steelbench/records',
      ['/api/v1/datasets/steelbench/records/'],
      'GET'
    );
    const qs = new URLSearchParams();
    if (filters.heat_id) qs.set('heat_id', filters.heat_id);
    if (filters.grade_id) qs.set('grade_id', filters.grade_id);
    if (filters.steel_family) qs.set('steel_family', filters.steel_family);
    if (filters.source) qs.set('source', filters.source);
    if (filters.data_tier) qs.set('data_tier', filters.data_tier);
    if (filters.query) qs.set('query', filters.query);
    if (filters.search) qs.set('search', filters.search);
    qs.set('limit', String(limit));
    qs.set('offset', String(offset));
    return { path: `${base}?${qs.toString()}`, isExternalProvider: false };
  }

  if (source === 'local') {
    const base = resolvePath(
      config.openapiPaths,
      '/api/v1/datasets/local/records',
      ['/api/v1/datasets/local/records/'],
      'GET'
    );
    const qs = new URLSearchParams();
    qs.set('filename', filters.filename || '');
    qs.set('limit', String(limit));
    qs.set('offset', String(offset));
    return { path: `${base}?${qs.toString()}`, isExternalProvider: false };
  }

  if (source === 'jarvis') {
    const base = resolvePath(
      config.openapiPaths,
      '/api/v1/datasets/jarvis/structures',
      ['/api/v1/datasets/jarvis/structures/'],
      'GET'
    );
    const qs = new URLSearchParams();
    const elementsList = parseElementsList(filters.elements);
    elementsList.forEach((el) => qs.append('elements', el));
    qs.set('limit', String(limit));
    qs.set('offset', String(offset));
    return { path: `${base}?${qs.toString()}`, isExternalProvider: true };
  }

  if (source === 'aflow') {
    const base = resolvePath(
      config.openapiPaths,
      '/api/v1/datasets/aflow/search',
      ['/api/v1/datasets/aflow/search/'],
      'GET'
    );
    const qs = new URLSearchParams();
    const elementsList = parseElementsList(filters.elements);
    elementsList.forEach((el) => qs.append('elements', el));
    qs.set('limit', String(limit));
    qs.set('offset', String(offset));
    return { path: `${base}?${qs.toString()}`, isExternalProvider: true };
  }

  const base = resolvePath(
    config.openapiPaths,
    '/api/v1/datasets/zenodo/search',
    ['/api/v1/datasets/zenodo/search/'],
    'GET'
  );
  const qs = new URLSearchParams();
  if (filters.query) qs.set('query', filters.query);
  qs.set('limit', String(limit));
  qs.set('offset', String(offset));
  return { path: `${base}?${qs.toString()}`, isExternalProvider: true };
}

export async function fetchLocalDatasetCatalog(
  config: ApiClientConfig
): Promise<DatasetQueryResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/datasets/local',
    ['/api/v1/datasets/local/'],
    'GET'
  );
  return apiRequest<DatasetQueryResponse>('GET', path, config);
}

export async function queryDatasetSource(
  config: ApiClientConfig,
  req: DatasetQueryRequest
): Promise<DatasetQueryResult> {
  const { path, isExternalProvider } = buildDatasetQueryPath(config, req);
  const response = await apiRequest<DatasetQueryResponse>('GET', path, config, {
    timeoutMs: isExternalProvider ? EXTERNAL_PROVIDER_TIMEOUT_MS : undefined,
  });
  return { endpointUrl: path, response, isExternalProvider };
}
