import {
  apiRequest,
  extractCollection,
  resolveParameterizedPath,
  resolvePath,
  type ApiClientConfig,
} from './client';
import type {
  ProcessHistoryAnalysisResponse,
  ProcessHistoryRecord,
  ProcessHistoryResponse,
} from '@/src/types';

export function normalizeProcessRecords(
  data: ProcessHistoryResponse | ProcessHistoryRecord[] | null | undefined,
  config: ApiClientConfig,
  path: string
): ProcessHistoryRecord[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.records)) return data.records;
  const extracted = extractCollection<ProcessHistoryRecord>(
    data,
    config.openapiSpec,
    'GET',
    path,
    ['records', 'items', 'history', 'data']
  );
  if (extracted.length) return extracted;
  if (
    typeof data === 'object' &&
    (data.austenitize_T !== undefined ||
      data.temper_T !== undefined ||
      data.process_status !== undefined ||
      data.documented_route_evidence !== undefined)
  ) {
    return [data as unknown as ProcessHistoryRecord];
  }
  return [];
}

export async function fetchProcessHistoryAll(
  config: ApiClientConfig
): Promise<ProcessHistoryResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/process/history',
    ['/api/v1/process/history/', '/api/v1/process-history'],
    'GET'
  );
  return apiRequest<ProcessHistoryResponse>('GET', path, config);
}

export async function fetchProcessHistoryByHeat(
  config: ApiClientConfig,
  heatId: string
): Promise<ProcessHistoryResponse> {
  const path = resolveParameterizedPath(
    config.openapiPaths,
    '/api/v1/process/history/heat/{heat_id}',
    { heat_id: heatId },
    ['/api/v1/process/heat/{heat_id}', '/api/v1/process-history/heat/{heat_id}'],
    'GET'
  );
  return apiRequest<ProcessHistoryResponse>('GET', path, config);
}

export async function fetchProcessHistoryByGrade(
  config: ApiClientConfig,
  gradeId: string
): Promise<ProcessHistoryResponse> {
  const path = resolveParameterizedPath(
    config.openapiPaths,
    '/api/v1/process/history/grade/{grade_id}',
    { grade_id: gradeId },
    ['/api/v1/process/grade/{grade_id}', '/api/v1/process-history/grade/{grade_id}'],
    'GET'
  );
  return apiRequest<ProcessHistoryResponse>('GET', path, config);
}

export async function fetchProcessHistoryAnalysis(
  config: ApiClientConfig
): Promise<ProcessHistoryAnalysisResponse> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/process/history/analysis',
    ['/api/v1/process/history/analysis/', '/api/v1/process/analysis'],
    'GET'
  );
  return apiRequest<ProcessHistoryAnalysisResponse>('GET', path, config);
}
