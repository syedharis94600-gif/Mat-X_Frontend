import {
  apiRequest,
  extractCollection,
  resolveParameterizedPath,
  resolvePath,
  type ApiClientConfig,
} from './client';
import type {
  EvidenceCollectionResponse,
  EvidenceRecord,
} from '@/src/types';

/**
 * Append-only immutable Evidence API.
 * Strictly supports GET (list, detail, file download) and POST (register, upload).
 * No PUT, PATCH, or DELETE operations exist or are permitted.
 */

export async function fetchEvidenceList(
  config: ApiClientConfig
): Promise<EvidenceRecord[]> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/evidence',
    ['/api/v1/evidence/'],
    'GET'
  );
  const raw = await apiRequest<EvidenceCollectionResponse | EvidenceRecord[]>(
    'GET',
    path,
    config
  );
  return extractCollection<EvidenceRecord>(
    raw,
    config.openapiSpec,
    'GET',
    path,
    ['records', 'evidence', 'items', 'data']
  );
}

export async function fetchEvidenceDetail(
  config: ApiClientConfig,
  evidenceId: string
): Promise<EvidenceRecord> {
  const path = resolveParameterizedPath(
    config.openapiPaths,
    '/api/v1/evidence/{evidence_id}',
    { evidence_id: evidenceId },
    [],
    'GET'
  );
  return apiRequest<EvidenceRecord>('GET', path, config);
}

export async function registerEvidenceRecord(
  config: ApiClientConfig,
  payload: Record<string, unknown>
): Promise<EvidenceRecord> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/evidence',
    ['/api/v1/evidence/'],
    'POST'
  );
  return apiRequest<EvidenceRecord>('POST', path, config, { body: payload });
}

export async function uploadEvidenceArtifact(
  config: ApiClientConfig,
  formData: FormData
): Promise<EvidenceRecord> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/evidence/upload',
    ['/api/v1/evidence/upload/'],
    'POST'
  );
  return apiRequest<EvidenceRecord>('POST', path, config, { body: formData });
}

export async function downloadEvidenceFileBlob(
  config: ApiClientConfig,
  evidenceId: string
): Promise<Blob> {
  const path = resolveParameterizedPath(
    config.openapiPaths,
    '/api/v1/evidence/{evidence_id}/file',
    { evidence_id: evidenceId },
    [],
    'GET'
  );
  return apiRequest<Blob>('GET', path, config, { responseType: 'blob' });
}
