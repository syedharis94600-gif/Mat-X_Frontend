import { handleDemoRequest } from '@/src/fixtures/demoFixtures';
import type {
  ApiError,
  OpenApiPathItem,
  OpenApiSchemaObject,
  OpenApiSpec,
} from '@/src/types';
import { formatHttpErrorDetail, resolveSchemaRef } from '@/src/utils/validation';

export const DEFAULT_BASE_URL: string = String(
  import.meta.env.VITE_API_BASE_URL ?? ''
)
  .trim()
  .replace(/\/+$/, '');

export interface ApiClientConfig {
  baseUrl: string;
  demoMode: boolean;
  openapiPaths?: Record<string, OpenApiPathItem>;
  openapiSpec?: OpenApiSpec | null;
}

export interface ApiRequestOptions {
  body?: unknown;
  timeoutMs?: number;
  responseType?: 'json' | 'blob';
}

export type HttpMethod = 'GET' | 'POST';

export function normalizeSegmentShape(pathStr: string): string {
  return String(pathStr || '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .split('/')
    .map((seg) =>
      /^\{[^}]+\}$/.test(seg) ? '{}' : seg.replace(/[-_]/g, '').toLowerCase()
    )
    .join('/');
}

export function findOpenApiPathKey(
  paths: Record<string, OpenApiPathItem> | undefined,
  pathOrTemplate: string,
  method?: string
): string | null {
  const clean = String(pathOrTemplate || '').split('?')[0];
  const map = paths || {};
  const m = method ? (String(method).toLowerCase() as keyof OpenApiPathItem) : null;
  const supports = (k: string): boolean => {
    const entry = map[k];
    if (!entry || typeof entry !== 'object') return false;
    return !m || Boolean(entry[m]);
  };

  if (supports(clean)) return clean;
  const altSlash = clean.endsWith('/') ? clean.replace(/\/+$/, '') : `${clean}/`;
  if (supports(altSlash)) return altSlash;

  const cleanSegs = clean.replace(/\/+$/, '').split('/');
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!supports(k)) continue;
    const kSegs = k.replace(/\/+$/, '').split('/');
    if (kSegs.length !== cleanSegs.length) continue;
    let matches = true;
    for (let j = 0; j < kSegs.length; j++) {
      if (/^\{[^}]+\}$/.test(kSegs[j]) || /^\{[^}]+\}$/.test(cleanSegs[j])) continue;
      if (kSegs[j] !== cleanSegs[j]) {
        matches = false;
        break;
      }
    }
    if (matches) return k;
  }
  return null;
}

export function resolvePath(
  paths: Record<string, OpenApiPathItem> | undefined,
  canonicalPath: string,
  candidates?: string[],
  method?: string
): string {
  const map = paths || {};
  const m = method ? (String(method).toLowerCase() as keyof OpenApiPathItem) : null;
  const supports = (k: string): boolean => {
    const entry = map[k];
    if (!entry || typeof entry !== 'object') return false;
    return !m || Boolean(entry[m]);
  };

  const tryList = [canonicalPath, ...(Array.isArray(candidates) ? candidates : [])];
  for (let i = 0; i < tryList.length; i++) {
    const c = tryList[i];
    if (c && supports(c)) return c;
  }
  for (let i = 0; i < tryList.length; i++) {
    const c = tryList[i];
    if (!c) continue;
    const alt = c.endsWith('/') ? c.replace(/\/+$/, '') : `${c}/`;
    if (supports(alt)) return alt;
  }

  const targetShape = normalizeSegmentShape(canonicalPath);
  const openKeys = Object.keys(map);
  for (let i = 0; i < openKeys.length; i++) {
    const k = openKeys[i];
    if (normalizeSegmentShape(k) === targetShape && supports(k)) return k;
  }
  return canonicalPath;
}

export function resolveParameterizedPath(
  paths: Record<string, OpenApiPathItem> | undefined,
  canonicalTemplate: string,
  paramsObj: Record<string, string | number | null | undefined>,
  candidates?: string[],
  method?: string
): string {
  const tpl = resolvePath(paths, canonicalTemplate, candidates, method);
  const params = paramsObj || {};
  const paramValues = Object.values(params);
  let idx = 0;
  return tpl.replace(/\{([^}]+)\}/g, (_m, name: string) => {
    const raw = Object.prototype.hasOwnProperty.call(params, name)
      ? params[name]
      : paramValues[idx];
    idx++;
    return encodeURIComponent(raw !== undefined && raw !== null ? String(raw) : '');
  });
}

