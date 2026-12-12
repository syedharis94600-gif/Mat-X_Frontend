import type {
  ApiError,
  DatasetQueryResponse,
  EngineeringReportResponse,
  EvidenceRecord,
  FatigueResponsePoint,
  HealthResponse,
  IdentityCandidatesResponse,
  InclusionClassificationResponse,
  LocalDatasetFile,
  MaterialStateReconstructionResponse,
  MicrostructureMap,
  MicrostructureMapFeaturesResponse,
  MicrostructureProvenance,
  ModelsResponsePayload,
  OpenApiSpec,
  ProcessHistoryRecord,
  SteelBenchRecord,
  StrengthPredictionResponse,
} from '@/src/types';

export const PREDICTION_ENDPOINTS = {
  tensile_strength: '/api/v1/predict/tensile-strength',
  yield_strength: '/api/v1/predict/yield-strength',
  inclusion_classifier: '/api/v1/predict/inclusion',
} as const;

interface DemoFixturesStore {
  health: HealthResponse;
  openapi: OpenApiSpec;
  models: ModelsResponsePayload;
  materials: SteelBenchRecord[];
  evidence: EvidenceRecord[];
  microstructureMaps: MicrostructureMap[];
  microstructureProvenance: MicrostructureProvenance;
  microstructureFeatures: Record<string, MicrostructureMapFeaturesResponse>;
  processHistory: ProcessHistoryRecord[];
  fatigueResponse: FatigueResponsePoint[];
  datasetsBySource: {
    steelbench: {
      scientific_notice: string;
      records: SteelBenchRecord[];
    };
    localFiles: LocalDatasetFile[];
    localRecordsByFile: Record<string, Array<Record<string, unknown>>>;
    jarvis: {
      scientific_notice: string;
      records: Array<Record<string, unknown> & { elements?: string[]; formula?: string }>;
    };
    aflow: {
      scientific_notice: string;
      records: Array<Record<string, unknown> & { elements?: string[]; compound?: string }>;
    };
    zenodo: {
      scientific_notice: string;
      records: Array<Record<string, unknown>>;
    };
  };
  computePrediction: (
    modelName: 'tensile_strength' | 'yield_strength' | 'inclusion_classifier',
    payload: Record<string, unknown>
  ) => StrengthPredictionResponse | InclusionClassificationResponse;
  reconstructState: (payload: Record<string, unknown>) => MaterialStateReconstructionResponse;
  identityCandidates: (payload: Record<string, unknown>) => IdentityCandidatesResponse;
}

