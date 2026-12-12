import type {
  ApiError,
  ApiErrorPayload,
  ClientValidationResult,
  FeatureMismatchErrors,
  OpenApiSchemaObject,
  OpenApiSpec,
  SchemaFormField,
  SteelBenchRecord,
  ValidationErrorDetail,
} from '@/src/types';

export function resolveSchemaRef(
  schema: OpenApiSchemaObject | undefined | null,
  spec: OpenApiSpec | null,
  seenRefs?: Set<string>
): OpenApiSchemaObject | null {
  if (!schema || typeof schema !== 'object') return null;
  const seen = seenRefs instanceof Set ? seenRefs : new Set<string>();

  if (schema.$ref) {
    const refKey = String(schema.$ref);
    if (seen.has(refKey)) return schema;
    const nextSeen = new Set(seen);
    nextSeen.add(refKey);
    const schemas = spec?.components?.schemas;
    const refName = refKey.split('/').pop() || '';
    const target = schemas?.[refName];
    if (!target) return schema;
    const resolved = resolveSchemaRef(target, spec, nextSeen);
    const merged: OpenApiSchemaObject = { ...resolved, ...schema };
    delete merged.$ref;
    if (Array.isArray(merged.type) || merged.allOf || merged.anyOf || merged.oneOf) {
      return resolveSchemaRef(merged, spec, nextSeen);
    }
    return merged;
  }

  if (Array.isArray(schema.type)) {
    const hasNullType = schema.type.includes('null');
    const nonNullTypes = schema.type.filter((t) => t !== 'null');
    const normalized: OpenApiSchemaObject = {
      ...schema,
      type: nonNullTypes[0] || schema.type[0],
    };
    if (hasNullType) normalized.nullable = true;
    return resolveSchemaRef(normalized, spec, seen);
  }

  if (Array.isArray(schema.allOf) && schema.allOf.length) {
    const out: OpenApiSchemaObject = { ...schema };
    delete out.allOf;
    out.properties = { ...(out.properties || {}) };
    const reqSet = new Set(Array.isArray(out.required) ? out.required : []);
    schema.allOf.forEach((branch) => {
      const r = resolveSchemaRef(branch, spec, seen);
      if (!r || typeof r !== 'object') return;
      if (r.type && !out.type) out.type = r.type;
      if (r.enum && !out.enum) out.enum = r.enum;
      if (r.format && !out.format) out.format = r.format;
      if (r.title && !out.title) out.title = r.title;
      if (r.description && !out.description) out.description = r.description;
      if (r.examples && !out.examples) out.examples = r.examples;
      if (r.example !== undefined && out.example === undefined) out.example = r.example;
      if (r.minimum !== undefined && out.minimum === undefined) out.minimum = r.minimum;
      if (r.maximum !== undefined && out.maximum === undefined) out.maximum = r.maximum;
      if (r.minLength !== undefined && out.minLength === undefined) out.minLength = r.minLength;
      if (r.maxLength !== undefined && out.maxLength === undefined) out.maxLength = r.maxLength;
      if (r.default !== undefined && out.default === undefined) out.default = r.default;
      if (r.properties) Object.assign(out.properties!, r.properties);
      if (Array.isArray(r.required)) r.required.forEach((k) => reqSet.add(k));
    });
    if (out.properties && !Object.keys(out.properties).length && !schema.properties) {
      delete out.properties;
    }
    if (reqSet.size) out.required = Array.from(reqSet);
    return out;
  }

  const union = Array.isArray(schema.anyOf)
    ? schema.anyOf
    : Array.isArray(schema.oneOf)
      ? schema.oneOf
      : null;
  if (union && union.length) {
    const resolvedBranches = union
      .map((b) => resolveSchemaRef(b, spec, seen))
      .filter((b): b is OpenApiSchemaObject => Boolean(b));
    const hasNull = resolvedBranches.some((b) => b.type === 'null');
    const nonNull = resolvedBranches.filter((b) => b.type !== 'null');
    const preferred =
      nonNull.find((b) => Array.isArray(b.enum)) ||
      nonNull.find((b) => b.type === 'number' || b.type === 'integer') ||
      nonNull.find((b) => b.type === 'object' || b.type === 'array') ||
      nonNull[0] ||
      resolvedBranches[0];
    if (preferred) {
      const merged: OpenApiSchemaObject = { ...preferred, ...schema };
      delete merged.anyOf;
      delete merged.oneOf;
      if (hasNull) merged.nullable = true;
      return resolveSchemaRef(merged, spec, seen);
    }
  }

  return schema;
}

