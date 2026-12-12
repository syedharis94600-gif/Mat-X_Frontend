import { apiRequest, resolvePath, type ApiClientConfig } from './client';
import type {
  HealthResponse,
  ModelsResponsePayload,
  OpenApiSpec,
  RegisteredModelEntry,
  RegisteredModelRawInfo,
} from '@/src/types';

export function parseRegisteredModels(
  data: ModelsResponsePayload | RegisteredModelRawInfo[] | null | undefined
): {
  items: RegisteredModelEntry[];
  byName: Record<string, RegisteredModelEntry>;
} {
  const items: RegisteredModelEntry[] = [];
  const byName: Record<string, RegisteredModelEntry> = {};
  if (!data || typeof data !== 'object') return { items, byName };

  if (
    !Array.isArray(data) &&
    data.registered_models &&
    typeof data.registered_models === 'object' &&
    !Array.isArray(data.registered_models)
  ) {
    Object.entries(data.registered_models).forEach(([name, info]) => {
      const obj = info && typeof info === 'object' ? info : {};
      const status =
        obj.status !== undefined && obj.status !== null
          ? String(obj.status)
          : 'not available';
      const error =
        obj.error !== undefined && obj.error !== null && obj.error !== ''
          ? String(obj.error)
          : null;
      const entry: RegisteredModelEntry = {
        name,
        status,
        isAvailable: status.toLowerCase() === 'available',
        error,
        raw: obj,
      };
      items.push(entry);
      byName[name] = entry;
    });
    return { items, byName };
  }

  const list = Array.isArray(data)
    ? data
    : Array.isArray(data.models)
      ? data.models
      : Array.isArray(data.items)
        ? data.items
        : null;

  if (list) {
    list.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      const name = String(m.name || m.model_name || m.id || 'unknown');
      const status =
        m.status !== undefined && m.status !== null
          ? String(m.status)
          : 'not available';
      const error =
        m.error !== undefined && m.error !== null && m.error !== ''
          ? String(m.error)
          : null;
      const entry: RegisteredModelEntry = {
        name,
        status,
        isAvailable: status.toLowerCase() === 'available',
        error,
        raw: m,
      };
      items.push(entry);
      byName[name] = entry;
    });
  } else {
    Object.entries(data).forEach(([name, info]) => {
      if (info && typeof info === 'object' && !Array.isArray(info)) {
        const rawInfo = info as RegisteredModelRawInfo;
        const status =
          rawInfo.status !== undefined && rawInfo.status !== null
            ? String(rawInfo.status)
            : 'not available';
        const error =
          rawInfo.error !== undefined &&
          rawInfo.error !== null &&
          rawInfo.error !== ''
            ? String(rawInfo.error)
            : null;
        const entry: RegisteredModelEntry = {
          name,
          status,
          isAvailable: status.toLowerCase() === 'available',
          error,
          raw: rawInfo,
        };
        items.push(entry);
        byName[name] = entry;
      }
    });
  }

  return { items, byName };
}

export async function fetchHealth(
  config: ApiClientConfig
): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('GET', '/api/v1/health', config);
}

export async function fetchOpenApiSpec(
  config: ApiClientConfig
): Promise<OpenApiSpec> {
  return apiRequest<OpenApiSpec>('GET', '/openapi.json', config);
}

export async function fetchModels(
  config: ApiClientConfig
): Promise<ModelsResponsePayload | RegisteredModelRawInfo[]> {
  const path = resolvePath(config.openapiPaths, '/api/v1/models', ['/api/v1/models/'], 'GET');
  return apiRequest<ModelsResponsePayload | RegisteredModelRawInfo[]>(
    'GET',
    path,
    config
  );
}
