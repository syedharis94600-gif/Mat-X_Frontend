import {
  apiRequest,
  extractCollection,
  resolveParameterizedPath,
  resolvePath,
  type ApiClientConfig,
} from './client';
import type {
  MicrostructureMap,
  MicrostructureMapFeaturesResponse,
  MicrostructureMapsResponse,
  MicrostructureProvenance,
  MicrostructureUnifiedSummary,
} from '@/src/types';

export interface MicrostructureMapsFetchResult {
  raw: MicrostructureMapsResponse;
  maps: MicrostructureMap[];
}

export async function fetchMicrostructureMaps(
  config: ApiClientConfig
): Promise<MicrostructureMapsFetchResult> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/microstructure/maps',
    ['/api/v1/microstructure/maps/', '/api/v1/microstructure'],
    'GET'
  );
  const raw = await apiRequest<MicrostructureMapsResponse>('GET', path, config);
  const maps = extractCollection<MicrostructureMap>(
    raw,
    config.openapiSpec,
    'GET',
    path,
    ['maps', 'items', 'records', 'data']
  );
  return { raw, maps };
}

export async function fetchMicrostructureProvenance(
  config: ApiClientConfig
): Promise<MicrostructureProvenance> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/microstructure/provenance',
    ['/api/v1/microstructure/provenance/'],
    'GET'
  );
  return apiRequest<MicrostructureProvenance>('GET', path, config);
}

export async function fetchMapFeatures(
  config: ApiClientConfig,
  mapId: string
): Promise<MicrostructureMapFeaturesResponse> {
  const path = resolveParameterizedPath(
    config.openapiPaths,
    '/api/v1/microstructure/maps/{map_id}/features',
    { map_id: mapId },
    ['/api/v1/microstructure/{map_id}/features'],
    'GET'
  );
  return apiRequest<MicrostructureMapFeaturesResponse>('GET', path, config);
}

export async function fetchMapUnified(
  config: ApiClientConfig,
  mapId: string
): Promise<MicrostructureUnifiedSummary> {
  const path = resolveParameterizedPath(
    config.openapiPaths,
    '/api/v1/microstructure/maps/{map_id}/unified',
    { map_id: mapId },
    ['/api/v1/microstructure/{map_id}/unified'],
    'GET'
  );
  return apiRequest<MicrostructureUnifiedSummary>('GET', path, config);
}