export function coerceSchemaValue(
  rawVal: unknown,
  propSchema: OpenApiSchemaObject | undefined,
  spec: OpenApiSpec | null
): unknown {
  const s = resolveSchemaRef(propSchema, spec) || {};
  const t = s.type;
  if (
    rawVal === undefined ||
    rawVal === null ||
    (typeof rawVal === 'string' && rawVal.trim() === '')
  ) {
    return undefined;
  }
  if (t === 'integer') {
    const n = Number(rawVal);
    return Number.isFinite(n) ? Math.trunc(n) : undefined;
  }
  if (t === 'number') {
    const n = Number(rawVal);
    return Number.isFinite(n) ? n : undefined;
  }
  if (t === 'boolean') {
    if (typeof rawVal === 'boolean') return rawVal;
    const low = String(rawVal).trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'no') return false;
    return undefined;
  }
  if (t === 'object') {
    if (typeof rawVal === 'string') {
      try {
        const parsed = JSON.parse(rawVal.trim());
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return s.properties
            ? buildPayloadFromSchema(s, parsed as Record<string, unknown>, spec)
            : parsed;
        }
      } catch {
        return undefined;
      }
      return undefined;
    }
    if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
      return s.properties
        ? buildPayloadFromSchema(s, rawVal as Record<string, unknown>, spec)
        : rawVal;
    }
    return undefined;
  }
  if (t === 'array') {
    let arr: unknown[];
    if (Array.isArray(rawVal)) {
      arr = rawVal;
    } else {
      const str = String(rawVal).trim();
      if (str.startsWith('[')) {
        try {
          const parsed = JSON.parse(str);
          arr = Array.isArray(parsed) ? parsed : [];
        } catch {
          arr = str.split(',').map((x) => x.trim()).filter(Boolean);
        }
      } else {
        arr = str.split(',').map((x) => x.trim()).filter(Boolean);
      }
    }
    if (!arr.length) return undefined;
    const itemSchema = s.items ? resolveSchemaRef(s.items, spec) : null;
    return itemSchema
      ? arr
          .map((x) => coerceSchemaValue(x, itemSchema, spec))
          .filter((x) => x !== undefined)
      : arr;
  }
  if (t === 'string' || Array.isArray(s.enum)) {
    return String(rawVal);
  }
  return rawVal;
}

export function buildPayloadFromSchema(
  schema: OpenApiSchemaObject | null,
  rawValues: Record<string, unknown>,
  spec: OpenApiSpec | null
): Record<string, unknown> {
  if (!schema || !schema.properties || typeof rawValues !== 'object') {
    const cleaned: Record<string, unknown> = {};
    Object.entries(rawValues || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '')) {
        cleaned[k] = v;
      }
    });
    return cleaned;
  }

  const normLookup: Record<string, unknown> = {};
  Object.entries(rawValues || {}).forEach(([k, v]) => {
    normLookup[k] = v;
    normLookup[k.toLowerCase()] = v;
    normLookup[k.replace(/[-_]/g, '').toLowerCase()] = v;
  });

  const findVal = (propName: string): unknown => {
    if (Object.prototype.hasOwnProperty.call(rawValues, propName)) return rawValues[propName];
    const lower = propName.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(normLookup, lower)) return normLookup[lower];
    const stripped = propName.replace(/[-_]/g, '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(normLookup, stripped)) return normLookup[stripped];
    return undefined;
  };

  const requiredSet = new Set(Array.isArray(schema.required) ? schema.required : []);
  const out: Record<string, unknown> = {};
  Object.entries(schema.properties).forEach(([propName, rawPropSchema]) => {
    const propSchema = resolveSchemaRef(rawPropSchema, spec) || {};
    const isReq = requiredSet.has(propName);
    if (propSchema.type === 'object' && propSchema.properties) {
      const explicitNested =
        rawValues[propName] && typeof rawValues[propName] === 'object'
          ? (rawValues[propName] as Record<string, unknown>)
          : null;
      const nestedSource = explicitNested || rawValues;
      const builtNested = buildPayloadFromSchema(propSchema, nestedSource, spec);
      if (isReq || Object.keys(builtNested).length > 0) {
        out[propName] = builtNested;
      }
      return;
    }
    let candidate = findVal(propName);
    const isEmpty =
      candidate === undefined ||
      candidate === null ||
      (typeof candidate === 'string' && candidate.trim() === '') ||
      (Array.isArray(candidate) && candidate.length === 0);
    if (isEmpty && isReq && propSchema.default !== undefined && propSchema.default !== null) {
      candidate = propSchema.default;
    }
    const stillEmpty =
      candidate === undefined ||
      candidate === null ||
      (typeof candidate === 'string' && candidate.trim() === '') ||
      (Array.isArray(candidate) && candidate.length === 0);
    if (!isReq && stillEmpty) {
      return;
    }
    const coerced = coerceSchemaValue(candidate, propSchema, spec);
    if (coerced !== undefined) {
      out[propName] = coerced;
    }
  });
  return out;
}