export function getRequestSchema(
  spec: OpenApiSpec | null | undefined,
  method: string,
  path: string
): OpenApiSchemaObject | null {
  if (!spec?.paths) return null;
  const m = String(method || 'POST').toLowerCase() as keyof OpenApiPathItem;
  const key = findOpenApiPathKey(spec.paths, path, m);
  if (!key) return null;
  const op = spec.paths[key]?.[m];
  const content = op?.requestBody?.content;
  if (!content) return null;
  const jsonContent =
    content['application/json'] ||
    content['application/*+json'] ||
    Object.values(content).find((c) => Boolean(c?.schema));
  const rawSchema = jsonContent?.schema;
  if (!rawSchema) return null;
  const resolved = resolveSchemaRef(rawSchema, spec);
  if (resolved?.properties) {
    const resolvedProps: Record<string, OpenApiSchemaObject> = {};
    Object.entries(resolved.properties).forEach(([k, v]) => {
      resolvedProps[k] = resolveSchemaRef(v, spec) || v;
    });
    return { ...resolved, properties: resolvedProps };
  }
  return resolved;
}

export function getResponseSchema(
  spec: OpenApiSpec | null | undefined,
  method: string,
  path: string
): OpenApiSchemaObject | null {
  if (!spec?.paths) return null;
  const m = String(method || 'GET').toLowerCase() as keyof OpenApiPathItem;
  const key = findOpenApiPathKey(spec.paths, path, m);
  if (!key) return null;
  const op = spec.paths[key]?.[m];
  if (!op?.responses) return null;
  const okResp = op.responses['200'] || op.responses['201'] || op.responses.default;
  const rawSchema = okResp?.content?.['application/json']?.schema;
  return resolveSchemaRef(rawSchema, spec);
}

export function getEndpointSchema(
  spec: OpenApiSpec | null | undefined,
  method: string,
  path: string,
  componentSchemaNames?: string[]
): OpenApiSchemaObject | null {
  const fromPath = getRequestSchema(spec, method, path);
  if (fromPath?.properties && Object.keys(fromPath.properties).length) {
    return fromPath;
  }
  const schemas = spec?.components?.schemas;
  if (schemas && Array.isArray(componentSchemaNames)) {
    for (let i = 0; i < componentSchemaNames.length; i++) {
      const candidate = schemas[componentSchemaNames[i]];
      if (candidate) {
        const resolved = resolveSchemaRef(candidate, spec);
        if (resolved?.properties) return resolved;
      }
    }
  }
  return fromPath;
}

export function objectEntriesToList<T extends Record<string, unknown>>(
  obj: Record<string, unknown>
): T[] {
  return Object.entries(obj).map(([key, val]) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return { id: key, name: key, ...(val as Record<string, unknown>) } as unknown as T;
    }
    return { id: key, name: key, value: val } as unknown as T;
  });
}

export function extractCollection<T>(
  data: unknown,
  spec: OpenApiSpec | null | undefined,
  method: string,
  path: string,
  preferredKeys?: string[]
): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data as T[];
  if (typeof data !== 'object') return [];

  const rec = data as Record<string, unknown>;
  if (Array.isArray(preferredKeys)) {
    for (let i = 0; i < preferredKeys.length; i++) {
      const k = preferredKeys[i];
      const val = rec[k];
      if (Array.isArray(val)) return val as T[];
      if (val && typeof val === 'object') {
        return objectEntriesToList<Record<string, unknown>>(
          val as Record<string, unknown>
        ) as unknown as T[];
      }
    }
  }

  const schema = getResponseSchema(spec, method, path);
  if (schema?.properties) {
    const propKeys = Object.keys(schema.properties);
    for (let i = 0; i < propKeys.length; i++) {
      const pk = propKeys[i];
      const val = rec[pk];
      if (
        Array.isArray(val) &&
        val.some((x) => Boolean(x) && typeof x === 'object')
      ) {
        return val as T[];
      }
    }
    for (let i = 0; i < propKeys.length; i++) {
      const pk = propKeys[i];
      const propSchema = resolveSchemaRef(schema.properties[pk], spec ?? null);
      const val = rec[pk];
      if (Array.isArray(val)) return val as T[];
      if (
        propSchema?.type === 'object' &&
        val &&
        typeof val === 'object' &&
        !Array.isArray(val)
      ) {
        return objectEntriesToList<Record<string, unknown>>(
          val as Record<string, unknown>
        ) as unknown as T[];
      }
    }
  }

  const vals = Object.values(rec);
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (Array.isArray(v) && v.some((x) => Boolean(x) && typeof x === 'object')) {
      return v as T[];
    }
  }
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (Array.isArray(v)) return v as T[];
  }
  if (
    vals.length &&
    vals.every((v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v))
  ) {
    return objectEntriesToList<Record<string, unknown>>(rec) as unknown as T[];
  }
  return [];
}

