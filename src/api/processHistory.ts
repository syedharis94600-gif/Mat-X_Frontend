import {
  apiRequest,
  apiRequestWithMeta,
  extractCollection,
  resolveParameterizedPath,
  resolvePath,
  type ApiClientConfig,
  type ApiResponseWithMeta,
} from './client';
import type {
  ProcessHistoryAnalysisResponse,
  ProcessHistoryRecord,
  ProcessHistoryResponse,
} from '@/src/types';

function normalizeSingleProcessRecord(item: unknown): ProcessHistoryRecord | null {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const rec = item as Record<string, unknown>;
  if (
    rec.heat_id === undefined &&
    rec.grade_id === undefined &&
    rec.steel_family === undefined &&
    rec.process_status === undefined
  ) {
    const nested =
      (rec.record && typeof rec.record === 'object' && !Array.isArray(rec.record)
        ? (rec.record as Record<string, unknown>)
        : null) ||
      (rec.process_history &&
      typeof rec.process_history === 'object' &&
      !Array.isArray(rec.process_history)
        ? (rec.process_history as Record<string, unknown>)
        : null);
    if (nested) {
      return { ...rec, ...nested } as ProcessHistoryRecord;
    }
  }
  return rec as ProcessHistoryRecord;
}

function isProcessRecordLike(rec: Record<string, unknown>): boolean {
  return (
    rec.heat_id !== undefined ||
    rec.grade_id !== undefined ||
    rec.steel_family !== undefined ||
    rec.source !== undefined ||
    rec.austenitize_T !== undefined ||
    rec.quench_medium !== undefined ||
    rec.temper_T !== undefined ||
    rec.process_status !== undefined ||
    rec.documented_route_evidence !== undefined ||
    rec.missing_process_fields !== undefined ||
    rec.provenance !== undefined
  );
}

function parseMaybeJsonPayload(data: unknown): unknown {
  if (typeof data !== 'string') return data;
  const trimmed = data.trim();
  if (!trimmed) return data;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return data;
  }
}

function toNormalizedArray(arr: unknown[]): ProcessHistoryRecord[] {
  return arr
    .map(normalizeSingleProcessRecord)
    .filter((r): r is ProcessHistoryRecord => r !== null);
}

export interface ProcessHistoryInspection {
  records: ProcessHistoryRecord[];
  foundArray: boolean;
  recordCount: number | null;
  receivedKeys: string[];
}

export function inspectProcessHistoryPayload(
  data: ProcessHistoryResponse | ProcessHistoryRecord[] | unknown,
  config: ApiClientConfig,
  path: string
): ProcessHistoryInspection {
  const parsed = parseMaybeJsonPayload(data);
  if (!parsed) {
    return { records: [], foundArray: false, recordCount: null, receivedKeys: [] };
  }

  if (Array.isArray(parsed)) {
    return {
      records: toNormalizedArray(parsed),
      foundArray: true,
      recordCount: parsed.length,
      receivedKeys: ['(root array)'],
    };
  }

  if (typeof parsed !== 'object') {
    return {
      records: [],
      foundArray: false,
      recordCount: null,
      receivedKeys: [`(${typeof parsed})`],
    };
  }

  const rawRec = parsed as Record<string, unknown>;
  const receivedKeys = Object.keys(rawRec);

  const nestedData =
    rawRec.data && typeof rawRec.data === 'object' && !Array.isArray(rawRec.data)
      ? (rawRec.data as Record<string, unknown>)
      : null;
  const nestedRecordsObj =
    rawRec.records && typeof rawRec.records === 'object' && !Array.isArray(rawRec.records)
      ? (rawRec.records as Record<string, unknown>)
      : null;

  const rawCountCandidate =
    rawRec.record_count ??
    nestedData?.record_count ??
    nestedRecordsObj?.record_count;
  const parsedCount =
    rawCountCandidate !== null && rawCountCandidate !== undefined && rawCountCandidate !== ''
      ? Number(rawCountCandidate)
      : NaN;
  const recordCount = Number.isFinite(parsedCount) ? parsedCount : null;

  const arrayCandidates: unknown[] = [
    rawRec.records,
    rawRec.items,
    rawRec.results,
    rawRec.history,
    rawRec.rows,
    rawRec.data,
    nestedRecordsObj?.records,
    nestedRecordsObj?.items,
    nestedRecordsObj?.results,
    nestedData?.records,
    nestedData?.items,
    nestedData?.results,
    nestedData?.history,
    nestedData?.rows,
  ];

  let foundEmptyArray = false;
  for (const candidate of arrayCandidates) {
    if (Array.isArray(candidate)) {
      const normalized = toNormalizedArray(candidate);
      if (normalized.length > 0) {
        return {
          records: normalized,
          foundArray: true,
          recordCount,
          receivedKeys,
        };
      }
      foundEmptyArray = true;
    }
  }

  const extracted = toNormalizedArray(
    extractCollection<ProcessHistoryRecord>(
      parsed,
      config.openapiSpec,
      'GET',
      path,
      ['records', 'items', 'results', 'history', 'rows', 'data']
    )
  );
  if (extracted.some((r) => isProcessRecordLike(r))) {
    return {
      records: extracted,
      foundArray: true,
      recordCount,
      receivedKeys,
    };
  }

  if (isProcessRecordLike(rawRec)) {
    return {
      records: [rawRec as ProcessHistoryRecord],
      foundArray: true,
      recordCount,
      receivedKeys,
    };
  }

  return {
    records: [],
    foundArray: foundEmptyArray,
    recordCount,
    receivedKeys,
  };
}

export function normalizeProcessRecords(
  data: ProcessHistoryResponse | ProcessHistoryRecord[] | null | undefined,
  config: ApiClientConfig,
  path: string
): ProcessHistoryRecord[] {
  return inspectProcessHistoryPayload(data, config, path).records;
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

export async function fetchProcessHistoryAllWithMeta(
  config: ApiClientConfig
): Promise<ApiResponseWithMeta<ProcessHistoryResponse>> {
  const path = resolvePath(
    config.openapiPaths,
    '/api/v1/process/history',
    ['/api/v1/process/history/', '/api/v1/process-history'],
    'GET'
  );
  return apiRequestWithMeta<ProcessHistoryResponse>('GET', path, config);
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
