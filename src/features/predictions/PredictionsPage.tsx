import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  getRequestSchema,
  PREDICTION_ENDPOINTS,
  predictInclusion,
  predictTensileStrength,
  predictYieldStrength,
} from '@/src/api';
import {
  BackendUnavailablePanel,
  buildInitialFieldValues,
  EmptyState,
  FormattedValue,
  LoadingSkeleton,
  ModelStatusBadge,
  ProvenanceTag,
  SchemaFieldControl,
} from '@/src/components';
import { useAppState } from '@/src/hooks';
import type {
  ApiError,
  AppRouteKey,
  OpenApiSchemaObject,
  OpenApiSpec,
  SchemaFormField,
  StrengthPredictionResultEntry,
} from '@/src/types';
import { tryParseObjectValue } from '@/src/utils/formatters';
import {
  buildPayloadFromSchema,
  extractFeatureMismatchErrors,
  resolveSchemaRef,
} from '@/src/utils/validation';

export interface PredictionsPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

interface FieldMetaSpec {
  label: string;
  unit: string;
  min?: number;
  max?: number;
  step?: string;
  def?: string;
  group: string;
  enumFallback?: string[];
}

const KNOWN_FIELD_META: Record<string, FieldMetaSpec> = {
  c: { label: 'Carbon (C)', unit: 'wt.%', min: 0, max: 2.5, step: '0.001', def: '0.40', group: 'composition' },
  mn: { label: 'Manganese (Mn)', unit: 'wt.%', min: 0, max: 20, step: '0.01', def: '0.70', group: 'composition' },
  cr: { label: 'Chromium (Cr)', unit: 'wt.%', min: 0, max: 30, step: '0.01', def: '0.80', group: 'composition' },
  mo: { label: 'Molybdenum (Mo)', unit: 'wt.%', min: 0, max: 10, step: '0.01', def: '0.25', group: 'composition' },
  ni: { label: 'Nickel (Ni)', unit: 'wt.%', min: 0, max: 40, step: '0.01', def: '1.80', group: 'composition' },
  si: { label: 'Silicon (Si)', unit: 'wt.%', min: 0, max: 5, step: '0.01', def: '0.25', group: 'composition' },
  v: { label: 'Vanadium (V)', unit: 'wt.%', min: 0, max: 5, step: '0.001', def: '0.00', group: 'composition' },
  cu: { label: 'Copper (Cu)', unit: 'wt.%', min: 0, max: 5, step: '0.01', def: '0.12', group: 'composition' },
  al: { label: 'Aluminum (Al)', unit: 'wt.%', min: 0, max: 5, step: '0.001', def: '0.025', group: 'composition' },
  austenitizet: { label: 'austenitize_T', unit: '°C', min: 600, max: 1350, step: '1', def: '845', group: 'process' },
  tempert: { label: 'temper_T', unit: '°C', min: 20, max: 800, step: '1', def: '540', group: 'process' },
  quenchmedium: {
    label: 'quench_medium',
    unit: '',
    group: 'process',
    def: 'oil',
    enumFallback: ['oil', 'water', 'polymer', 'air', 'furnace'],
  },
  steelfamily: {
    label: 'steel_family',
    unit: '',
    group: 'process',
    def: 'low_alloy_steel',
    enumFallback: [
      'low_alloy_steel',
      'chromoly_steel',
      'carbon_steel',
      'tool_steel',
      'martensitic_stainless',
      'austenitic_stainless',
    ],
  },
};

const DEFAULT_STRENGTH_FIELDS: SchemaFormField[] = [
  'C', 'Mn', 'Cr', 'Mo', 'Ni', 'Si', 'V', 'Cu', 'Al',
  'austenitize_T', 'temper_T', 'quench_medium', 'steel_family',
].map((name) => {
  const m = KNOWN_FIELD_META[name.replace(/[-_]/g, '').toLowerCase()] || {
    label: name,
    unit: '',
    group: 'other',
  };
  return {
    name,
    path: name,
    label: m.label || name,
    unit: m.unit || '',
    type: m.enumFallback ? 'string' : 'number',
    enumValues: m.enumFallback || null,
    min: m.min,
    max: m.max,
    step: m.step || 'any',
    required: true,
    def: m.def !== undefined ? m.def : '',
    group: m.group || 'other',
  };
});

const INCLUSION_FEATURE_ELEMENTS = [
  'C', 'N', 'O', 'F', 'Na', 'Mg', 'Al', 'Si', 'S', 'K', 'Ca', 'Ti', 'Cr', 'Mn', 'Fe', 'La', 'Ce',
];