function isApiError(err: unknown): err is ApiError {
  return (
    err !== null &&
    typeof err === 'object' &&
    'kind' in err &&
    typeof (err as ApiError).kind === 'string'
  );
}

export interface ApiResponseWithMeta<T> {
  data: T;
  status: number;
  statusText: string;
  url: string;
}

export async function apiRequestWithMeta<T>(
  method: HttpMethod,
  path: string,
  config: ApiClientConfig,
  options?: ApiRequestOptions
): Promise<ApiResponseWithMeta<T>> {
  const opts = options || {};
  if (config.demoMode) {
    const data = await handleDemoRequest<T>(method, path, { body: opts.body });
    return {
      data,
      status: 200,
      statusText: 'OK (demo fixture)',
      url: path,
    };
  }

  const normalizedBase = String(config.baseUrl || '').trim().replace(/\/+$/, '');
  const url = normalizedBase ? `${normalizedBase}${path}` : path;
  const controller = new AbortController();
  const timeoutMs = opts.timeoutMs || 12000;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {};
  const fetchOpts: RequestInit = {
    method,
    signal: controller.signal,
    headers,
  };

  if (opts.body !== undefined && opts.body !== null) {
    if (opts.body instanceof FormData) {
      fetchOpts.body = opts.body;
    } else {
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = JSON.stringify(opts.body);
    }
  }

  try {
    const res = await fetch(url, fetchOpts);
    window.clearTimeout(timer);

    if (opts.responseType === 'blob') {
      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        let errJson: ApiError['payload'] = null;
        if (errTxt) {
          try {
            errJson = JSON.parse(errTxt) as ApiError['payload'];
          } catch {
            errJson = errTxt;
          }
        }
        const apiErr: ApiError = {
          kind: 'http_error',
          status: res.status,
          statusText: res.statusText || '',
          url,
          message: formatHttpErrorDetail(errJson, res.statusText, res.status),
          payload: errJson,
        };
        throw apiErr;
      }
      const blob = (await res.blob()) as unknown as T;
      return {
        data: blob,
        status: res.status,
        statusText: res.statusText || '',
        url,
      };
    }

    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!res.ok) {
      const apiErr: ApiError = {
        kind: 'http_error',
        status: res.status,
        statusText: res.statusText || '',
        url,
        message: formatHttpErrorDetail(data, res.statusText, res.status),
        payload: (data ?? null) as ApiError['payload'],
      };
      throw apiErr;
    }

    return {
      data: data as T,
      status: res.status,
      statusText: res.statusText || '',
      url,
    };
  } catch (err: unknown) {
    window.clearTimeout(timer);
    if (isApiError(err)) throw err;
    const isTimeout =
      err !== null &&
      typeof err === 'object' &&
      'name' in err &&
      (err as { name?: string }).name === 'AbortError';
    const targetLabel = normalizedBase || 'configured backend';
    const apiErr: ApiError = {
      kind: isTimeout ? 'timeout' : 'network_unreachable',
      status: 0,
      statusText: '',
      url,
      message: isTimeout
        ? `Request timed out after ${timeoutMs / 1000}s waiting for ${targetLabel}`
        : `Unable to reach backend at ${targetLabel}. Verify the FastAPI server is running and CORS allows this origin.`,
    };
    throw apiErr;
  }
}

export async function apiRequest<T>(
  method: HttpMethod,
  path: string,
  config: ApiClientConfig,
  options?: ApiRequestOptions
): Promise<T> {
  const result = await apiRequestWithMeta<T>(method, path, config, options);
  return result.data;
}