export const DEMO_FIXTURES: DemoFixturesStore = {
  health: {
    status: 'healthy',
    service: 'mat-x-backend-fixture',
    api_prefix: '/api/v1',
    database_status: 'connected',
    models_loaded: ['tensile_strength', 'yield_strength', 'inclusion_classifier'],
    checked_at: '2026-11-29T11:15:00Z',
  },
  openapi: {
    openapi: '3.1.0',
    info: { title: 'MAT-X Materials Engineering API (Demo Fixture)', version: '1.0.0-fixture' },
    components: {
      schemas: {
        StrengthPredictionRequest: {
          type: 'object',
          required: [
            'C',
            'Mn',
            'Cr',
            'Mo',
            'Ni',
            'Si',
            'V',
            'Cu',
            'Al',
            'austenitize_T',
            'temper_T',
            'quench_medium',
            'steel_family',
          ],
          properties: {
            C: { type: 'number', minimum: 0, maximum: 2.5, default: 0.4 },
            Mn: { type: 'number', minimum: 0, maximum: 20, default: 0.7 },
            Cr: { type: 'number', minimum: 0, maximum: 30, default: 0.8 },
            Mo: { type: 'number', minimum: 0, maximum: 10, default: 0.25 },
            Ni: { type: 'number', minimum: 0, maximum: 40, default: 1.8 },
            Si: { type: 'number', minimum: 0, maximum: 5, default: 0.25 },
            V: { type: 'number', minimum: 0, maximum: 5, default: 0.0 },
            Cu: { type: 'number', minimum: 0, maximum: 5, default: 0.12 },
            Al: { type: 'number', minimum: 0, maximum: 5, default: 0.025 },
            austenitize_T: { type: 'number', minimum: 600, maximum: 1350, default: 845 },
            temper_T: { type: 'number', minimum: 20, maximum: 800, default: 540 },
            quench_medium: {
              type: 'string',
              enum: ['oil', 'water', 'polymer', 'air', 'furnace'],
              default: 'oil',
            },
            steel_family: {
              type: 'string',
              enum: [
                'low_alloy_steel',
                'chromoly_steel',
                'carbon_steel',
                'tool_steel',
                'martensitic_stainless',
                'austenitic_stainless',
              ],
              default: 'low_alloy_steel',
            },
          },
        },
        InclusionPredictionRequest: {
          type: 'object',
          required: ['features'],
          properties: {
            features: {
              type: 'object',
              required: [
                'C',
                'N',
                'O',
                'F',
                'Na',
                'Mg',
                'Al',
                'Si',
                'S',
                'K',
                'Ca',
                'Ti',
                'Cr',
                'Mn',
                'Fe',
                'La',
                'Ce',
              ],
              properties: {
                C: { type: 'number', minimum: 0 },
                N: { type: 'number', minimum: 0 },
                O: { type: 'number', minimum: 0 },
                F: { type: 'number', minimum: 0 },
                Na: { type: 'number', minimum: 0 },
                Mg: { type: 'number', minimum: 0 },
                Al: { type: 'number', minimum: 0 },
                Si: { type: 'number', minimum: 0 },
                S: { type: 'number', minimum: 0 },
                K: { type: 'number', minimum: 0 },
                Ca: { type: 'number', minimum: 0 },
                Ti: { type: 'number', minimum: 0 },
                Cr: { type: 'number', minimum: 0 },
                Mn: { type: 'number', minimum: 0 },
                Fe: { type: 'number', minimum: 0 },
                La: { type: 'number', minimum: 0 },
                Ce: { type: 'number', minimum: 0 },
              },
            },
            material_id: {
              anyOf: [{ type: 'string' }, { type: 'null' }],
              default: null,
              description: 'Optional material identifier.',
            },
          },
        },
        ProcessHistoryRecord: {
          type: 'object',
          properties: {
            heat_id: { type: 'string' },
            grade_id: { type: 'string' },
            steel_family: { type: 'string' },
            source: { type: 'string' },
            austenitize_T: { type: ['number', 'null'] },
            quench_medium: { type: ['string', 'null'] },
            temper_T: { type: ['number', 'null'] },
            documented_field_count: { type: 'integer' },
            missing_process_fields: { type: 'string' },
            process_status: { type: 'string' },
            documented_route_evidence: { type: 'string' },
            provenance: { type: 'string' },
          },
        },
        ProcessHistoryResponse: {
          type: 'object',
          properties: {
            engine: { type: 'string' },
            status: { type: 'string' },
            lookup_type: { type: 'string' },
            record_count: { type: 'integer' },
            records: { type: 'array', items: { $ref: '#/components/schemas/ProcessHistoryRecord' } },
            limitations: { type: 'array', items: { type: 'string' } },
          },
        },
        ProcessHistoryAnalysisResponse: {
          type: 'object',
          properties: {
            engine: { type: 'string' },
            status: { type: 'string' },
            record_count: { type: 'integer' },
            unique_heats: { type: 'integer' },
            unique_grades: { type: 'integer' },
            complete_documented_records: { type: 'integer' },
            partial_documented_records: { type: 'integer' },
            limitations: { type: 'array', items: { type: 'string' } },
          },
        },
        MaterialStateReconstructionInput: {
          type: 'object',
          required: ['material_id', 'material_family'],
          properties: {
            material_id: {
              type: 'string',
              description: 'Material identifier or specimen label to reconstruct.',
              examples: ['MAT-4340-QT'],
            },
            material_family: {
              type: 'string',
              enum: [
                'low_alloy_steel',
                'chromoly_steel',
                'carbon_steel',
                'carbon_medium',
                'tool_steel',
                'martensitic_stainless',
                'austenitic_stainless',
              ],
              description: 'Material alloy family classification.',
              examples: ['low_alloy_steel'],
            },
            heat_id: {
              anyOf: [{ type: 'string' }, { type: 'null' }],
              default: null,
              description: 'Optional heat batch identifier if documented.',
              examples: ['HT-2026-014'],
            },
            grade_id: {
              anyOf: [{ type: 'string' }, { type: 'null' }],
              default: null,
              description: 'Optional standard grade identifier if documented.',
              examples: ['GR-4340'],
            },
            notes: {
              anyOf: [{ type: 'string' }, { type: 'null' }],
              default: null,
              description: 'Optional specimen or evidence context notes.',
            },
          },
        },
        DamageAssessmentInput: {
          type: 'object',
          required: ['material_id'],
          properties: {
            material_id: {
              type: 'string',
              description: 'Material identifier under assessment.',
              examples: ['MAT-4340-QT'],
            },
          },
        },
        InvestigationRecommendInput: {
          type: 'object',
          required: ['material_id'],
          properties: {
            material_id: {
              type: 'string',
              description: 'Target material identifier for gap analysis.',
              examples: ['MAT-4340-QT'],
            },
            material_family: {
              anyOf: [{ type: 'string' }, { type: 'null' }],
              default: null,
              description: 'Optional material alloy family.',
              examples: ['low_alloy_steel'],
            },
            investigation_goal: {
              anyOf: [{ type: 'string' }, { type: 'null' }],
              default: null,
              description: 'Engineering investigation objective.',
              examples: [
                'Verify subsurface fatigue crack initiation mechanism and resolve missing hardness records.',
              ],
            },
            evidence: {
              anyOf: [{ type: 'object' }, { type: 'null' }],
              default: null,
              description: 'Optional supplied evidence categories map as JSON.',
            },
          },
        },
        EvidenceCreateInput: {
          type: 'object',
          required: [
            'material_id',
            'evidence_category',
            'measured_quantity',
            'source_type',
            'provenance_classification',
          ],
          properties: {
            material_id: { type: 'string', description: 'Associated material identifier.' },
            evidence_category: { type: 'string', description: 'Evidence category classification.' },
            measured_quantity: { type: 'string', description: 'Measured property or quantity name.' },
            source_type: {
              type: 'string',
              enum: ['LABORATORY', 'USER_SUPPLIED', 'DATASET', 'COMPUTATIONAL'],
            },
            provenance_classification: {
              type: 'string',
              enum: ['SOURCE_VALUE', 'DERIVED_VALUE', 'AI_INTERPRETATION'],
            },
            value: { anyOf: [{ type: 'number' }, { type: 'null' }], default: null },
            unit: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            uncertainty_value: { anyOf: [{ type: 'number' }, { type: 'null' }], default: null },
            measurement_method: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            test_standard: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            source_name: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            source_record_id: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            doi_or_url: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            specimen_id: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            investigation_id: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
            observed_at: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null },
          },
        },
      },
    },
    paths: {
      '/api/v1/health': { get: { summary: 'System health status' } },
      '/api/v1/models': { get: { summary: 'List registered ML models' } },
      '/api/v1/predict/tensile-strength': {
        post: {
          summary: 'Predict ultimate tensile strength (13 features)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/StrengthPredictionRequest' },
              },
            },
          },
        },
      },
      '/api/v1/predict/yield-strength': {
        post: {
          summary: 'Predict yield strength (13 features)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/StrengthPredictionRequest' },
              },
            },
          },
        },
      },
      '/api/v1/predict/inclusion': {
        post: {
          summary: 'Classify non-metallic inclusion morphology and chemistry',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/InclusionPredictionRequest' },
              },
            },
          },
        },
      },
      '/api/v1/material/identity/candidates': {
        post: {
          summary: 'Assess candidate material identity from chemistry or identifiers',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/MaterialStateReconstructionInput' },
              },
            },
          },
        },
      },
      '/api/v1/material/state/reconstruct': {
        post: {
          summary: 'Reconstruct material identity and state from evidence',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/MaterialStateReconstructionInput' },
              },
            },
          },
        },
      },
      '/api/v1/damage/assess': {
        post: {
          summary: 'Assess damage condition by material_id',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DamageAssessmentInput' },
              },
            },
          },
        },
      },
      '/api/v1/fatigue/response': { get: { summary: 'Retrieve fatigue S-N response records' } },
      '/api/v1/microstructure/maps': { get: { summary: 'List EBSD and microstructure maps' } },
      '/api/v1/microstructure/provenance': {
        get: { summary: 'Microstructure measurement provenance' },
      },
      '/api/v1/microstructure/maps/{map_id}/features': {
        get: { summary: 'Map feature measurements' },
      },
      '/api/v1/microstructure/maps/{map_id}/unified': {
        get: { summary: 'Unified map characterization summary' },
      },
      '/api/v1/process/history': {
        get: {
          summary: 'List process history records',
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ProcessHistoryResponse' },
                },
              },
            },
          },
        },
      },
      '/api/v1/process/history/analysis': {
        get: {
          summary: 'Process history analysis summary',
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ProcessHistoryAnalysisResponse' },
                },
              },
            },
          },
        },
      },
      '/api/v1/process/history/heat/{heat_id}': {
        get: {
          summary: 'Process history by heat ID',
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ProcessHistoryResponse' },
                },
              },
            },
          },
        },
      },
      '/api/v1/process/history/grade/{grade_id}': {
        get: {
          summary: 'Process history by grade ID',
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ProcessHistoryResponse' },
                },
              },
            },
          },
        },
      },
      '/api/v1/evidence': {
        get: { summary: 'List append-only evidence records' },
        post: {
          summary: 'Register new immutable evidence record',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/EvidenceCreateInput' },
              },
            },
          },
        },
      },
      '/api/v1/evidence/{evidence_id}': { get: { summary: 'Retrieve evidence detail' } },
      '/api/v1/evidence/upload': {
        post: { summary: 'Upload evidence artifact file (multipart metadata + file)' },
      },
      '/api/v1/evidence/{evidence_id}/file': {
        get: { summary: 'Download evidence artifact file' },
      },
      '/api/v1/investigation/recommend': {
        post: {
          summary: 'Generate heuristic investigation recommendations',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/InvestigationRecommendInput' },
              },
            },
          },
        },
      },
      '/api/v1/investigation/recommend/persist': {
        post: {
          summary: 'Persist heuristic investigation recommendations as PLANNED experiments',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/InvestigationRecommendInput' },
              },
            },
          },
        },
      },
      '/api/v1/datasets/steelbench/records': {
        get: { summary: 'Query SteelBench records with filters and pagination' },
      },
      '/api/v1/datasets/local': { get: { summary: 'List available local dataset files' } },
      '/api/v1/datasets/local/records': {
        get: { summary: 'Read records from a local dataset file (filename required)' },
      },
      '/api/v1/datasets/jarvis/structures': {
        get: { summary: 'Search JARVIS structures by elements (elements required)' },
      },
      '/api/v1/datasets/aflow/search': {
        get: { summary: 'Search AFLOW entries by elements (elements required)' },
      },
      '/api/v1/datasets/zenodo/search': {
        get: { summary: 'Search Zenodo records by query (query required)' },
      },
      '/api/v1/engineering/report': {
        post: {
          summary: 'Generate structured engineering report',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/MaterialStateReconstructionInput' },
              },
            },
          },
        },
      },
    },
  },
  models: {
    registered_models: {
      tensile_strength: { status: 'available', error: null },
      yield_strength: { status: 'available', error: null },
      inclusion_classifier: { status: 'available', error: null },
    },
  },
  materials: [
    {
      material_id: 'MAT-4340-QT',
      designation: 'AISI 4340 (Quenched & Tempered)',
      material_family: 'low_alloy_steel',
      steel_family: 'low_alloy_steel',
      grade_id: 'GR-4340',
      heat_id: 'HT-2026-014',
      source: 'SteelBench_v1',
      source_dataset: 'SteelBench',
      data_tier: 'TIER_1_EXPERIMENTAL',
      provenance_classification: 'SOURCE_VALUE',
      source_provenance: {
        source_dataset: 'SteelBench v1.0.csv',
        classification: 'SOURCE_DATA_AS_PUBLISHED',
        missing_values_imputed: false,
      },
      composition_wt_pct: {
        C: 0.4,
        Mn: 0.7,
        Cr: 0.8,
        Mo: 0.25,
        Ni: 1.8,
        Si: 0.25,
        V: null,
        Cu: 0.12,
        Al: 0.025,
      },
      chemical_composition: {
        C: 0.4,
        Mn: 0.7,
        Cr: 0.8,
        Mo: 0.25,
        Ni: 1.8,
        Si: 0.25,
        V: null,
        Cu: 0.12,
        Al: 0.025,
      },
      process_history: {
        austenitize_T: 845,
        temper_T: 540,
        quench_medium: 'oil',
      },
      default_process: {
        austenitize_T: 845,
        temper_T: 540,
        quench_medium: 'oil',
        steel_family: 'low_alloy_steel',
      },
      mechanical_properties: [
        {
          property: 'Yield Strength (0.2%)',
          value: 1085,
          unit: 'MPa',
          uncertainty: '±18 MPa',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
        {
          property: 'Ultimate Tensile Strength',
          value: 1180,
          unit: 'MPa',
          uncertainty: '±22 MPa',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
        {
          property: 'Elongation at Break',
          value: 14.5,
          unit: '%',
          uncertainty: '±1.2 %',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
        {
          property: 'Hardness (Rockwell C)',
          value: null,
          unit: 'HRC',
          uncertainty: null,
          provenance_classification: 'UNAVAILABLE',
          method: 'Not measured in current batch',
        },
      ],
      process_history_refs: ['PROC-4340-01', 'PROC-4340-02', 'PROC-4340-03'],
      microstructure_map_refs: ['MAP-EBSD-4340-A1'],
      evidence_refs: ['EVD-2026-001', 'EVD-2026-002', 'EVD-2026-005'],
      investigation_context:
        'INV-2026-09 (OPEN): High-cycle fatigue initiation near subsurface oxide stringers.',
    },
    {
      material_id: 'MAT-4140-QT',
      designation: 'AISI 4140 (Oil Quenched)',
      material_family: 'chromoly_steel',
      steel_family: 'chromoly_steel',
      grade_id: 'GR-4140',
      heat_id: 'HT-2026-022',
      source: 'SteelBench_v1',
      source_dataset: 'SteelBench',
      data_tier: 'TIER_1_EXPERIMENTAL',
      provenance_classification: 'SOURCE_VALUE',
      source_provenance: {
        source_dataset: 'SteelBench v1.0.csv',
        classification: 'SOURCE_DATA_AS_PUBLISHED',
        missing_values_imputed: false,
      },
      composition_wt_pct: {
        C: 0.41,
        Mn: 0.85,
        Cr: 0.95,
        Mo: 0.2,
        Ni: 0.1,
        Si: 0.24,
        V: 0.0,
        Cu: 0.08,
        Al: 0.02,
      },
      chemical_composition: {
        C: 0.41,
        Mn: 0.85,
        Cr: 0.95,
        Mo: 0.2,
        Ni: 0.1,
        Si: 0.24,
        V: 0.0,
        Cu: 0.08,
        Al: 0.02,
      },
      process_history: {
        austenitize_T: 855,
        temper_T: 595,
        quench_medium: 'oil',
      },
      default_process: {
        austenitize_T: 855,
        temper_T: 595,
        quench_medium: 'oil',
        steel_family: 'chromoly_steel',
      },
      mechanical_properties: [
        {
          property: 'Yield Strength (0.2%)',
          value: 890,
          unit: 'MPa',
          uncertainty: '±15 MPa',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
        {
          property: 'Ultimate Tensile Strength',
          value: 1020,
          unit: 'MPa',
          uncertainty: '±19 MPa',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
        {
          property: 'Prior Austenite Grain Size',
          value: 18.4,
          unit: 'µm',
          uncertainty: '±3.1 µm',
          provenance_classification: 'DERIVED_VALUE',
          method: 'EBSD Reconstruction',
        },
      ],
      process_history_refs: ['PROC-4140-01', 'PROC-4140-02'],
      microstructure_map_refs: ['MAP-EBSD-4140-B2'],
      evidence_refs: ['EVD-2026-003'],
      investigation_context: 'No active open investigation.',
    },
    {
      material_id: 'MAT-316L-AN',
      designation: 'AISI 316L (Solution Annealed)',
      material_family: 'austenitic_stainless',
      steel_family: 'austenitic_stainless',
      grade_id: 'GR-316L',
      heat_id: 'HT-2026-031',
      source: 'Local datasets',
      source_dataset: 'Local datasets',
      data_tier: 'TIER_2_SPECIFICATION',
      provenance_classification: 'SOURCE_VALUE',
      source_provenance: {
        source_dataset: 'Local datasets',
        classification: 'SOURCE_DATA_AS_PUBLISHED',
        missing_values_imputed: false,
      },
      composition_wt_pct: {
        C: 0.022,
        Mn: 1.45,
        Cr: 17.1,
        Mo: 2.15,
        Ni: 10.6,
        Si: 0.48,
        V: null,
        Cu: 0.21,
        Al: null,
      },
      chemical_composition: {
        C: 0.022,
        Mn: 1.45,
        Cr: 17.1,
        Mo: 2.15,
        Ni: 10.6,
        Si: 0.48,
        V: null,
        Cu: 0.21,
        Al: null,
      },
      process_history: {
        austenitize_T: 1050,
        temper_T: 25,
        quench_medium: 'water',
      },
      default_process: {
        austenitize_T: 1050,
        temper_T: 25,
        quench_medium: 'water',
        steel_family: 'austenitic_stainless',
      },
      mechanical_properties: [
        {
          property: 'Yield Strength (0.2%)',
          value: 265,
          unit: 'MPa',
          uncertainty: '±10 MPa',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
        {
          property: 'Ultimate Tensile Strength',
          value: 575,
          unit: 'MPa',
          uncertainty: '±12 MPa',
          provenance_classification: 'SOURCE_VALUE',
          method: 'ASTM E8 Tensile',
        },
      ],
      process_history_refs: [],
      microstructure_map_refs: [],
      evidence_refs: ['EVD-2026-004'],
      investigation_context: 'Process history dataset unavailable for batch HT-2026-031.',
    },
  ],
  evidence: [
    {
      evidence_id: 'EVD-2026-001',
      material_id: 'MAT-4340-QT',
      investigation_id: 'INV-2026-09',
      evidence_category: 'MECHANICAL_TENSILE',
      measured_quantity: 'ultimate_tensile_strength',
      value: 1180,
      unit: 'MPa',
      uncertainty_value: 22,
      measurement_method: 'Uniaxial tensile test at 23 °C',
      test_standard: 'ASTM E8/E8M-22',
      source_type: 'LABORATORY',
      source_name: 'Materials Testing Lab A',
      source_record_id: 'TEN-4340-L1',
      doi_or_url: null,
      specimen_id: 'SP-4340-L1',
      observed_at: '2026-11-12T09:30:00Z',
      provenance_classification: 'SOURCE_VALUE',
      validation_status: 'VALIDATED',
      file_metadata: {
        filename: 'astm_e8_sp4340_l1.csv',
        content_type: 'text/csv',
        size_bytes: 4218,
      },
      file_content:
        'strain_mm_mm,stress_mpa\n0.000,0.0\n0.002,415.2\n0.006,1085.0\n0.042,1180.4\n0.145,940.1\n',
    },
    {
      evidence_id: 'EVD-2026-002',
      material_id: 'MAT-4340-QT',
      investigation_id: 'INV-2026-09',
      evidence_category: 'MICROSTRUCTURE_EBSD',
      measured_quantity: 'mean_grain_ecd',
      value: 11.8,
      unit: 'µm',
      uncertainty_value: 2.4,
      measurement_method: 'EBSD step size 0.25 µm, 5 deg misorientation threshold',
      test_standard: 'ASTM E2627-13',
      source_type: 'LABORATORY',
      source_name: 'SEM/EBSD Facility',
      source_record_id: 'EBSD-4340-A1',
      doi_or_url: null,
      specimen_id: 'SP-4340-M2',
      observed_at: '2026-11-14T14:10:00Z',
      provenance_classification: 'DERIVED_VALUE',
      validation_status: 'VALIDATED',
      file_metadata: {
        filename: 'ebsd_4340_a1_summary.json',
        content_type: 'application/json',
        size_bytes: 1892,
      },
      file_content:
        '{"map_id":"MAP-EBSD-4340-A1","grain_count":1420,"mean_ecd_um":11.8,"step_size_um":0.25}',
    },
    {
      evidence_id: 'EVD-2026-003',
      material_id: 'MAT-4140-QT',
      investigation_id: null,
      evidence_category: 'CHEMICAL_COMPOSITION',
      measured_quantity: 'carbon_content',
      value: 0.41,
      unit: 'wt.%',
      uncertainty_value: 0.01,
      measurement_method: 'Optical Emission Spectroscopy (OES)',
      test_standard: 'ASTM E415-21',
      source_type: 'DATASET',
      source_name: 'SteelBench v1.0',
      source_record_id: 'HT-2026-022',
      doi_or_url: null,
      specimen_id: 'SP-4140-C1',
      observed_at: '2026-11-05T11:00:00Z',
      provenance_classification: 'SOURCE_VALUE',
      validation_status: 'VALIDATED',
      file_metadata: null,
    },
    {
      evidence_id: 'EVD-2026-004',
      material_id: 'MAT-316L-AN',
      investigation_id: null,
      evidence_category: 'FRACTOGRAPHY_NOTE',
      measured_quantity: 'transgranular_cleavage_fraction',
      value: null,
      unit: '%',
      uncertainty_value: null,
      measurement_method: 'Preliminary SEM review note',
      test_standard: null,
      source_type: 'USER_SUPPLIED',
      source_name: 'Engineer Review Log',
      source_record_id: null,
      doi_or_url: null,
      specimen_id: 'SP-316L-F1',
      observed_at: '2026-11-18T16:45:00Z',
      provenance_classification: 'AI_INTERPRETATION',
      validation_status: 'UNVERIFIED',
      file_metadata: null,
    },
    {
      evidence_id: 'EVD-2026-005',
      material_id: 'MAT-4340-QT',
      investigation_id: 'INV-2026-09',
      evidence_category: 'INCLUSION_ASSESSMENT',
      measured_quantity: 'predicted_oxide_probability',
      value: 0.84,
      unit: 'probability',
      uncertainty_value: null,
      measurement_method: 'inclusion_classifier computational inference',
      test_standard: null,
      source_type: 'COMPUTATIONAL',
      source_name: 'inclusion_classifier',
      source_record_id: 'ROI-04',
      doi_or_url: null,
      specimen_id: 'SP-4340-M2',
      observed_at: '2026-11-20T08:20:00Z',
      provenance_classification: 'DERIVED_VALUE',
      validation_status: 'PENDING_EXPERIMENTAL_CONFIRMATION',
      file_metadata: null,
    },
  ],
  microstructureMaps: [
    {
      map_id: 'MAP-EBSD-4340-A1',
      material_id: 'MAT-4340-QT',
      specimen_id: 'SP-4340-M2',
      technique: 'EBSD',
      scan_area_um2: 120000,
      step_size_um: 0.25,
      indexing_rate_pct: 94.6,
      grain_count: 1420,
      mean_grain_size_um: 11.8,
      std_grain_size_um: 4.3,
      primary_phase: 'BCC Martensite / Ferrite (96.2%)',
      retained_austenite_pct: 3.8,
      provenance_classification: 'DERIVED_VALUE',
      observed_at: '2026-11-14T14:10:00Z',
    },
    {
      map_id: 'MAP-EBSD-4140-B2',
      material_id: 'MAT-4140-QT',
      specimen_id: 'SP-4140-M1',
      technique: 'EBSD',
      scan_area_um2: 90000,
      step_size_um: 0.3,
      indexing_rate_pct: 91.2,
      grain_count: 980,
      mean_grain_size_um: 18.4,
      std_grain_size_um: 6.1,
      primary_phase: 'Tempered Martensite (98.9%)',
      retained_austenite_pct: 1.1,
      provenance_classification: 'DERIVED_VALUE',
      observed_at: '2026-11-08T10:05:00Z',
    },
  ],
  microstructureProvenance: {
    pipeline: 'ebsd-grain-reconstruction-v1',
    standards_referenced: ['ASTM E2627-13', 'ISO 13067'],
    grain_boundary_threshold_deg: 5.0,
    minimum_grain_pixels: 8,
    caveat:
      'Map-level EBSD statistics describe a single metallographic field of view and must not be treated as independent specimen-level observations.',
  },
  microstructureFeatures: {
    'MAP-EBSD-4340-A1': {
      map_id: 'MAP-EBSD-4340-A1',
      grain_size_bins_um: [
        { range: '0–5 µm', count: 210 },
        { range: '5–10 µm', count: 485 },
        { range: '10–15 µm', count: 390 },
        { range: '15–20 µm', count: 215 },
        { range: '20–30 µm', count: 95 },
        { range: '>30 µm', count: 25 },
      ],
      features: [
        {
          feature_id: 'F-01',
          metric: 'Mean Equivalent Circle Diameter',
          value: 11.8,
          unit: 'µm',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-02',
          metric: 'D90 Grain Diameter',
          value: 19.6,
          unit: 'µm',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-03',
          metric: 'Mean Aspect Ratio',
          value: 1.74,
          unit: 'ratio',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-04',
          metric: 'Low-Angle Boundary Fraction (2–15°)',
          value: 38.4,
          unit: '%',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-05',
          metric: 'High-Angle Boundary Fraction (>15°)',
          value: 61.6,
          unit: '%',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-06',
          metric: 'Retained Austenite Fraction (FCC)',
          value: 3.8,
          unit: '%',
          provenance_classification: 'DERIVED_VALUE',
        },
      ],
      unified: {
        summary:
          'Fine tempered martensite lath structure with 3.8% indexed FCC retained austenite along prior austenite boundaries.',
        data_quality: 'Indexing rate 94.6% meets ASTM E2627 threshold.',
        limitations:
          'Single 400 x 300 µm ROI; spatial heterogeneity across bar radius is not characterized by this map alone.',
      },
    },
    'MAP-EBSD-4140-B2': {
      map_id: 'MAP-EBSD-4140-B2',
      grain_size_bins_um: [
        { range: '0–5 µm', count: 65 },
        { range: '5–10 µm', count: 190 },
        { range: '10–15 µm', count: 240 },
        { range: '15–20 µm', count: 235 },
        { range: '20–30 µm', count: 185 },
        { range: '>30 µm', count: 65 },
      ],
      features: [
        {
          feature_id: 'F-01',
          metric: 'Mean Equivalent Circle Diameter',
          value: 18.4,
          unit: 'µm',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-02',
          metric: 'D90 Grain Diameter',
          value: 28.2,
          unit: 'µm',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-03',
          metric: 'Mean Aspect Ratio',
          value: 1.52,
          unit: 'ratio',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-04',
          metric: 'Low-Angle Boundary Fraction (2–15°)',
          value: 31.0,
          unit: '%',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-05',
          metric: 'High-Angle Boundary Fraction (>15°)',
          value: 69.0,
          unit: '%',
          provenance_classification: 'DERIVED_VALUE',
        },
        {
          feature_id: 'F-06',
          metric: 'Retained Austenite Fraction (FCC)',
          value: 1.1,
          unit: '%',
          provenance_classification: 'DERIVED_VALUE',
        },
      ],
      unified: {
        summary: 'Coarser tempered martensite matrix consistent with higher 595 °C temper.',
        data_quality: 'Indexing rate 91.2%.',
        limitations: 'Carbide precipitation < 100 nm below EBSD spatial resolution.',
      },
    },
  },
  processHistory: [
    {
      heat_id: 'HT-2026-014',
      grade_id: 'GR-4340',
      steel_family: 'low_alloy_steel',
      source: 'SteelBench_v1',
      austenitize_T: 845.0,
      quench_medium: 'oil',
      temper_T: 540.0,
      documented_field_count: 3,
      missing_process_fields: '[]',
      process_status: 'COMPLETE_DOCUMENTED_PROCESS_FIELDS',
      documented_route_evidence:
        "['AUSTENITIZING_DOCUMENTED','QUENCHING_DOCUMENTED','TEMPERING_DOCUMENTED']",
      provenance:
        "{'source_dataset': 'SteelBench v1.0.csv', 'source_record_id': 'HT-2026-014', 'value_classification': 'SOURCE_VALUE', 'missing_values_imputed': False}",
    },
    {
      heat_id: 'HT-2026-022',
      grade_id: 'GR-4140',
      steel_family: 'chromoly_steel',
      source: 'SteelBench_v1',
      austenitize_T: 855.0,
      quench_medium: 'oil',
      temper_T: 595.0,
      documented_field_count: 3,
      missing_process_fields: '[]',
      process_status: 'COMPLETE_DOCUMENTED_PROCESS_FIELDS',
      documented_route_evidence:
        "['AUSTENITIZING_DOCUMENTED','QUENCHING_DOCUMENTED','TEMPERING_DOCUMENTED']",
      provenance:
        "{'source_dataset': 'SteelBench v1.0.csv', 'source_record_id': 'HT-2026-022', 'value_classification': 'SOURCE_VALUE', 'missing_values_imputed': False}",
    },
  ],
  fatigueResponse: [
    {
      specimen_id: 'FT-4340-01',
      material_id: 'MAT-4340-QT',
      grade_id: 'GR-4340',
      r_ratio: 0.1,
      stress_amplitude_mpa: 640,
      cycles_to_failure: 18400,
      runout: false,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4340-02',
      material_id: 'MAT-4340-QT',
      grade_id: 'GR-4340',
      r_ratio: 0.1,
      stress_amplitude_mpa: 580,
      cycles_to_failure: 62300,
      runout: false,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4340-03',
      material_id: 'MAT-4340-QT',
      grade_id: 'GR-4340',
      r_ratio: 0.1,
      stress_amplitude_mpa: 520,
      cycles_to_failure: 215000,
      runout: false,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4340-04',
      material_id: 'MAT-4340-QT',
      grade_id: 'GR-4340',
      r_ratio: 0.1,
      stress_amplitude_mpa: 470,
      cycles_to_failure: 890000,
      runout: false,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4340-05',
      material_id: 'MAT-4340-QT',
      grade_id: 'GR-4340',
      r_ratio: 0.1,
      stress_amplitude_mpa: 440,
      cycles_to_failure: 2000000,
      runout: true,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4140-01',
      material_id: 'MAT-4140-QT',
      grade_id: 'GR-4140',
      r_ratio: 0.1,
      stress_amplitude_mpa: 540,
      cycles_to_failure: 29100,
      runout: false,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4140-02',
      material_id: 'MAT-4140-QT',
      grade_id: 'GR-4140',
      r_ratio: 0.1,
      stress_amplitude_mpa: 480,
      cycles_to_failure: 148000,
      runout: false,
      provenance_classification: 'SOURCE_VALUE',
    },
    {
      specimen_id: 'FT-4140-03',
      material_id: 'MAT-4140-QT',
      grade_id: 'GR-4140',
      r_ratio: 0.1,
      stress_amplitude_mpa: 410,
      cycles_to_failure: 2000000,
      runout: true,
      provenance_classification: 'SOURCE_VALUE',
    },
  ],
  datasetsBySource: {
    steelbench: {
      scientific_notice:
        'SteelBench records represent documented source benchmark entries; missing heat-treatment or test parameters are preserved as null rather than imputed.',
      records: [
        {
          heat_id: 'HT-2026-014',
          grade_id: 'GR-4340',
          steel_family: 'low_alloy_steel',
          source: 'SteelBench_v1',
          data_tier: 'TIER_1_EXPERIMENTAL',
          composition_wt_pct: { C: 0.4, Mn: 0.72, Si: 0.25, Cr: 0.8, Ni: 1.82, Mo: 0.24 },
          process_history: { austenitize_T: 845, quench_medium: 'oil', temper_T: 540 },
          mechanical_properties: { ys_mpa: 1085, uts_mpa: 1180, elongation_pct: 14.5 },
          source_provenance: {
            source_dataset: 'SteelBench v1.0.csv',
            classification: 'SOURCE_DATA_AS_PUBLISHED',
            value_classification: 'SOURCE_VALUE',
            missing_values_imputed: false,
          },
        },
        {
          heat_id: 'HT-2026-022',
          grade_id: 'GR-4140',
          steel_family: 'chromoly_steel',
          source: 'SteelBench_v1',
          data_tier: 'TIER_1_EXPERIMENTAL',
          composition_wt_pct: { C: 0.41, Mn: 0.85, Si: 0.24, Cr: 0.96, Mo: 0.2 },
          process_history: { austenitize_T: 855, quench_medium: 'oil', temper_T: 595 },
          mechanical_properties: { ys_mpa: 890, uts_mpa: 1020, elongation_pct: 16.2 },
          source_provenance: {
            source_dataset: 'SteelBench v1.0.csv',
            classification: 'SOURCE_DATA_AS_PUBLISHED',
            value_classification: 'SOURCE_VALUE',
            missing_values_imputed: false,
          },
        },
        {
          heat_id: 'emk_EMK0007_1',
          grade_id: 'EMK0007',
          steel_family: 'carbon_medium',
          source: 'EMK_spec',
          data_tier: 'TIER_2_SPECIFICATION',
          composition_wt_pct: { C: 0.35, Mn: 0.825, Si: 0.275, Cr: null, Mo: null },
          process_history: { austenitize_T: 840, quench_medium: 'water', temper_T: 550 },
          mechanical_properties: null,
          source_provenance: {
            source_dataset: 'SteelBench v1.0.csv',
            source_record_id: 'emk_EMK0007_1',
            classification: 'SOURCE_DATA_AS_PUBLISHED',
            value_classification: 'SOURCE_VALUE',
            missing_values_imputed: false,
          },
        },
      ],
    },
    localFiles: [
      { filename: 'lab_tensile_batch_2026.csv', format: 'csv', size_bytes: 12480 },
      { filename: 'ebsd_grain_stats_4340.csv', format: 'csv', size_bytes: 8420 },
    ],
    localRecordsByFile: {
      'lab_tensile_batch_2026.csv': [
        { specimen_id: 'SP-4340-L1', grade_id: 'GR-4340', ys_mpa: 1085, uts_mpa: 1180, elongation_pct: 14.5 },
        { specimen_id: 'SP-4140-L1', grade_id: 'GR-4140', ys_mpa: 890, uts_mpa: 1020, elongation_pct: 16.2 },
      ],
      'ebsd_grain_stats_4340.csv': [
        { map_id: 'MAP-EBSD-4340-A1', specimen_id: 'SP-4340-M2', grain_count: 1420, mean_ecd_um: 11.8 },
      ],
    },
    jarvis: {
      scientific_notice:
        'JARVIS DFT structures are 0 K computational crystal calculations; do not equate DFT bulk properties directly with macroscopic as-processed alloy strength.',
      records: [
        {
          jid: 'JVASP-816',
          formula: 'Fe',
          elements: ['Fe'],
          spacegroup: 'Im-3m',
          formation_energy_per_atom: 0.0,
          bulk_modulus_gpa: 174.2,
        },
        {
          jid: 'JVASP-1002',
          formula: 'Fe3C',
          elements: ['Fe', 'C'],
          spacegroup: 'Pnma',
          formation_energy_per_atom: 0.045,
          bulk_modulus_gpa: 196.8,
        },
        {
          jid: 'JVASP-14210',
          formula: 'FeCr',
          elements: ['Fe', 'Cr'],
          spacegroup: 'P4_2/mnm',
          formation_energy_per_atom: -0.012,
          bulk_modulus_gpa: 188.5,
        },
      ],
    },
    aflow: {
      scientific_notice:
        'AFLOW entries reflect high-throughput computational alloy prototypes and enthalpies requiring experimental phase confirmation.',
      records: [
        {
          auid: 'aflow:1f49a80e',
          compound: 'FeCr2',
          elements: ['Fe', 'Cr'],
          prototype: 'C14',
          enthalpy_formation_ev: -0.021,
        },
        {
          auid: 'aflow:8c30b14d',
          compound: 'Ni3Al',
          elements: ['Ni', 'Al'],
          prototype: 'L12',
          enthalpy_formation_ev: -0.412,
        },
      ],
    },
    zenodo: {
      scientific_notice:
        'Zenodo search returns open-access external repository metadata; verify dataset license and experimental provenance before ingestion.',
      records: [
        {
          record_id: 'zenodo-104921',
          title: '4340 QT EBSD Orientation Scan',
          file_count: 4,
          access: 'OPEN',
          doi: '10.5281/zenodo.104921',
        },
        {
          record_id: 'zenodo-209344',
          title: 'Dual-Phase Steel EBSD & SEM Dataset',
          file_count: 8,
          access: 'OPEN',
          doi: '10.5281/zenodo.209344',
        },
      ],
    },
  },
  computePrediction(modelName, payload) {
    if (modelName === 'inclusion_classifier') {
      const feat =
        payload.features && typeof payload.features === 'object' && !Array.isArray(payload.features)
          ? (payload.features as Record<string, unknown>)
          : payload;
      const o = Number(feat.O || 0);
      const s = Number(feat.S || 0);
      const al = Number(feat.Al || 0);
      const mn = Number(feat.Mn || 0);
      const si = Number(feat.Si || 0);
      const ti = Number(feat.Ti || 0);
      const nVal = Number(feat.N || 0);
      const ca = Number(feat.Ca || 0);
      const raw: Record<string, number> = {
        'Al2O3 Oxide': Math.max(0.05, 0.25 + al * 0.8 + o * 0.4 + ca * 0.15),
        'MnS Sulfide': Math.max(0.05, 0.2 + s * 1.1 + mn * 0.2),
        Silicate: Math.max(0.05, 0.18 + si * 0.65 + o * 0.35),
        'TiN / Nitride': Math.max(0.05, 0.12 + ti * 0.7 + nVal * 0.5),
      };
      const sum = Object.values(raw).reduce((a, b) => a + b, 0);
      const probs: Record<string, number> = {};
      let topCls = '';
      let topVal = -1;
      Object.keys(raw).forEach((k) => {
        const p = Number((raw[k] / sum).toFixed(4));
        probs[k] = p;
        if (p > topVal) {
          topVal = p;
          topCls = k;
        }
      });
      return {
        model: 'inclusion_classifier',
        predicted_class: topCls,
        classification: topCls,
        probabilities: probs,
        provenance_classification: 'DERIVED_VALUE',
        limitations:
          'Computational classification requires SEM-EDS or metallographic confirmation before root-cause attribution.',
      };
    }
    const c = Number(payload.C || 0.3);
    const mn = Number(payload.Mn || 0.7);
    const cr = Number(payload.Cr || 0.8);
    const mo = Number(payload.Mo || 0.2);
    const ni = Number(payload.Ni || 0.5);
    const temper = Number(payload.temper_T || 550);
    const qFactor =
      payload.quench_medium === 'water'
        ? 1.06
        : payload.quench_medium === 'polymer'
          ? 1.02
          : payload.quench_medium === 'air'
            ? 0.84
            : 1.0;
    const base =
      (520 +
        c * 780 +
        mn * 95 +
        cr * 65 +
        mo * 130 +
        ni * 42 -
        Math.max(0, temper - 300) * 0.68) *
      qFactor;
    if (modelName === 'yield_strength') {
      return {
        model: 'yield_strength',
        predicted_value: Number((base * 0.88).toFixed(2)),
        unit: 'MPa',
        provenance_classification: 'DERIVED_VALUE',
        limitations: 'Demonstration fixture output. Not a real model prediction or experimental test.',
      };
    }
    return {
      model: 'tensile_strength',
      predicted_value: Number(base.toFixed(2)),
      unit: 'MPa',
      provenance_classification: 'DERIVED_VALUE',
      limitations: 'Demonstration fixture output. Not a real model prediction or experimental test.',
    };
  },
  identityCandidates(payload) {
    const matId = String(payload.material_id || '').trim().toUpperCase();
    const fam = String(payload.material_family || '').trim();
    const matched = DEMO_FIXTURES.materials.find(
      (m) =>
        String(m.material_id || '').toUpperCase() === matId ||
        String(m.grade_id || '').toUpperCase() === matId
    );
    const recs = DEMO_FIXTURES.materials.map((m, i) => {
      const comp = (m.composition_wt_pct as Record<string, number | null>) || {};
      const shared = Object.keys(comp).filter((k) => comp[k] !== null);
      const isMatch = matched && matched.grade_id === m.grade_id;
      return {
        grade_id: m.grade_id || null,
        steel_family: m.steel_family || null,
        reference_record_count: isMatch ? 4 : 2,
        source: m.source || 'SteelBench_v1',
        shared_elements: shared,
        shared_element_count: shared.length,
        query_element_count: shared.length,
        element_coverage: 1.0,
        normalized_composition_distance: isMatch ? 0.0142 : Number((0.18 + i * 0.14).toFixed(4)),
        reference_composition: comp,
        match_type: 'CHEMISTRY_BASED_CANDIDATE',
      };
    });
    recs.sort((a, b) => a.normalized_composition_distance - b.normalized_composition_distance);
    return {
      status: 'CANDIDATE_MATCHING_ONLY',
      engine: 'MAT-X Candidate Identity Engine',
      engine_version: '1.0.0-fixture',
      material_family_filter: fam || null,
      reference_grade_count: DEMO_FIXTURES.materials.length,
      eligible_candidate_count: recs.length,
      recommendations: recs,
      limitations: [
        'Candidate matching reflects chemistry proximity only and does not constitute confirmed material identity.',
        'Demonstration fixture output; not real laboratory verification.',
      ],
    };
  },
  reconstructState(payload) {
    const matId = String(payload.material_id || '').trim();
    const matFamily = String(payload.material_family || '').trim() || null;
    const mat = DEMO_FIXTURES.materials.find(
      (m) =>
        String(m.material_id || '').toUpperCase() === matId.toUpperCase() ||
        String(m.grade_id || '').toUpperCase() === matId.toUpperCase()
    );
    const procs = mat
      ? DEMO_FIXTURES.processHistory.filter((p) => p.heat_id === mat.heat_id)
      : [];
    const gradeProcs = mat
      ? DEMO_FIXTURES.processHistory.filter((p) => p.grade_id === mat.grade_id)
      : [];
    const hasMat = Boolean(mat);
    const comp = (mat?.chemical_composition as Record<string, number | null>) || {};
    const sharedEls = Object.keys(comp).filter((k) => comp[k] !== null);
    return {
      status: hasMat
        ? procs.length
          ? 'RECONSTRUCTED_WITH_GAPS'
          : 'PARTIAL_EVIDENCE'
        : 'AMBIGUOUS_OR_INCOMPLETE',
      engine: 'MAT-X Material State Reconstruction Engine',
      engine_version: '1.0.0-fixture',
      material: {
        material_id: hasMat ? mat?.material_id || matId : matId || null,
        material_family: matFamily || (hasMat ? mat?.material_family || null : null),
      },
      material_identity_assessment: {
        status: hasMat ? 'CANDIDATE_RANKING_ONLY' : 'INSUFFICIENT_COMPOSITION_EVIDENCE',
        methodology: {
          confidence_calibration: 'UNVERIFIED_COMPOSITION_DISTANCE_HEURISTIC',
          definitive_identification: false,
        },
        recommendations: hasMat && mat
          ? [
              {
                rank: 1,
                grade_id: mat.grade_id || null,
                steel_family: mat.material_family || null,
                source: mat.source_dataset || null,
                normalized_composition_distance: 0.0142,
                element_coverage: 1.0,
                shared_elements: sharedEls,
                shared_element_count: sharedEls.length,
                query_element_count: sharedEls.length,
                match_type: 'EXACT_GRADE_AND_COMPOSITION_MATCH',
              },
            ]
          : [],
        limitations: [
          'Candidate ranking reflects composition/metadata proximity only and never constitutes definitive grade identification.',
          'Demonstration fixture output; not real laboratory verification.',
        ],
      },
      evidence_summary: {
        available_categories: hasMat ? 4 : 0,
        supported_categories: 7,
        category_coverage_fraction: hasMat ? 0.5714 : 0,
        available_category_names: hasMat
          ? ['chemical_composition', 'mechanical_properties', 'microstructure', 'process_history']
          : [],
        missing_categories: hasMat
          ? ['phase_information', 'grain_characterization', 'damage_condition']
          : [
              'chemical_composition',
              'mechanical_properties',
              'microstructure',
              'phase_information',
              'grain_characterization',
              'process_history',
              'damage_condition',
            ],
        interpretation: hasMat
          ? 'Partial multi-source material evidence available; missing categories require targeted characterization.'
          : 'No matching repository records found for the submitted identifier.',
      },
      evidence: {
        chemical_composition: {
          status: hasMat ? 'AVAILABLE' : 'UNAVAILABLE',
          provenance: hasMat ? 'SOURCE_VALUE' : 'UNAVAILABLE',
          source: hasMat ? mat?.source_dataset || null : null,
        },
        mechanical_properties: {
          status: hasMat ? 'AVAILABLE' : 'UNAVAILABLE',
          provenance: hasMat ? 'SOURCE_VALUE' : 'UNAVAILABLE',
          source: hasMat ? mat?.source_dataset || null : null,
        },
        microstructure: {
          status: hasMat && mat?.microstructure_map_refs?.length ? 'AVAILABLE' : 'UNAVAILABLE',
          provenance:
            hasMat && mat?.microstructure_map_refs?.length ? 'DERIVED_VALUE' : 'UNAVAILABLE',
          source:
            hasMat && mat?.microstructure_map_refs?.length ? 'EBSD Repository' : null,
        },
        phase_information: {
          status: 'UNAVAILABLE',
          provenance: 'UNAVAILABLE',
          source: null,
        },
        grain_characterization: {
          status: 'UNAVAILABLE',
          provenance: 'UNAVAILABLE',
          source: null,
        },
        process_history: {
          status:
            procs.length || gradeProcs.length
              ? 'DOCUMENTED_PROCESS_EVIDENCE_ONLY'
              : 'NO_MATCHING_PROCESS_INFORMATION',
          provenance: procs.length || gradeProcs.length ? 'SOURCE_VALUE' : 'UNAVAILABLE',
          source: procs.length || gradeProcs.length ? 'SteelBench_v1' : null,
          value: {
            heat_lookup_status: procs.length ? 'MATCHED' : 'NO_MATCH',
            grade_lookup_status: gradeProcs.length ? 'MATCHED' : 'NO_MATCH',
            heat_level: {
              records: procs,
              limitations: procs.length
                ? ['Heat-level records cover documented thermal setpoints only.']
                : ['No heat-level process records matched.'],
            },
            grade_level: {
              records: gradeProcs,
              limitations: gradeProcs.length
                ? ['Grade-level nominal records may differ from actual batch processing.']
                : ['No grade-level process records matched.'],
            },
          },
        },
        damage_condition: {
          status:
            hasMat && mat?.material_id === 'MAT-4340-QT' ? 'OBSERVATION_LOGGED' : 'UNAVAILABLE',
          provenance:
            hasMat && mat?.material_id === 'MAT-4340-QT' ? 'DERIVED_VALUE' : 'UNAVAILABLE',
          source: hasMat && mat?.material_id === 'MAT-4340-QT' ? 'EVD-2026-005' : null,
        },
      },
      damage_condition_assessment: {
        status: 'EVIDENCE_INVENTORY_ONLY',
        evidence_status:
          hasMat && mat?.material_id === 'MAT-4340-QT'
            ? 'PARTIAL_COMPUTATIONAL_FLAG'
            : 'NO_DAMAGE_EVIDENCE',
        observation_count: hasMat && mat?.material_id === 'MAT-4340-QT' ? 1 : 0,
        diagnosis_performed: false,
        severity_assessed: false,
        remaining_life_predicted: false,
        limitations: [
          'Damage condition inventory only; automated root-cause diagnosis, severity rating, and remaining life prediction are disabled.',
        ],
      },
      active_investigation: {
        investigation_id: 'INV-2026-09',
        status: 'HEURISTIC_RECOMMENDATION_NOT_EXPERIMENTALLY_VALIDATED',
        methodology: {
          scoring: 'HEURISTIC_EVIDENCE_GAP_COVERAGE',
          human_review_required: true,
        },
        recommendations: [
          {
            recommendation_rank: 1,
            category: 'phase_information',
            method: 'XRD / EBSD Phase Indexing',
            suggested_techniques: ['X-ray Diffraction', 'EBSD'],
            score: 0.92,
            score_type: 'heuristic_gap_priority',
            evidence_status: 'MISSING',
            reason: 'Phase fraction is missing for the reconstructed state.',
          },
          {
            recommendation_rank: 2,
            category: 'grain_characterization',
            method: 'Prior Austenite Grain Size Measurement',
            suggested_techniques: ['Optical Metallography', 'EBSD'],
            score: 0.85,
            score_type: 'heuristic_gap_priority',
            evidence_status: 'MISSING',
            reason: 'Grain size distribution has not been attached to this material record.',
          },
        ],
        limitations: [
          'Recommendations are heuristic next-step suggestions and are not experimentally validated.',
          'Planned suggestions are not completed experiments.',
        ],
      },
      scientific_scope: {
        definitive_material_identification_claimed: false,
        missing_evidence_imputed: false,
        experimental_validation_completed: false,
        automated_damage_diagnosis_enabled: false,
      },
      limitations: [
        'Demonstration fixture reconstruction output; not real scientific data.',
        'Absence of documented evidence in any category does not prove physical absence.',
      ],
    };
  },
};

function makeHttpError(
  status: number,
  message: string,
  url: string,
  payload?: ApiError['payload'],
  statusText = 'Unprocessable Entity'
): ApiError {
  return {
    kind: 'http_error',
    status,
    statusText,
    url,
    message,
    payload: payload ?? null,
  };
}

export function handleDemoRequest<T>(
  method: string,
  path: string,
  opts?: { body?: unknown }
): Promise<T> {
  return new Promise((resolve, reject) => {
    window.setTimeout(() => {
      const clean = path.split('?')[0];
      const reqBody =
        opts?.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)
          ? (opts.body as Record<string, unknown>)
          : {};

      if (clean === '/api/v1/health') return resolve(DEMO_FIXTURES.health as T);
      if (clean === '/openapi.json') return resolve(DEMO_FIXTURES.openapi as T);
      if (clean === '/api/v1/models') return resolve(DEMO_FIXTURES.models as T);
      if (clean === '/api/v1/materials') return resolve({ materials: DEMO_FIXTURES.materials } as T);

      if (clean === PREDICTION_ENDPOINTS.tensile_strength && method === 'POST') {
        return resolve(DEMO_FIXTURES.computePrediction('tensile_strength', reqBody) as T);
      }
      if (clean === PREDICTION_ENDPOINTS.yield_strength && method === 'POST') {
        return resolve(DEMO_FIXTURES.computePrediction('yield_strength', reqBody) as T);
      }
      if (clean === PREDICTION_ENDPOINTS.inclusion_classifier && method === 'POST') {
        const feat =
          reqBody.features &&
          typeof reqBody.features === 'object' &&
          !Array.isArray(reqBody.features)
            ? (reqBody.features as Record<string, unknown>)
            : {};
        const expectedKeys = [
          'C',
          'N',
          'O',
          'F',
          'Na',
          'Mg',
          'Al',
          'Si',
          'S',
          'K',
          'Ca',
          'Ti',
          'Cr',
          'Mn',
          'Fe',
          'La',
          'Ce',
        ];
        const expectedSet = new Set(expectedKeys);
        const missingFeatures = expectedKeys.filter(
          (k) =>
            feat[k] === undefined ||
            feat[k] === null ||
            feat[k] === '' ||
            !Number.isFinite(Number(feat[k]))
        );
        const unexpectedFeatures = Object.keys(feat).filter((k) => !expectedSet.has(k));
        if (missingFeatures.length || unexpectedFeatures.length) {
          const errPayload = {
            detail: {
              message: 'Inclusion classifier features must match the 17 required element features.',
              missing_features: missingFeatures,
              unexpected_features: unexpectedFeatures,
            },
          };
          return reject(
            makeHttpError(422, errPayload.detail.message, clean, errPayload, 'Unprocessable Entity')
          );
        }
        return resolve(DEMO_FIXTURES.computePrediction('inclusion_classifier', reqBody) as T);
      }

      if (clean === '/api/v1/material/identity/candidates' && method === 'POST') {
        return resolve(DEMO_FIXTURES.identityCandidates(reqBody) as T);
      }
      if (clean === '/api/v1/material/state/reconstruct') {
        return resolve(DEMO_FIXTURES.reconstructState(reqBody) as T);
      }

      if (clean === '/api/v1/damage/assess') {
        const matId = String(reqBody.material_id || 'UNSPECIFIED').trim();
        const hasDemoObs = matId === 'MAT-4340-QT';
        return resolve({
          status: 'EVIDENCE_INVENTORY_ONLY',
          material_id: matId,
          evidence_status: hasDemoObs ? 'PARTIAL_COMPUTATIONAL_FLAG' : 'NO_DAMAGE_EVIDENCE',
          observation_count: hasDemoObs ? 1 : 0,
          excluded_record_count: 0,
          diagnosis_performed: false,
          severity_assessed: false,
          remaining_life_predicted: false,
          observations: hasDemoObs
            ? [
                {
                  evidence_id: 'EVD-2026-005',
                  measured_quantity: 'microcrack_density_proxy',
                  value: 0.04,
                  unit: 'mm^-1',
                  source_type: 'COMPUTATIONAL',
                  provenance_classification: 'DERIVED_VALUE',
                },
              ]
            : [],
          limitations: [
            'Damage condition inventory only; automated root-cause diagnosis is not performed.',
            'Severity assessment and remaining life prediction are disabled without validated NDE or fractographic evidence.',
          ],
        } as T);
      }

      if (clean === '/api/v1/fatigue/response') {
        return resolve({ records: DEMO_FIXTURES.fatigueResponse } as T);
      }
      if (clean === '/api/v1/microstructure/maps') {
        return resolve({ maps: DEMO_FIXTURES.microstructureMaps } as T);
      }
      if (clean === '/api/v1/microstructure/provenance') {
        return resolve(DEMO_FIXTURES.microstructureProvenance as T);
      }

      const featMatch = clean.match(/^\/api\/v1\/microstructure\/maps\/([^/]+)\/features$/);
      if (featMatch) {
        const f = DEMO_FIXTURES.microstructureFeatures[decodeURIComponent(featMatch[1])];
        return f
          ? resolve(f as T)
          : reject(makeHttpError(404, 'Map features not found', clean, null, 'Not Found'));
      }
      const uniMatch = clean.match(/^\/api\/v1\/microstructure\/maps\/([^/]+)\/unified$/);
      if (uniMatch) {
        const f = DEMO_FIXTURES.microstructureFeatures[decodeURIComponent(uniMatch[1])];
        return f
          ? resolve((f.unified || {}) as T)
          : reject(makeHttpError(404, 'Unified map summary not found', clean, null, 'Not Found'));
      }

      if (clean === '/api/v1/process/history') {
        return resolve({
          engine: 'MAT-X Process History Reconstruction Engine',
          status: 'DOCUMENTED_PROCESS_EVIDENCE_ONLY',
          lookup_type: 'ALL',
          record_count: DEMO_FIXTURES.processHistory.length,
          records: DEMO_FIXTURES.processHistory,
          limitations: [
            'Demonstration fixture process records. Missing process fields do not prove processing never occurred.',
          ],
        } as T);
      }
      if (clean === '/api/v1/process/history/analysis') {
        return resolve({
          engine: 'MAT-X Process History Reconstruction Engine',
          status: 'DOCUMENTED_PROCESS_EVIDENCE_ONLY',
          record_count: DEMO_FIXTURES.processHistory.length,
          unique_heats: 2,
          unique_grades: 2,
          complete_documented_records: DEMO_FIXTURES.processHistory.length,
          partial_documented_records: 0,
          limitations: [
            'Heat HT-2026-031 has no digitized thermal process trace in the demonstration fixture dataset.',
          ],
        } as T);
      }

      const heatMatch = clean.match(/^\/api\/v1\/process\/history\/heat\/([^/]+)$/);
      if (heatMatch) {
        const hid = decodeURIComponent(heatMatch[1]);
        const recs = DEMO_FIXTURES.processHistory.filter(
          (r) => String(r.heat_id || '').toUpperCase() === hid.toUpperCase()
        );
        return resolve({
          engine: 'MAT-X Process History Reconstruction Engine',
          heat_id: hid,
          lookup_type: 'HEAT_ID',
          status: recs.length ? 'DOCUMENTED_PROCESS_EVIDENCE_ONLY' : 'NO_MATCH',
          record_count: recs.length,
          records: recs,
          limitations: ['Demonstration fixture lookup by heat_id.'],
        } as T);
      }
      const gradeMatch = clean.match(/^\/api\/v1\/process\/history\/grade\/([^/]+)$/);
      if (gradeMatch) {
        const gid = decodeURIComponent(gradeMatch[1]);
        const recs = DEMO_FIXTURES.processHistory.filter(
          (r) => String(r.grade_id || '').toUpperCase() === gid.toUpperCase()
        );
        return resolve({
          engine: 'MAT-X Process History Reconstruction Engine',
          grade_id: gid,
          lookup_type: 'GRADE_ID',
          status: recs.length ? 'DOCUMENTED_PROCESS_EVIDENCE_ONLY' : 'NO_MATCH',
          record_count: recs.length,
          records: recs,
          limitations: ['Demonstration fixture lookup by grade_id.'],
        } as T);
      }

      if (clean === '/api/v1/evidence' && method === 'GET') {
        return resolve({ records: DEMO_FIXTURES.evidence } as T);
      }
      if (clean === '/api/v1/evidence' && method === 'POST') {
        const reqKeys = [
          'material_id',
          'evidence_category',
          'measured_quantity',
          'source_type',
          'provenance_classification',
        ];
        const missing = reqKeys.filter(
          (k) => !reqBody[k] || String(reqBody[k]).trim() === ''
        );
        if (missing.length) {
          return reject(
            makeHttpError(
              422,
              missing.map((k) => `body.${k}: Field required`).join('\n'),
              clean,
              {
                detail: missing.map((k) => ({
                  loc: ['body', k],
                  msg: 'Field required',
                  type: 'missing',
                })),
              }
            )
          );
        }
        const newId = `EVD-2026-${String(DEMO_FIXTURES.evidence.length + 1).padStart(3, '0')}`;
        const rec: EvidenceRecord = {
          evidence_id: newId,
          material_id: String(reqBody.material_id),
          investigation_id: reqBody.investigation_id ? String(reqBody.investigation_id) : null,
          evidence_category: String(reqBody.evidence_category),
          measured_quantity: String(reqBody.measured_quantity),
          value:
            reqBody.value !== '' && reqBody.value !== null && reqBody.value !== undefined
              ? Number(reqBody.value)
              : null,
          unit: reqBody.unit ? String(reqBody.unit) : null,
          uncertainty_value:
            reqBody.uncertainty_value !== '' &&
            reqBody.uncertainty_value !== null &&
            reqBody.uncertainty_value !== undefined
              ? Number(reqBody.uncertainty_value)
              : null,
          measurement_method: reqBody.measurement_method
            ? String(reqBody.measurement_method)
            : null,
          test_standard: reqBody.test_standard ? String(reqBody.test_standard) : null,
          source_type: String(reqBody.source_type),
          source_name: reqBody.source_name ? String(reqBody.source_name) : null,
          source_record_id: reqBody.source_record_id ? String(reqBody.source_record_id) : null,
          doi_or_url: reqBody.doi_or_url ? String(reqBody.doi_or_url) : null,
          specimen_id: reqBody.specimen_id ? String(reqBody.specimen_id) : null,
          observed_at: reqBody.observed_at ? String(reqBody.observed_at) : new Date().toISOString(),
          provenance_classification: String(reqBody.provenance_classification),
          validation_status: 'REGISTERED_APPEND_ONLY',
          file_metadata: null,
        };
        DEMO_FIXTURES.evidence.unshift(rec);
        return resolve(rec as T);
      }

      if (clean === '/api/v1/evidence/upload' && method === 'POST') {
        const fd = opts?.body;
        const file = fd instanceof FormData ? fd.get('file') : null;
        const rawMeta = fd instanceof FormData ? fd.get('metadata') : null;
        let meta: Record<string, unknown> = {};
        if (typeof rawMeta === 'string' && rawMeta.trim()) {
          try {
            meta = JSON.parse(rawMeta) as Record<string, unknown>;
          } catch {
            return reject(makeHttpError(422, 'Invalid JSON in FormData metadata field', clean));
          }
        }
        const reqKeys = [
          'material_id',
          'evidence_category',
          'measured_quantity',
          'source_type',
          'provenance_classification',
        ];
        const missing = reqKeys.filter((k) => !meta[k] || String(meta[k]).trim() === '');
        if (!(file instanceof File) || missing.length) {
          return reject(
            makeHttpError(
              422,
              `${!(file instanceof File) ? 'file is required. ' : ''}${missing
                .map((k) => `metadata.${k} required`)
                .join(', ')}`,
              clean
            )
          );
        }
        const newId = `EVD-2026-${String(DEMO_FIXTURES.evidence.length + 1).padStart(3, '0')}`;
        const rec: EvidenceRecord = {
          evidence_id: newId,
          material_id: String(meta.material_id),
          investigation_id: meta.investigation_id ? String(meta.investigation_id) : null,
          evidence_category: String(meta.evidence_category),
          measured_quantity: String(meta.measured_quantity),
          value:
            meta.value !== undefined && meta.value !== null && meta.value !== ''
              ? Number(meta.value)
              : null,
          unit: meta.unit ? String(meta.unit) : null,
          uncertainty_value:
            meta.uncertainty_value !== undefined &&
            meta.uncertainty_value !== null &&
            meta.uncertainty_value !== ''
              ? Number(meta.uncertainty_value)
              : null,
          measurement_method: meta.measurement_method ? String(meta.measurement_method) : null,
          test_standard: meta.test_standard ? String(meta.test_standard) : null,
          source_type: String(meta.source_type),
          source_name: meta.source_name ? String(meta.source_name) : null,
          source_record_id: meta.source_record_id ? String(meta.source_record_id) : null,
          doi_or_url: meta.doi_or_url ? String(meta.doi_or_url) : null,
          specimen_id: meta.specimen_id ? String(meta.specimen_id) : null,
          observed_at: meta.observed_at ? String(meta.observed_at) : new Date().toISOString(),
          provenance_classification: String(meta.provenance_classification),
          validation_status: 'FILE_ATTACHED',
          file_metadata: {
            filename: file.name,
            content_type: file.type || 'application/octet-stream',
            size_bytes: file.size,
          },
          file_content: `Uploaded fixture artifact placeholder for ${file.name}`,
        };
        DEMO_FIXTURES.evidence.unshift(rec);
        return resolve(rec as T);
      }

      const evdFileMatch = clean.match(/^\/api\/v1\/evidence\/([^/]+)\/file$/);
      if (evdFileMatch) {
        const eid = decodeURIComponent(evdFileMatch[1]);
        const item = DEMO_FIXTURES.evidence.find((e) => e.evidence_id === eid);
        if (!item || !item.file_metadata) {
          return reject(
            makeHttpError(404, `No file attached to ${eid}`, clean, null, 'Not Found')
          );
        }
        return resolve(
          new Blob([item.file_content || 'MAT-X fixture file'], {
            type: item.file_metadata.content_type || 'text/plain',
          }) as T
        );
      }

      const evdMatch = clean.match(/^\/api\/v1\/evidence\/([^/]+)$/);
      if (evdMatch) {
        const eid = decodeURIComponent(evdMatch[1]);
        const item = DEMO_FIXTURES.evidence.find((e) => e.evidence_id === eid);
        return item
          ? resolve(item as T)
          : reject(makeHttpError(404, 'Evidence record not found', clean, null, 'Not Found'));
      }

      if (
        clean === '/api/v1/investigation/recommend' ||
        clean === '/api/v1/investigation/recommend/persist'
      ) {
        const isPersist = clean === '/api/v1/investigation/recommend/persist';
        const suppliedEvidence =
          reqBody.evidence && typeof reqBody.evidence === 'object' && !Array.isArray(reqBody.evidence)
            ? (reqBody.evidence as Record<string, unknown>)
            : { chemical_composition: { C: 0.4 }, process_history: { quench_medium: 'oil' } };
        const suppliedKeys = Object.keys(suppliedEvidence);
        const recs = [
          {
            recommendation_rank: 1,
            priority_rank: 2,
            category: 'microstructure',
            method: 'Microstructure characterization',
            suggested_techniques: ['Optical microscopy', 'SEM'],
            score: 0.65,
            missing_evidence_score: 1.0,
            uncertainty_score: 0.0,
            score_type: 'HEURISTIC_INVESTIGATION_PRIORITY',
            information_gain: null,
            evidence_status: 'MISSING',
            empirical_evidence: { status: 'NOT_EMPIRICALLY_EVALUATED' },
            reason: 'Reveals phases, morphology, and subsurface oxide distribution.',
            ...(isPersist ? { experiment_status: 'PLANNED' } : {}),
          },
          {
            recommendation_rank: 2,
            priority_rank: 1,
            category: 'mechanical_properties',
            method: 'Uniaxial tensile & hardness testing',
            suggested_techniques: ['ASTM E8 Tensile', 'Rockwell C'],
            score: 0.58,
            missing_evidence_score: 1.0,
            uncertainty_score: 0.0,
            score_type: 'HEURISTIC_INVESTIGATION_PRIORITY',
            information_gain: null,
            evidence_status: 'MISSING',
            empirical_evidence: { status: 'NOT_EMPIRICALLY_EVALUATED' },
            reason: 'Mechanical property records are missing for verification.',
            ...(isPersist ? { experiment_status: 'PLANNED' } : {}),
          },
        ];
        return resolve({
          engine: 'MAT-X Investigation Recommendation Engine',
          engine_version: '1.0.0-fixture',
          material_id: String(reqBody.material_id || 'MAT-4340-QT'),
          material_family: String(reqBody.material_family || 'low_alloy_steel'),
          investigation_goal: String(
            reqBody.investigation_goal ||
              reqBody.goal ||
              'Verify fatigue crack initiation mechanism and close evidence gaps.'
          ),
          investigation_id: isPersist ? 'INV-2026-09' : undefined,
          status: isPersist
            ? 'OPEN'
            : 'HEURISTIC_RECOMMENDATION_NOT_EXPERIMENTALLY_VALIDATED',
          evidence_summary: {
            supported_categories: 7,
            evaluated_categories: 7,
            provided_categories: suppliedKeys.length,
            available_categories: suppliedKeys.length,
            available_category_names: suppliedKeys,
            missing_categories: [
              'damage_condition',
              'grain_size',
              'microstructure',
              'phase_information',
              'mechanical_properties',
            ],
          },
          recommendations: recs,
          recommendation_count: recs.length,
          methodology: {
            scoring: 'Weighted heuristic gap coverage across 7 evidence categories.',
            score_range: [0, 1],
            interpretation: 'Higher score indicates higher heuristic priority for evidence collection.',
            human_review_required: true,
            empirical_context:
              'Heuristic ranking is not Shannon information gain and is not experimentally validated.',
          },
          limitations: [
            'Suggestions only. Not completed experiments.',
            'Heuristic prioritization does not compute formal Bayesian or Shannon information gain.',
          ],
        } as T);
      }

      const qStr = path.includes('?') ? path.split('?')[1] : '';
      const qParams = new URLSearchParams(qStr);
      const limitNum = Math.max(1, Number(qParams.get('limit') || 25));
      const offsetNum = Math.max(0, Number(qParams.get('offset') || 0));

      if (clean === '/api/v1/datasets/steelbench/records') {
        let rows = DEMO_FIXTURES.datasetsBySource.steelbench.records.slice();
        (['heat_id', 'grade_id', 'steel_family', 'source', 'data_tier'] as const).forEach((fk) => {
          const fv = (qParams.get(fk) || '').trim().toLowerCase();
          if (fv) rows = rows.filter((r) => String(r[fk] || '').toLowerCase().includes(fv));
        });
        const qv = (qParams.get('query') || '').trim().toLowerCase();
        if (qv) rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(qv));
        const paged = rows.slice(offsetNum, offsetNum + limitNum);
        const resp: DatasetQueryResponse = {
          source: 'steelbench',
          status: 'AVAILABLE',
          total_matches: rows.length,
          total: rows.length,
          record_count: paged.length,
          limit: limitNum,
          offset: offsetNum,
          scientific_notice: DEMO_FIXTURES.datasetsBySource.steelbench.scientific_notice,
          records: paged,
        };
        return resolve(resp as T);
      }

      if (clean === '/api/v1/datasets/local') {
        return resolve({
          source: 'local',
          status: 'AVAILABLE',
          scientific_notice: 'Local dataset catalog lists files present in the workspace data directory.',
          files: DEMO_FIXTURES.datasetsBySource.localFiles,
        } as T);
      }

      if (clean === '/api/v1/datasets/local/records') {
        const fname = (qParams.get('filename') || '').trim();
        if (!fname) {
          return reject(
            makeHttpError(422, 'query.filename: Field required', clean, {
              detail: [{ loc: ['query', 'filename'], msg: 'Field required', type: 'missing' }],
            })
          );
        }
        const allRows = DEMO_FIXTURES.datasetsBySource.localRecordsByFile[fname] || [];
        const paged = allRows.slice(offsetNum, offsetNum + limitNum);
        return resolve({
          source: 'local',
          filename: fname,
          status: allRows.length ? 'AVAILABLE' : 'EMPTY',
          total: allRows.length,
          record_count: paged.length,
          limit: limitNum,
          offset: offsetNum,
          scientific_notice: `Local records reflect raw CSV/JSON contents from ${fname}.`,
          records: paged,
        } as T);
      }

      if (clean === '/api/v1/datasets/jarvis/structures') {
        const rawElems = qParams
          .getAll('elements')
          .flatMap((v) => String(v || '').split(/[\s,]+/))
          .map((s) => s.trim())
          .filter(Boolean);
        if (!rawElems.length) {
          return reject(
            makeHttpError(422, 'query.elements: Field required', clean, {
              detail: [{ loc: ['query', 'elements'], msg: 'Field required', type: 'missing' }],
            })
          );
        }
        const tokens = rawElems.map((s) => s.toLowerCase());
        const rows = DEMO_FIXTURES.datasetsBySource.jarvis.records.filter((r) =>
          tokens.every(
            (t) =>
              (r.elements || []).some((e) => e.toLowerCase() === t) ||
              String(r.formula || '').toLowerCase().includes(t)
          )
        );
        const paged = rows.slice(offsetNum, offsetNum + limitNum);
        return resolve({
          source: 'jarvis',
          elements: rawElems,
          status: 'AVAILABLE',
          total: rows.length,
          record_count: paged.length,
          limit: limitNum,
          offset: offsetNum,
          scientific_notice: DEMO_FIXTURES.datasetsBySource.jarvis.scientific_notice,
          records: paged,
        } as T);
      }

      if (clean === '/api/v1/datasets/aflow/search') {
        const rawElems = qParams
          .getAll('elements')
          .flatMap((v) => String(v || '').split(/[\s,]+/))
          .map((s) => s.trim())
          .filter(Boolean);
        if (!rawElems.length) {
          return reject(
            makeHttpError(422, 'query.elements: Field required', clean, {
              detail: [{ loc: ['query', 'elements'], msg: 'Field required', type: 'missing' }],
            })
          );
        }
        const tokens = rawElems.map((s) => s.toLowerCase());
        const rows = DEMO_FIXTURES.datasetsBySource.aflow.records.filter((r) =>
          tokens.every(
            (t) =>
              (r.elements || []).some((e) => e.toLowerCase() === t) ||
              String(r.compound || '').toLowerCase().includes(t)
          )
        );
        const paged = rows.slice(offsetNum, offsetNum + limitNum);
        return resolve({
          source: 'aflow',
          elements: rawElems,
          status: 'AVAILABLE',
          total: rows.length,
          record_count: paged.length,
          limit: limitNum,
          offset: offsetNum,
          scientific_notice: DEMO_FIXTURES.datasetsBySource.aflow.scientific_notice,
          records: paged,
        } as T);
      }

      if (clean === '/api/v1/datasets/zenodo/search') {
        const zq = (qParams.get('query') || '').trim();
        if (!zq) {
          return reject(
            makeHttpError(422, 'query.query: Field required', clean, {
              detail: [{ loc: ['query', 'query'], msg: 'Field required', type: 'missing' }],
            })
          );
        }
        const ql = zq.toLowerCase();
        const rows = DEMO_FIXTURES.datasetsBySource.zenodo.records.filter((r) =>
          JSON.stringify(r).toLowerCase().includes(ql)
        );
        const paged = rows.slice(offsetNum, offsetNum + limitNum);
        return resolve({
          source: 'zenodo',
          query: zq,
          status: 'AVAILABLE',
          total: rows.length,
          record_count: paged.length,
          limit: limitNum,
          offset: offsetNum,
          scientific_notice: DEMO_FIXTURES.datasetsBySource.zenodo.scientific_notice,
          records: paged,
        } as T);
      }

      if (clean === '/api/v1/engineering/report') {
        const recon = DEMO_FIXTURES.reconstructState(reqBody);
        const matId = recon.material?.material_id || String(reqBody.material_id || 'MAT-4340-QT');
        const matFam =
          recon.material?.material_family || String(reqBody.material_family || 'low_alloy_steel');
        const evCategories: Record<string, { status?: string | null; provenance?: string | null; source?: string | null; value?: null }> = {};
        Object.entries(recon.evidence || {}).forEach(([k, v]) => {
          evCategories[k] = {
            status: v.status,
            provenance: typeof v.provenance === 'string' ? v.provenance : null,
            source: typeof v.source === 'string' ? v.source : null,
            value: null,
          };
        });
        const reportResp: EngineeringReportResponse = {
          report: {
            title: `Engineering Characterization Report — ${matId}`,
            report_schema_version: '1.0.0',
            generated_at: new Date().toISOString(),
            report_status: recon.status || 'PARTIAL_EVIDENCE_REPORT',
          },
          material: {
            material_id: matId,
            material_family: matFam,
          },
          executive_summary: {
            evidence_categories_available: recon.evidence_summary?.available_categories ?? 0,
            evidence_categories_supported: recon.evidence_summary?.supported_categories ?? 7,
            missing_evidence_categories: recon.evidence_summary?.missing_categories ?? [],
            coverage_fraction: recon.evidence_summary?.category_coverage_fraction ?? 0,
            coverage_interpretation: recon.evidence_summary?.interpretation ?? '',
            engineering_decision: 'DO_NOT_CERTIFY_WITHOUT_EXPERIMENTAL_GAP_CLOSURE',
          },
          source_evidence: {
            categories: evCategories,
            interpretation: recon.evidence_summary?.interpretation ?? null,
          },
          validated_evidence_registry: {
            status: 'AVAILABLE',
            record_count: DEMO_FIXTURES.evidence.filter((e) => e.material_id === matId).length,
            records: DEMO_FIXTURES.evidence.filter((e) => e.material_id === matId),
          },
          material_identity_assessment: recon.material_identity_assessment,
          damage_condition_assessment: {
            excluded_record_count: 0,
            observations: [],
            ...recon.damage_condition_assessment,
          },
          active_investigation: {
            result: {
              status: recon.active_investigation?.status ?? null,
              methodology: recon.active_investigation?.methodology ?? null,
              recommendations: recon.active_investigation?.recommendations ?? [],
              limitations: ['Investigation recommendations are heuristic and remain in PLANNED state.'],
            },
            experiment_g_evidence: {
              status: 'NOT_PRESENT',
              reason: 'No Experiment G empirical validation records are registered for this material.',
            },
            interpretation:
              'Priority actions target missing phase and grain characterization evidence.',
          },
          prediction_results: {
            status: 'NOT_EXECUTED_IN_REPORT_SYNTHESIS',
            models_evaluated: 0,
          },
          scientific_scope: recon.scientific_scope,
          limitations: [
            'DEMONSTRATION FIXTURE REPORT — NOT REAL SCIENTIFIC DATA.',
            'Rockwell C hardness remains unavailable and is not inferred.',
            'Investigation recommendations are heuristic and require human engineering sign-off.',
          ],
          engineering_disclaimer:
            'This report summarizes documented evidence and heuristic gap rankings only; it does not constitute fitness-for-service certification or regulatory approval.',
        };
        return resolve(reportResp as T);
      }

      return reject(
        makeHttpError(404, `No demo fixture handler for ${method} ${path}`, clean, null, 'Not Found')
      );
    }, 120);
  });
}