export function extractFeatureMismatchErrors(err: ApiError | null | undefined): FeatureMismatchErrors {
  const payload = err?.payload;
  if (!payload || typeof payload !== 'object') {
    return { missing_features: [], unexpected_features: [], detailMessage: '' };
  }
  const p = payload as ApiErrorPayload;
  const detailObj =
    p.detail && typeof p.detail === 'object' && !Array.isArray(p.detail)
      ? p.detail
      : null;
  const missingRaw = Array.isArray(p.missing_features)
    ? p.missing_features
    : detailObj && Array.isArray(detailObj.missing_features)
      ? detailObj.missing_features
      : [];
  const unexpectedRaw = Array.isArray(p.unexpected_features)
    ? p.unexpected_features
    : detailObj && Array.isArray(detailObj.unexpected_features)
      ? detailObj.unexpected_features
      : [];
  const detailMessage =
    detailObj && (detailObj.message || detailObj.error)
      ? String(detailObj.message || detailObj.error)
      : typeof p.detail === 'string'
        ? p.detail
        : typeof p.message === 'string'
          ? p.message
          : '';
  return {
    missing_features: missingRaw.map((x) => String(x)).filter(Boolean),
    unexpected_features: unexpectedRaw.map((x) => String(x)).filter(Boolean),
    detailMessage,
  };
}

export function extractValidationErrors(err: ApiError | null | undefined): ValidationErrorDetail[] {
  const payload = err?.payload;
  if (!payload || typeof payload !== 'object') return [];
  const p = payload as ApiErrorPayload;
  const raw = p.detail !== undefined ? p.detail : p.errors !== undefined ? p.errors : null;
  const out: ValidationErrorDetail[] = [];

  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      if (item && typeof item === 'object') {
        const locParts = Array.isArray(item.loc)
          ? item.loc.map(String)
          : typeof item.loc === 'string' && item.loc
            ? item.loc.split('.')
            : [];
        const locPath = locParts.join('.');
        const cleanParts = locParts.filter(
          (seg, idx) =>
            !(idx === 0 && (seg === 'body' || seg === 'query' || seg === 'path' || seg === 'header'))
        );
        const fieldName = cleanParts.length
          ? cleanParts.join('.')
          : locParts[locParts.length - 1] || item.field || '';
        const msg = item.msg || item.message || item.error || JSON.stringify(item);
        const type = item.type || '';
        out.push({
          locPath: locPath || fieldName || 'request',
          fieldName,
          msg: String(msg),
          type: String(type),
        });
      } else if (item !== null && item !== undefined) {
        out.push({ locPath: 'request', fieldName: '', msg: String(item), type: '' });
      }
    });
  } else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([k, v]) => {
      if (k === 'missing_features' || k === 'unexpected_features') return;
      const msg = Array.isArray(v)
        ? v.join('; ')
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v);
      out.push({ locPath: k, fieldName: k, msg, type: '' });
    });
  }
  return out;
}