const DEFAULT_INCLUSION_FIELDS: SchemaFormField[] = INCLUSION_FEATURE_ELEMENTS.map((name) => ({
  name,
  path: `features.${name}`,
  label: name,
  unit: 'wt.%',
  type: 'number',
  enumValues: null,
  min: 0,
  step: 'any',
  required: true,
  def: '',
  group: 'inclusion',
}));

function extractStrengthFieldsFromSchema(
  schema: OpenApiSchemaObject | null,
  fallbackFields: SchemaFormField[],
  spec: OpenApiSpec | null
): { fields: SchemaFormField[]; fromSchema: boolean } {
  if (!schema || !schema.properties || !Object.keys(schema.properties).length) {
    return { fields: fallbackFields, fromSchema: false };
  }
  const list: SchemaFormField[] = [];
  const seenPaths = new Set<string>();

  function walkProps(objSchema: OpenApiSchemaObject, prefix: string): void {
    const reqSet = new Set(Array.isArray(objSchema.required) ? objSchema.required : []);
    Object.entries(objSchema.properties || {}).forEach(([propName, rawProp]) => {
      const ps = resolveSchemaRef(rawProp, spec) || {};
      const fullPath = prefix ? `${prefix}.${propName}` : propName;
      if (ps.type === 'object' && ps.properties && Object.keys(ps.properties).length) {
        walkProps(ps, fullPath);
        return;
      }
      if (seenPaths.has(fullPath)) return;
      seenPaths.add(fullPath);
      const normKey = propName.replace(/[-_]/g, '').toLowerCase();
      const meta = KNOWN_FIELD_META[normKey];
      const type = typeof ps.type === 'string' ? ps.type : Array.isArray(ps.enum) ? 'string' : 'string';
      const enumValues = Array.isArray(ps.enum)
        ? ps.enum.filter((v): v is string | number | boolean => v !== null && v !== undefined)
        : meta?.enumFallback && type === 'string' && !ps.format
          ? meta.enumFallback
          : null;
      const min =
        ps.minimum !== undefined
          ? ps.minimum
          : ps.exclusiveMinimum !== undefined
            ? ps.exclusiveMinimum
            : meta?.min;
      const max =
        ps.maximum !== undefined
          ? ps.maximum
          : ps.exclusiveMaximum !== undefined
            ? ps.exclusiveMaximum
            : meta?.max;
      const step = type === 'integer' ? '1' : meta?.step || (type === 'number' ? 'any' : '');
      let defVal: unknown =
        ps.default !== undefined ? ps.default : ps.example !== undefined ? ps.example : meta?.def;
      if (defVal === undefined) {
        if (enumValues && enumValues.length) defVal = enumValues[0];
        else if (type === 'boolean') defVal = false;
        else if (type === 'number' || type === 'integer') defVal = '0';
        else defVal = '';
      }
      list.push({
        name: propName,
        path: fullPath,
        label: meta?.label && propName.length <= 2 ? meta.label : propName,
        unit: meta?.unit || '',
        type,
        enumValues,
        min,
        max,
        step,
        required: reqSet.has(propName),
        nullable: Boolean(ps.nullable),
        def: defVal,
        description: ps.description || '',
        group: meta?.group || 'other',
      });
    });
  }

  walkProps(schema, '');
  return { fields: list.length ? list : fallbackFields, fromSchema: list.length > 0 };
}

function mergeSchemaFieldLists(
  primaryFields: SchemaFormField[],
  secondaryFields: SchemaFormField[]
): SchemaFormField[] {
  const merged = primaryFields.slice();
  const seen = new Set(merged.map((f) => f.path));
  secondaryFields.forEach((f) => {
    if (!seen.has(f.path)) {
      seen.add(f.path);
      merged.push(f);
    }
  });
  return merged;
}

function validateSimpleFields(
  fields: SchemaFormField[],
  values: Record<string, string | boolean>
): { valid: boolean; rawValues: Record<string, unknown>; fieldErrors: Record<string, string> } {
  const rawValues: Record<string, unknown> = {};
  const fieldErrors: Record<string, string> = {};
  let valid = true;

  fields.forEach((f) => {
    const raw = values[f.path];
    if (f.type === 'boolean') {
      const bVal = raw === true || raw === 'true';
      rawValues[f.path] = bVal;
      rawValues[f.name] = bVal;
      return;
    }
    const rawStr = typeof raw === 'string' ? raw.trim() : '';
    if (f.type === 'number' || f.type === 'integer') {
      if (rawStr === '') {
        if (f.required) {
          fieldErrors[f.path] = `Required ${f.type}`;
          valid = false;
        }
        return;
      }
      const num = Number(rawStr);
      const badInt = f.type === 'integer' && !Number.isInteger(num);
      const belowMin = f.min !== undefined && num < f.min;
      const aboveMax = f.max !== undefined && num > f.max;
      if (!Number.isFinite(num) || badInt || belowMin || aboveMax) {
        if (badInt) fieldErrors[f.path] = 'Must be an integer';
        else if (f.min !== undefined && f.max !== undefined)
          fieldErrors[f.path] = `Range: ${f.min}–${f.max}${f.unit ? ` ${f.unit}` : ''}`;
        else if (f.min !== undefined) fieldErrors[f.path] = `Minimum: ${f.min}`;
        else if (f.max !== undefined) fieldErrors[f.path] = `Maximum: ${f.max}`;
        else fieldErrors[f.path] = 'Invalid number';
        valid = false;
      } else {
        rawValues[f.path] = num;
        rawValues[f.name] = num;
      }
      return;
    }
    if (rawStr === '' && f.required) {
      fieldErrors[f.path] = 'Required field';
      valid = false;
      return;
    }
    if (rawStr !== '') {
      rawValues[f.path] = rawStr;
      rawValues[f.name] = rawStr;
    }
  });

  return { valid, rawValues, fieldErrors };
}

