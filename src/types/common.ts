export type AppRouteKey =
  | 'overview'
  | 'materials'
  | 'predictions'
  | 'material-state'
  | 'microstructure'
  | 'process-history'
  | 'fatigue-damage'
  | 'investigations'
  | 'evidence'
  | 'datasets'
  | 'reports'
  | 'settings';

export type HealthConnectionStatus = 'checking' | 'connected' | 'unavailable';

export type DatasetAvailabilityState = 'unknown' | 'ready' | 'pending';

export type ApiErrorKind = 'http_error' | 'timeout' | 'network_unreachable';

export interface ApiErrorPayloadDetailItem {
  loc?: Array<string | number> | string;
  msg?: string;
  message?: string;
  error?: string;
  type?: string;
  field?: string;
}

export interface ApiErrorPayload {
  detail?:
    | string
    | ApiErrorPayloadDetailItem[]
    | {
        message?: string;
        error?: string;
        reason?: string;
        missing_features?: string[];
        unexpected_features?: string[];
        [key: string]: unknown;
      };
  message?: string;
  error?: string;
  reason?: string;
  errors?: ApiErrorPayloadDetailItem[] | Record<string, unknown>;
  missing_features?: string[];
  unexpected_features?: string[];
  expected_path?: string;
  path?: string;
  file_path?: string;
  directory?: string;
  maps_dir?: string;
  data_dir?: string;
  caveat?: string;
  [key: string]: unknown;
}

export interface ApiError {
  kind: ApiErrorKind;
  status: number;
  statusText: string;
  url: string;
  message: string;
  payload?: ApiErrorPayload | string | null;
}

export interface HealthResponse {
  status: string;
  service?: string;
  api_prefix?: string;
  database_status?: string;
  models_loaded?: string[];
  checked_at?: string;
  [key: string]: unknown;
}

export interface HealthState {
  status: HealthConnectionStatus;
  data: HealthResponse | null;
  error: ApiError | null;
  checkedAt: string | null;
}

export type OpenApiSchemaType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'object'
  | 'array'
  | 'null';

export interface OpenApiSchemaObject {
  $ref?: string;
  type?: OpenApiSchemaType | OpenApiSchemaType[];
  nullable?: boolean;
  enum?: Array<string | number | boolean | null>;
  format?: string;
  title?: string;
  description?: string;
  examples?: Array<string | number | boolean | Record<string, unknown> | unknown[]>;
  example?: string | number | boolean | Record<string, unknown> | unknown[];
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  maxLength?: number;
  default?: unknown;
  required?: string[];
  properties?: Record<string, OpenApiSchemaObject>;
  items?: OpenApiSchemaObject;
  allOf?: OpenApiSchemaObject[];
  anyOf?: OpenApiSchemaObject[];
  oneOf?: OpenApiSchemaObject[];
}

export interface OpenApiMediaType {
  schema?: OpenApiSchemaObject;
}

export interface OpenApiOperation {
  summary?: string;
  description?: string;
  requestBody?: {
    required?: boolean;
    content?: Record<string, OpenApiMediaType>;
  };
  responses?: Record<
    string,
    {
      description?: string;
      content?: Record<string, OpenApiMediaType>;
    }
  >;
}

export type OpenApiPathItem = Partial<
  Record<'get' | 'post' | 'put' | 'patch' | 'delete', OpenApiOperation>
>;

export interface OpenApiSpec {
  openapi: string;
  info?: {
    title?: string;
    version?: string;
  };
  paths: Record<string, OpenApiPathItem>;
  components?: {
    schemas?: Record<string, OpenApiSchemaObject>;
  };
}

export interface OpenApiState {
  loaded: boolean;
  spec: OpenApiSpec | null;
  paths: Record<string, OpenApiPathItem>;
  error: ApiError | null;
}

export interface DatasetStatusMap {
  fatigue: DatasetAvailabilityState;
  microstructure: DatasetAvailabilityState;
  experimentG: DatasetAvailabilityState;
  fatigueDetail: string;
  microstructureDetail: string;
  experimentGDetail: string;
}

export interface ToastMessage {
  id: number;
  message: string;
  kind: 'ok' | 'error' | 'info';
}

export interface ValidationErrorDetail {
  locPath: string;
  fieldName: string;
  msg: string;
  type: string;
}

export interface FeatureMismatchErrors {
  missing_features: string[];
  unexpected_features: string[];
  detailMessage: string;
}

export interface SchemaFormField {
  name: string;
  path: string;
  label: string;
  unit?: string;
  type: string;
  required: boolean;
  nullable?: boolean;
  enumValues?: Array<string | number | boolean> | null;
  examples?: unknown[];
  defaultVal?: unknown;
  initialValue?: unknown;
  def?: unknown;
  description?: string;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  step?: string;
  isTextarea?: boolean;
  placeholder?: string;
  group?: string;
}

export interface ClientValidationResult {
  valid: boolean;
  errors: Array<{ field: string; path: string; label: string; msg: string }>;
  payload: Record<string, unknown> | null;
}

export interface StoredSettings {
  baseUrl?: string;
  demoMode?: boolean;
  precision?: number;
  compactTables?: boolean;
}