export function formatHttpErrorDetail(
  data: unknown,
  statusText: string,
  status: number
): string {
  if (data && typeof data === 'object') {
    const obj = data as ApiErrorPayload;
    const raw =
      obj.detail !== undefined
        ? obj.detail
        : obj.message !== undefined
          ? obj.message
          : obj.error;
    if (typeof raw === 'string' && raw.trim()) return raw;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      if (typeof raw.message === 'string' && raw.message.trim()) return raw.message;
      if (typeof raw.error === 'string' && raw.error.trim()) return raw.error;
    }
    if (Array.isArray(raw) && raw.length) {
      return raw
        .map((item) => {
          if (item && typeof item === 'object') {
            const loc = Array.isArray(item.loc) ? item.loc.join('.') : item.loc || '';
            const msg = item.msg || item.message || JSON.stringify(item);
            return loc ? `${loc}: ${msg}` : msg;
          }
          return String(item);
        })
        .join('\n');
    }
    if (raw !== undefined && raw !== null) return JSON.stringify(raw);
    return JSON.stringify(data);
  }
  if (typeof data === 'string' && data.trim()) return data;
  return statusText || `HTTP ${status}`;
}

export function humanizeSchemaName(name: string): string {
  return String(name || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function extractSchemaExamples(propSchema: OpenApiSchemaObject | null | undefined): unknown[] {
  if (!propSchema || typeof propSchema !== 'object') return [];
  const raw: unknown[] = [];
  if (Array.isArray(propSchema.examples)) raw.push(...propSchema.examples);
  if (propSchema.example !== undefined && propSchema.example !== null) raw.push(propSchema.example);
  return raw.filter((v) => v !== null && v !== undefined && v !== '');
}

export function extractFieldsFromOpenApiSchema(
  schema: OpenApiSchemaObject | null,
  fallbackFields: SchemaFormField[],
  spec: OpenApiSpec | null,
  opts?: {
    initialValues?: Record<string, unknown>;
    placeholders?: Record<string, string>;
  }
): SchemaFormField[] {
  const initialValues = opts?.initialValues || {};
  if (!schema || !schema.properties || !Object.keys(schema.properties).length) {
    return fallbackFields.map((f) => {
      const initVal =
        initialValues[f.path] !== undefined
          ? initialValues[f.path]
          : initialValues[f.name];
      return {
        ...f,
        initialValue: initVal !== undefined ? initVal : f.initialValue,
      };
    });
  }

  const fields: SchemaFormField[] = [];
  function walk(nodeSchema: OpenApiSchemaObject, prefixPath: string, depth: number): void {
    if (!nodeSchema || !nodeSchema.properties) return;
    const reqSet = new Set(Array.isArray(nodeSchema.required) ? nodeSchema.required : []);
    Object.entries(nodeSchema.properties).forEach(([propName, rawProp]) => {
      const p = resolveSchemaRef(rawProp, spec) || {};
      const fullPath = prefixPath ? `${prefixPath}.${propName}` : propName;
      const isReq = reqSet.has(propName);

      if (p.type === 'object' && p.properties && depth < 2) {
        walk(p, fullPath, depth + 1);
        return;
      }

      const enumValues = Array.isArray(p.enum)
        ? p.enum.filter((v): v is string | number | boolean => v !== null && v !== undefined)
        : null;
      const inferredType =
        typeof p.type === 'string' ? p.type : enumValues ? 'string' : 'string';
      const examples = extractSchemaExamples(p);
      const defaultVal = p.default !== undefined && p.default !== null ? p.default : undefined;
      const label = p.title || humanizeSchemaName(propName);
      const isTextarea =
        inferredType === 'object' ||
        (inferredType === 'string' &&
          !enumValues &&
          /notes|goal|context|description|observation|summary|rationale|scope/i.test(propName));

      let initVal =
        initialValues[fullPath] !== undefined
          ? initialValues[fullPath]
          : initialValues[propName];
      if (initVal === undefined && defaultVal !== undefined) {
        initVal = defaultVal;
      }
      if (
        enumValues &&
        initVal !== undefined &&
        !enumValues.some((opt) => String(opt) === String(initVal))
      ) {
        initVal = undefined;
      }

      const firstEx = examples[0];
      const examplePh = firstEx !== undefined
        ? `e.g. ${typeof firstEx === 'object' ? JSON.stringify(firstEx) : String(firstEx)}`
        : '';

      fields.push({
        name: propName,
        path: fullPath,
        label,
        type: inferredType,
        required: isReq,
        nullable: Boolean(p.nullable),
        enumValues,
        examples,
        defaultVal,
        initialValue: initVal,
        description: p.description || '',
        min: p.minimum !== undefined ? p.minimum : p.exclusiveMinimum,
        max: p.maximum !== undefined ? p.maximum : p.exclusiveMaximum,
        minLength: p.minLength,
        maxLength: p.maxLength,
        step: inferredType === 'integer' ? '1' : inferredType === 'number' ? 'any' : undefined,
        isTextarea,
        placeholder: opts?.placeholders?.[propName] || examplePh,
      });
    });
  }

  walk(schema, '', 0);
  return fields;
}

export function getSelectedMaterialContext(
  selectedMaterialId: string | null,
  materials: SteelBenchRecord[] | null
): Record<string, string> {
  if (!selectedMaterialId) return {};
  const list = Array.isArray(materials) ? materials : [];
  const mat = list.find(
    (m) => (m.material_id || m.heat_id || m.grade_id || (m.id ? String(m.id) : '')) === selectedMaterialId
  );
  const out: Record<string, string> = { material_id: selectedMaterialId };
  if (mat && (mat.material_family || mat.steel_family)) {
    out.material_family = String(mat.material_family || mat.steel_family);
  }
  if (mat?.heat_id) out.heat_id = String(mat.heat_id);
  if (mat?.grade_id) out.grade_id = String(mat.grade_id);
  return out;
}

export function setNestedValue(
  target: Record<string, unknown>,
  dottedPath: string,
  val: unknown
): void {
  const parts = String(dottedPath).split('.');
  let cur: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const next = cur[parts[i]];
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      cur[parts[i]] = {};
    }
    cur = cur[parts[i]] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = val;
}

export function validateSchemaFieldValues(
  fields: SchemaFormField[],
  values: Record<string, string | boolean>,
  schema: OpenApiSchemaObject | null,
  spec: OpenApiSpec | null
): ClientValidationResult & { fieldErrors: Record<string, string> } {
  const rawValues: Record<string, unknown> = {};
  const errors: Array<{ field: string; path: string; label: string; msg: string }> = [];
  const fieldErrors: Record<string, string> = {};

  fields.forEach((f) => {
    const rawVal = values[f.path];
    const fail = (msg: string) => {
      errors.push({ field: f.name, path: f.path, label: f.label, msg });
      fieldErrors[f.path] = msg;
    };

    if (f.type === 'boolean' && (f.required || f.defaultVal !== undefined) && typeof rawVal === 'boolean') {
      setNestedValue(rawValues, f.path, rawVal);
      return;
    }

    const rawStr = typeof rawVal === 'string' ? rawVal.trim() : rawVal === true ? 'true' : rawVal === false ? 'false' : '';

    if (rawStr === '') {
      if (f.required) {
        fail(`${f.label || f.name} is required.`);
      }
      return;
    }

    if (f.type === 'number' || f.type === 'integer') {
      const num = Number(rawStr);
      if (!Number.isFinite(num)) {
        fail(`Must be a valid ${f.type}.`);
        return;
      }
      if (f.type === 'integer' && !Number.isInteger(num)) {
        fail('Must be a whole integer.');
        return;
      }
      if (f.min !== undefined && num < f.min) {
        fail(`Must be >= ${f.min}.`);
        return;
      }
      if (f.max !== undefined && num > f.max) {
        fail(`Must be <= ${f.max}.`);
        return;
      }
      setNestedValue(rawValues, f.path, num);
      return;
    }

    if (f.type === 'boolean') {
      setNestedValue(rawValues, f.path, rawStr === 'true');
      return;
    }

    if (f.type === 'object') {
      try {
        const parsed = JSON.parse(rawStr);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          fail('Must be a valid JSON object (e.g. {"key": "value"}).');
          return;
        }
        setNestedValue(rawValues, f.path, parsed);
      } catch {
        fail('Invalid JSON object syntax.');
      }
      return;
    }

    if (f.type === 'array') {
      let arr: unknown[];
      if (rawStr.startsWith('[')) {
        try {
          const parsed = JSON.parse(rawStr);
          if (!Array.isArray(parsed)) {
            fail('Must be a JSON array or comma-separated list.');
            return;
          }
          arr = parsed;
        } catch {
          fail('Invalid JSON array syntax.');
          return;
        }
      } else {
        arr = rawStr.split(',').map((x) => x.trim()).filter(Boolean);
      }
      if (f.required && !arr.length) {
        fail(`${f.label || f.name} requires at least one item.`);
        return;
      }
      if (arr.length) {
        setNestedValue(rawValues, f.path, arr);
      }
      return;
    }

    if (f.minLength !== undefined && rawStr.length < f.minLength) {
      fail(`Minimum length is ${f.minLength} characters.`);
      return;
    }
    if (f.maxLength !== undefined && rawStr.length > f.maxLength) {
      fail(`Maximum length is ${f.maxLength} characters.`);
      return;
    }
    setNestedValue(rawValues, f.path, rawStr);
  });

  if (errors.length) {
    return { valid: false, errors, fieldErrors, payload: null };
  }

  const payload =
    schema && schema.properties
      ? buildPayloadFromSchema(schema, rawValues, spec)
      : rawValues;
  return { valid: true, errors: [], fieldErrors: {}, payload };
}