export function PredictionsPage({ onNavigate }: PredictionsPageProps) {
  const {
    clientConfig,
    openapi,
    models,
    cache,
    lastPrediction,
    setLastPrediction,
    lastInclusion,
    setLastInclusion,
    showToast,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<'strength' | 'inclusion'>('strength');

  const getModelAvailability = useCallback(
    (name: string) => {
      if (!models.loaded) {
        return { known: false, available: true, status: 'unknown', error: null as string | null };
      }
      const m = models.byName[name];
      if (!m) {
        return {
          known: true,
          available: false,
          status: 'not available',
          error: 'Model not present in GET /api/v1/models',
        };
      }
      return {
        known: true,
        available: m.isAvailable,
        status: m.status,
        error: m.error,
      };
    },
    [models]
  );

  // Strength tab schemas & fields
  const tensileInfo = getModelAvailability('tensile_strength');
  const yieldInfo = getModelAvailability('yield_strength');
  const bothBlocked = models.loaded && !tensileInfo.available && !yieldInfo.available;

  const tensileSchema = useMemo(
    () => getRequestSchema(openapi.spec, 'POST', PREDICTION_ENDPOINTS.tensile_strength),
    [openapi.spec]
  );
  const yieldSchema = useMemo(
    () => getRequestSchema(openapi.spec, 'POST', PREDICTION_ENDPOINTS.yield_strength),
    [openapi.spec]
  );

  const { activeStrengthFields, schemaSynced } = useMemo(() => {
    const tExt = extractStrengthFieldsFromSchema(
      tensileSchema,
      DEFAULT_STRENGTH_FIELDS,
      openapi.spec
    );
    const yExt = extractStrengthFieldsFromSchema(
      yieldSchema,
      DEFAULT_STRENGTH_FIELDS,
      openapi.spec
    );
    const fields =
      tExt.fromSchema || yExt.fromSchema
        ? mergeSchemaFieldLists(
            tExt.fromSchema ? tExt.fields : [],
            yExt.fromSchema ? yExt.fields : []
          )
        : DEFAULT_STRENGTH_FIELDS;
    return {
      activeStrengthFields: fields,
      schemaSynced: tExt.fromSchema || yExt.fromSchema,
    };
  }, [tensileSchema, yieldSchema, openapi.spec]);

  const [strengthValues, setStrengthValues] = useState<Record<string, string | boolean>>(
    () => buildInitialFieldValues(activeStrengthFields)
  );
  const [strengthErrors, setStrengthErrors] = useState<Record<string, string>>({});
  const [strengthLoading, setStrengthLoading] = useState(false);
  const [prefillMatId, setPrefillMatId] = useState('');

  useEffect(() => {
    setStrengthValues((prev) => buildInitialFieldValues(activeStrengthFields, prev));
  }, [activeStrengthFields]);

  const compFields = activeStrengthFields.filter((f) => f.group === 'composition');
  const procFields = activeStrengthFields.filter((f) => f.group === 'process');
  const otherFields = activeStrengthFields.filter(
    (f) => f.group !== 'composition' && f.group !== 'process'
  );

  const mats = useMemo(() => cache.materials || [], [cache.materials]);

  const handlePrefillMaterial = (selectedId: string) => {
    setPrefillMatId(selectedId);
    if (!selectedId) return;
    const m = mats.find(
      (x) => (x.material_id || x.heat_id || x.grade_id || x.id) === selectedId
    );
    if (!m) return;
    const comp =
      tryParseObjectValue(m.chemical_composition) ||
      tryParseObjectValue(m.composition_wt_pct) ||
      {};
    const proc =
      tryParseObjectValue(m.default_process) ||
      tryParseObjectValue(m.process_history) ||
      {};
    const sourceLookup: Record<string, unknown> = {};
    if (m.steel_family || m.material_family) {
      const fam = m.steel_family || m.material_family;
      sourceLookup.steel_family = fam;
      sourceLookup.steelfamily = fam;
    }
    Object.entries(comp).forEach(([k, v]) => {
      if (v !== null && v !== undefined) {
        sourceLookup[k] = v;
        sourceLookup[k.replace(/[-_]/g, '').toLowerCase()] = v;
      }
    });
    Object.entries(proc).forEach(([k, v]) => {
      if (v !== null && v !== undefined) {
        sourceLookup[k] = v;
        sourceLookup[k.replace(/[-_]/g, '').toLowerCase()] = v;
      }
    });

    setStrengthValues((prev) => {
      const next = { ...prev };
      activeStrengthFields.forEach((f) => {
        const norm = f.name.replace(/[-_]/g, '').toLowerCase();
        const v = Object.prototype.hasOwnProperty.call(sourceLookup, f.name)
          ? sourceLookup[f.name]
          : sourceLookup[norm];
        if (v !== undefined && v !== null) {
          next[f.path] = typeof v === 'boolean' ? v : String(v);
        }
      });
      return next;
    });
    showToast(`Loaded inputs from ${selectedId} (missing values preserved)`, 'ok');
  };

  const handleRunStrength = async (
    mode: 'both' | 'tensile_strength' | 'yield_strength'
  ) => {
    const check = validateSimpleFields(activeStrengthFields, strengthValues);
    if (!check.valid) {
      setStrengthErrors(check.fieldErrors);
      showToast('Fix highlighted input validation errors before submitting.', 'error');
      return;
    }
    setStrengthErrors({});
    setStrengthLoading(true);

    const targets: Array<'tensile_strength' | 'yield_strength'> =
      mode === 'both' ? ['tensile_strength', 'yield_strength'] : [mode];

    const fallbackSchema: OpenApiSchemaObject = {
      properties: Object.fromEntries(
        activeStrengthFields.map((f) => [f.name, { type: f.type as OpenApiSchemaObject['type'] }])
      ),
    };

    const results: StrengthPredictionResultEntry[] = [];
    for (const mName of targets) {
      const endpoint = PREDICTION_ENDPOINTS[mName];
      const reqSchema = mName === 'tensile_strength' ? tensileSchema : yieldSchema;
      const bodyPayload = buildPayloadFromSchema(
        reqSchema || fallbackSchema,
        check.rawValues,
        openapi.spec
      );
      try {
        const data =
          mName === 'tensile_strength'
            ? await predictTensileStrength(clientConfig, bodyPayload)
            : await predictYieldStrength(clientConfig, bodyPayload);
        results.push({ ok: true, model: mName, endpoint, data });
      } catch (err) {
        results.push({ ok: false, model: mName, endpoint, err: err as ApiError });
      }
    }

    setLastPrediction(results);
    setStrengthLoading(false);
    if (results.some((r) => r.ok)) {
      showToast(
        targets.length > 1
          ? 'Strength predictions completed.'
          : 'Strength prediction completed.',
        'ok'
      );
    }
  };

  // Inclusion Classifier state
  const incInfo = getModelAvailability('inclusion_classifier');
  const incBlocked = models.loaded && !incInfo.available;
  const incEndpoint = PREDICTION_ENDPOINTS.inclusion_classifier;
  const incSchema = useMemo(
    () => getRequestSchema(openapi.spec, 'POST', incEndpoint),
    [openapi.spec, incEndpoint]
  );

  const activeInclusionFields = useMemo(() => {
    const featSchema =
      incSchema?.properties?.features
        ? resolveSchemaRef(incSchema.properties.features, openapi.spec)
        : null;
    const schemaHasNestedFeatures = Boolean(
      featSchema?.properties && Object.keys(featSchema.properties).length
    );

    const optionalMaterialIdField: SchemaFormField = {
      name: 'material_id',
      path: 'material_id',
      label: 'material_id',
      unit: 'optional',
      type: 'string',
      required: false,
      nullable: true,
      def: '',
      description: 'Optional material identifier (omitted if blank).',
    };

    let list: SchemaFormField[];
    if (schemaHasNestedFeatures && featSchema?.properties) {
      const featReqSet = new Set(
        Array.isArray(featSchema.required) ? featSchema.required : []
      );
      const topReqSet = new Set(
        Array.isArray(incSchema?.required) ? incSchema.required : []
      );
      list = Object.entries(featSchema.properties).map(([propName, rawProp]) => {
        const ps = resolveSchemaRef(rawProp, openapi.spec) || {};
        return {
          name: propName,
          path: `features.${propName}`,
          label: propName,
          unit: 'wt.%',
          type: 'number',
          enumValues: null,
          min: ps.minimum !== undefined ? ps.minimum : 0,
          max: ps.maximum !== undefined ? ps.maximum : undefined,
          step: 'any',
          required: featReqSet.size ? featReqSet.has(propName) : true,
          nullable: Boolean(ps.nullable),
          def: '',
          description: ps.description || '',
          group: 'inclusion',
        };
      });
      Object.entries(incSchema?.properties || {}).forEach(([k, rawProp]) => {
        if (k === 'features') return;
        const ps = resolveSchemaRef(rawProp, openapi.spec) || {};
        list.push({
          name: k,
          path: k,
          label: k,
          unit: topReqSet.has(k) ? '' : 'optional',
          type: typeof ps.type === 'string' ? ps.type : 'string',
          required: topReqSet.has(k),
          nullable: Boolean(ps.nullable),
          def: '',
          description: ps.description || '',
        });
      });
    } else {
      list = DEFAULT_INCLUSION_FIELDS.slice();
      if (incSchema?.properties) {
        const reqSet = new Set(
          Array.isArray(incSchema.required) ? incSchema.required : []
        );
        Object.entries(incSchema.properties).forEach(([k, rawProp]) => {
          if (k === 'features') return;
          const ps = resolveSchemaRef(rawProp, openapi.spec) || {};
          list.push({
            name: k,
            path: k,
            label: k,
            unit: reqSet.has(k) ? '' : 'optional',
            type: typeof ps.type === 'string' ? ps.type : 'string',
            required: reqSet.has(k),
            nullable: Boolean(ps.nullable),
            def: '',
            description: ps.description || '',
          });
        });
      }
    }

    if (!list.some((f) => f.name === 'material_id')) {
      list.push(optionalMaterialIdField);
    }
    return list;
  }, [incSchema, openapi.spec]);

  const featureFields = useMemo(
    () => activeInclusionFields.filter((f) => f.name !== 'material_id'),
    [activeInclusionFields]
  );
  const topInclusionFields = useMemo(
    () => activeInclusionFields.filter((f) => f.name === 'material_id'),
    [activeInclusionFields]
  );

  const [incValues, setIncValues] = useState<Record<string, string | boolean>>(() =>
    buildInitialFieldValues(activeInclusionFields)
  );
  const [incErrors, setIncErrors] = useState<Record<string, string>>({});
  const [incLoading, setIncLoading] = useState(false);
  const [incApiError, setIncApiError] = useState<ApiError | null>(null);

  useEffect(() => {
    setIncValues((prev) => buildInitialFieldValues(activeInclusionFields, prev));
  }, [activeInclusionFields]);

  const executeInclusionSubmit = useCallback(async () => {
    if (incBlocked) return;
    setIncApiError(null);
    const check = validateSimpleFields(activeInclusionFields, incValues);
    if (!check.valid) {
      setIncErrors(check.fieldErrors);
      showToast(
        `Complete all ${featureFields.length} required element features before submitting.`,
        'error'
      );
      return;
    }
    setIncErrors({});
    setIncLoading(true);

    const featuresObj: Record<string, number> = {};
    let materialIdVal = '';
    activeInclusionFields.forEach((f) => {
      const val =
        check.rawValues[f.path] !== undefined
          ? check.rawValues[f.path]
          : check.rawValues[f.name];
      if (f.name === 'material_id') {
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          materialIdVal = String(val).trim();
        }
        return;
      }
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        const num = Number(val);
        if (Number.isFinite(num)) {
          featuresObj[f.name] = num;
        }
      }
    });

    try {
      const data = await predictInclusion(clientConfig, {
        features: featuresObj,
        ...(materialIdVal ? { material_id: materialIdVal } : {}),
      });
      setLastInclusion(data);
      showToast('Inclusion classification completed.', 'ok');
    } catch (err) {
      const apiErr = err as ApiError;
      const mismatch = extractFeatureMismatchErrors(apiErr);
      if (mismatch.missing_features.length) {
        const extraErrs: Record<string, string> = {};
        mismatch.missing_features.forEach((featName) => {
          extraErrs[`features.${featName}`] = 'Missing required feature';
        });
        setIncErrors((prev) => ({ ...prev, ...extraErrs }));
      }
      setIncApiError(apiErr);
    } finally {
      setIncLoading(false);
    }
  }, [incBlocked, activeInclusionFields, incValues, featureFields.length, clientConfig, setLastInclusion, showToast]);

  const handleInclusionSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeInclusionSubmit();
  };

  return (
    <div className="stack-md">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Property &amp; Inclusion Predictions</h1>
          <div className="text-secondary">
            Execute promoted MAT-X production models (tensile_strength, yield_strength, inclusion_classifier). Outputs are computational inferences, not experimental measurements.
          </div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          className="tab-btn"
          role="tab"
          aria-selected={activeTab === 'strength'}
          onClick={() => setActiveTab('strength')}
        >
          Tensile &amp; Yield Strength
        </button>
        <button
          type="button"
          className="tab-btn"
          role="tab"
          aria-selected={activeTab === 'inclusion'}
          onClick={() => setActiveTab('inclusion')}
        >
          Inclusion Classifier
        </button>
      </div>

      {activeTab === 'strength' ? (
        <div className="stack-md">
          <div className="panel" style={{ padding: '12px 16px' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '16px',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div className="meta-line">
                <span className="mono" style={{ fontWeight: 600 }}>
                  tensile_strength
                </span>
                <span className="text-caption mono">
                  → POST {PREDICTION_ENDPOINTS.tensile_strength}
                </span>
                {models.loaded ? (
                  <ModelStatusBadge status={tensileInfo.status} />
                ) : (
                  <span className="prov-tag">registry not loaded</span>
                )}
                <span className="text-caption mono">
                  Error: {tensileInfo.error || 'N/A'}
                </span>
              </div>
              <div className="meta-line">
                <span className="mono" style={{ fontWeight: 600 }}>
                  yield_strength
                </span>
                <span className="text-caption mono">
                  → POST {PREDICTION_ENDPOINTS.yield_strength}
                </span>
                {models.loaded ? (
                  <ModelStatusBadge status={yieldInfo.status} />
                ) : (
                  <span className="prov-tag">registry not loaded</span>
                )}
                <span className="text-caption mono">
                  Error: {yieldInfo.error || 'N/A'}
                </span>
              </div>
            </div>
            {(!tensileInfo.available || !yieldInfo.available) && models.loaded ? (
              <div
                className="notice-box notice-warn"
                style={{ marginTop: '10px', fontSize: '12px' }}
              >
                One or more strength models are not available in GET /api/v1/models.
                Controls for unavailable models are disabled.
              </div>
            ) : null}
          </div>

          <div className="grid-split-wide">
            <form className="panel stack-md" noValidate>
              <div className="panel-header">
                <div>
                  <h2 className="h3">
                    {activeStrengthFields.length}-Feature Input Specification
                  </h2>
                  <div className="text-caption mono">
                    {schemaSynced
                      ? 'Schema fields loaded from /openapi.json'
                      : 'Default schema (connect backend to sync /openapi.json)'}
                  </div>
                </div>
                {mats.length ? (
                  <select
                    className="select prefill-select"
                    style={{ width: 'auto', minWidth: '190px', maxWidth: '100%' }}
                    aria-label="Prefill from loaded material"
                    disabled={bothBlocked}
                    value={prefillMatId}
                    onChange={(e) => handlePrefillMaterial(e.target.value)}
                  >
                    <option value="">Load from material...</option>
                    {mats.map((m, idx) => {
                      const mid = String(
                        m.material_id || m.heat_id || m.grade_id || m.id || ''
                      );
                      const label =
                        m.grade_id && m.heat_id
                          ? `${m.grade_id} (${m.heat_id})`
                          : mid;
                      return mid ? (
                        <option key={`${mid}-${idx}`} value={mid}>
                          {label}
                        </option>
                      ) : null;
                    })}
                  </select>
                ) : null}
              </div>

              {compFields.length ? (
                <div className="stack-sm">
                  <div className="text-label">Chemical Composition (wt.%)</div>
                  <div className="form-grid">
                    {compFields.map((f) => (
                      <SchemaFieldControl
                        key={f.path}
                        prefix="str"
                        field={f}
                        value={strengthValues[f.path]}
                        error={strengthErrors[f.path]}
                        disabled={bothBlocked}
                        onChange={(path, val) => {
                          setStrengthValues((prev) => ({ ...prev, [path]: val }));
                          setStrengthErrors((prev) => {
                            if (!prev[path]) return prev;
                            const next = { ...prev };
                            delete next[path];
                            return next;
                          });
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {procFields.length ? (
                <div className="stack-sm">
                  <div className="text-label">
                    Heat Treatment &amp; Categorical Parameters
                  </div>
                  <div className="form-grid-2">
                    {procFields.map((f) => (
                      <SchemaFieldControl
                        key={f.path}
                        prefix="str"
                        field={f}
                        value={strengthValues[f.path]}
                        error={strengthErrors[f.path]}
                        disabled={bothBlocked}
                        onChange={(path, val) => {
                          setStrengthValues((prev) => ({ ...prev, [path]: val }));
                          setStrengthErrors((prev) => {
                            if (!prev[path]) return prev;
                            const next = { ...prev };
                            delete next[path];
                            return next;
                          });
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {otherFields.length ? (
                <div className="stack-sm">
                  <div className="text-label">Request Schema Parameters</div>
                  <div className="form-grid">
                    {otherFields.map((f) => (
                      <SchemaFieldControl
                        key={f.path}
                        prefix="str"
                        field={f}
                        value={strengthValues[f.path]}
                        error={strengthErrors[f.path]}
                        disabled={bothBlocked}
                        onChange={(path, val) => {
                          setStrengthValues((prev) => ({ ...prev, [path]: val }));
                          setStrengthErrors((prev) => {
                            if (!prev[path]) return prev;
                            const next = { ...prev };
                            delete next[path];
                            return next;
                          });
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                  paddingTop: '4px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-accent"
                  disabled={!tensileInfo.available || !yieldInfo.available || strengthLoading}
                  onClick={() => void handleRunStrength('both')}
                >
                  Predict Tensile &amp; Yield
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!tensileInfo.available || strengthLoading}
                  onClick={() => void handleRunStrength('tensile_strength')}
                >
                  Tensile Only
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!yieldInfo.available || strengthLoading}
                  onClick={() => void handleRunStrength('yield_strength')}
                >
                  Yield Only
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={bothBlocked || strengthLoading}
                  onClick={() => {
                    setStrengthValues(buildInitialFieldValues(activeStrengthFields));
                    setStrengthErrors({});
                    setPrefillMatId('');
                  }}
                >
                  Reset
                </button>
              </div>
            </form>

            <div className="panel stack-md">
              {strengthLoading ? (
                <LoadingSkeleton lines={4} />
              ) : lastPrediction ? (
                <>
                  <div className="panel-header">
                    <h2 className="h3">Prediction Output</h2>
                    <ProvenanceTag value="DERIVED_VALUE" />
                  </div>
                  <div className="stack-md">
                    {lastPrediction.map((item) => {
                      if (!item.ok) {
                        return (
                          <BackendUnavailablePanel
                            key={item.model}
                            err={item.err}
                            contextLabel={`Model ${item.model} prediction (${
                              item.endpoint || PREDICTION_ENDPOINTS[item.model]
                            }) failed.`}
                            onRetry={() => void handleRunStrength(item.model)}
                            onNavigate={onNavigate}
                          />
                        );
                      }
                      const d = item.data || {};
                      const val =
                        d.predicted_value !== undefined
                          ? d.predicted_value
                          : d.prediction !== undefined
                            ? d.prediction
                            : d.value;
                      return (
                        <div key={item.model} className="panel-recessed stack-sm">
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'baseline',
                              flexWrap: 'wrap',
                              gap: '8px',
                            }}
                          >
                            <span className="mono" style={{ fontWeight: 600 }}>
                              {d.model || item.model}
                            </span>
                            <ProvenanceTag
                              value={d.provenance_classification || 'DERIVED_VALUE'}
                            />
                          </div>
                          <div
                            style={{ fontSize: '28px', fontWeight: 600 }}
                            className="mono tabular"
                          >
                            <FormattedValue val={val} unit={d.unit || 'MPa'} />
                          </div>
                          {d.applicability ? (
                            <div
                              className="text-secondary"
                              style={{ fontSize: '12px' }}
                            >
                              <strong>Applicability:</strong>{' '}
                              {typeof d.applicability === 'string'
                                ? d.applicability
                                : JSON.stringify(d.applicability)}
                            </div>
                          ) : null}
                          {d.limitations ? (
                            <div className="text-caption">
                              {Array.isArray(d.limitations)
                                ? d.limitations.join('; ')
                                : String(d.limitations)}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    <div
                      className="notice-box notice-info"
                      style={{ fontSize: '12px' }}
                    >
                      <strong>Scientific Boundary:</strong> Returned values are
                      computational predictions only. Prediction intervals and
                      applicability bounds are displayed only when explicitly returned
                      by the backend endpoint.
                    </div>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No prediction submitted"
                  description={`Validate the input features and submit to query ${PREDICTION_ENDPOINTS.tensile_strength} or ${PREDICTION_ENDPOINTS.yield_strength}.`}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <div className="panel" style={{ padding: '12px 16px' }}>
            <div className="meta-line">
              <span className="mono" style={{ fontWeight: 600 }}>
                inclusion_classifier
              </span>
              <span className="text-caption mono">→ POST {incEndpoint}</span>
              {models.loaded ? (
                <ModelStatusBadge status={incInfo.status} />
              ) : (
                <span className="prov-tag">registry not loaded</span>
              )}
              <span className="text-caption mono">
                Error: {incInfo.error || 'N/A'}
              </span>
            </div>
            {incBlocked ? (
              <div
                className="notice-box notice-warn"
                style={{ marginTop: '10px', fontSize: '12px' }}
              >
                inclusion_classifier status is "{incInfo.status}". Prediction form
                is disabled until the model is available.
              </div>
            ) : null}
          </div>

          <div className="grid-split-wide">
            <form
              className="panel stack-md"
              onSubmit={handleInclusionSubmit}
              noValidate
            >
              <div className="panel-header">
                <div>
                  <h2 className="h3">
                    Inclusion Element Composition ({featureFields.length} Required Features)
                  </h2>
                  <div className="text-caption mono">
                    All {featureFields.length} element values required (wt.%). Payload:{' '}
                    {`{"features": {${featureFields.map((f) => f.name).join(', ')}}, "material_id"?: string}`}
                  </div>
                </div>
              </div>
              <div className="form-grid">
                {featureFields.map((f) => (
                  <SchemaFieldControl
                    key={f.path}
                    prefix="inc"
                    field={f}
                    value={incValues[f.path]}
                    error={incErrors[f.path]}
                    disabled={incBlocked}
                    onChange={(path, val) => {
                      setIncValues((prev) => ({ ...prev, [path]: val }));
                      setIncErrors((prev) => {
                        if (!prev[path]) return prev;
                        const next = { ...prev };
                        delete next[path];
                        return next;
                      });
                    }}
                  />
                ))}
              </div>
              {topInclusionFields.length ? (
                <div className="form-grid-2">
                  {topInclusionFields.map((f) => (
                    <SchemaFieldControl
                      key={f.path}
                      prefix="inc"
                      field={f}
                      value={incValues[f.path]}
                      error={incErrors[f.path]}
                      disabled={incBlocked}
                      onChange={(path, val) => {
                        setIncValues((prev) => ({ ...prev, [path]: val }));
                        setIncErrors((prev) => {
                          if (!prev[path]) return prev;
                          const next = { ...prev };
                          delete next[path];
                          return next;
                        });
                      }}
                    />
                  ))}
                </div>
              ) : null}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                  paddingTop: '4px',
                }}
              >
                <button
                  type="submit"
                  className="btn btn-accent"
                  disabled={incBlocked || incLoading}
                >
                  Run Inclusion Classifier
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={incBlocked || incLoading}
                  onClick={() => {
                    setIncValues(buildInitialFieldValues(activeInclusionFields));
                    setIncErrors({});
                  }}
                >
                  Clear
                </button>
              </div>
            </form>

            <div className="panel stack-md">
              {incLoading ? (
                <LoadingSkeleton lines={4} />
              ) : incApiError ? (
                <BackendUnavailablePanel
                  err={incApiError}
                  contextLabel={`Inclusion classifier request (${incEndpoint}) failed.`}
                  onRetry={() => void executeInclusionSubmit()}
                  onNavigate={onNavigate}
                />
              ) : lastInclusion ? (
                <>
                  <div className="panel-header">
                    <h2 className="h3">Classification Output</h2>
                    <ProvenanceTag value="DERIVED_VALUE" />
                  </div>
                  <div className="kv-grid">
                    <div className="kv-item">
                      <div className="kv-key">predicted_class</div>
                      <div className="kv-val mono" style={{ fontWeight: 600 }}>
                        {lastInclusion.predicted_class ||
                          lastInclusion.classification ||
                          'N/A'}
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">classification</div>
                      <div className="kv-val">
                        {lastInclusion.classification || 'N/A'}
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-key">model</div>
                      <div className="kv-val mono">
                        {lastInclusion.model || 'inclusion_classifier'}
                      </div>
                    </div>
                  </div>
                  <div className="stack-sm">
                    <div className="text-label">Class Probabilities</div>
                    {Object.keys(lastInclusion.probabilities || {}).length ? (
                      Object.entries(lastInclusion.probabilities || {})
                        .sort((a, b) => b[1] - a[1])
                        .map(([cls, p], i) => {
                          const pct = Math.max(
                            0,
                            Math.min(100, Number(p) * 100)
                          ).toFixed(1);
                          return (
                            <div key={cls} className="prob-row">
                              <span className="mono">{cls}</span>
                              <div className="prob-track">
                                <div
                                  className={`prob-fill${i === 0 ? ' is-top' : ''}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span
                                className="mono tabular"
                                style={{ textAlign: 'right' }}
                              >
                                {pct}%
                              </span>
                            </div>
                          );
                        })
                    ) : (
                      <div className="text-secondary">
                        No probability breakdown returned.
                      </div>
                    )}
                  </div>
                  <div
                    className="notice-box notice-warn"
                    style={{ fontSize: '12px' }}
                  >
                    <strong>Experimental Confirmation Required:</strong>{' '}
                    Computational inclusion classification is not experimental phase
                    identification. Confirm via SEM-EDS or metallography before
                    material disposition.
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No inclusion classification run"
                  description={`Enter all ${featureFields.length} element measurements (wt.%) and submit to query ${incEndpoint}.`}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