export function mapServerFieldErrors(
  fields: SchemaFormField[],
  err: ApiError | null | undefined
): Record<string, string> {
  const items = extractValidationErrors(err);
  const out: Record<string, string> = {};
  if (!items.length || !fields.length) return out;
  items.forEach((item) => {
    const clean = String(item.fieldName || item.locPath || '')
      .replace(/^body\./, '')
      .toLowerCase();
    const leaf = clean.split('.').pop() || '';
    const match = fields.find(
      (f) => f.path.toLowerCase() === clean || f.name.toLowerCase() === leaf
    );
    if (match) {
      out[match.path] = item.msg;
    }
  });
  return out;
}

export function isNetworkFailure(err: ApiError | null | undefined): boolean {
  if (!err) return true;
  if (err.kind === 'http_error') return false;
  if (typeof err.status === 'number' && err.status > 0) return false;
  return (
    err.kind === 'network_unreachable' ||
    err.kind === 'timeout' ||
    err.status === 0 ||
    !err.status
  );
}

export function isDatasetNotProvisionedError(err: ApiError | null | undefined): boolean {
  if (!err || isNetworkFailure(err)) return false;
  if (err.status === 404) return true;
  const payload = err.payload && typeof err.payload === 'object' ? (err.payload as ApiErrorPayload) : null;
  const txt = [err.message, payload?.detail, payload?.message, payload?.reason]
    .filter(Boolean)
    .map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
    .join(' ')
    .toLowerCase();
  return /missing|not found|not provisioned|no such file|unavailable|does not exist|not configured/.test(
    txt
  );
}

export function extractDatasetDetail(source: unknown): string {
  if (!source) return '';
  if (typeof source === 'string') return source.trim();
  if (typeof source !== 'object') return String(source);

  const obj = source as Record<string, unknown>;
  const parts: string[] = [];

  const addPart = (v: unknown): void => {
    if (v === null || v === undefined) return;
    if (typeof v === 'string' && v.trim()) {
      parts.push(v.trim());
    } else if (Array.isArray(v)) {
      v.forEach((x) => addPart(x));
    } else if (typeof v === 'object') {
      const rec = v as Record<string, unknown>;
      [
        'message',
        'detail',
        'reason',
        'error',
        'expected_path',
        'path',
        'file_path',
        'directory',
        'maps_dir',
        'data_dir',
        'caveat',
      ].forEach((k) => {
        if (rec[k] !== undefined && rec[k] !== null) addPart(rec[k]);
      });
      if (!parts.length) {
        try {
          parts.push(JSON.stringify(rec));
        } catch {
          // ignore
        }
      }
    }
  };

  if (obj.payload && typeof obj.payload === 'object') {
    const p = obj.payload as Record<string, unknown>;
    addPart(p.detail || p.reason || p.message || p);
  } else if (typeof obj.payload === 'string' && obj.payload.trim()) {
    parts.push(obj.payload.trim());
  }

  if (!parts.length) {
    [
      'detail',
      'reason',
      'message',
      'expected_path',
      'path',
      'file_path',
      'directory',
      'maps_dir',
      'data_dir',
      'caveat',
      'limitations',
    ].forEach((k) => {
      if (obj[k] !== undefined && obj[k] !== null) addPart(obj[k]);
    });
  }

  if (!parts.length) {
    const metaPairs: string[] = [];
    ['status', 'map_count', 'record_count', 'count'].forEach((k) => {
      if (obj[k] !== undefined && obj[k] !== null) metaPairs.push(`${k}: ${String(obj[k])}`);
    });
    if (metaPairs.length) parts.push(metaPairs.join(', '));
  }

  return Array.from(new Set(parts)).join('\n');
}
