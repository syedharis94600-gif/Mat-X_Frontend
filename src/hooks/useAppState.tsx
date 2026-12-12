import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_BASE_URL,
  apiRequest,
  extractCollection,
  fetchHealth,
  fetchModels,
  fetchOpenApiSpec,
  parseRegisteredModels,
  resolvePath,
  type ApiClientConfig,
} from '@/src/api';
import type {
  ApiError,
  DatasetAvailabilityState,
  DatasetQueryResponse,
  DatasetSourceKey,
  DatasetStatusMap,
  EngineeringReportResponse,
  EvidenceRecord,
  FatigueResponsePayload,
  FatigueResponsePoint,
  HealthState,
  InvestigationRecommendationResult,
  InvestigationSubmitMeta,
  MaterialStateReconstructionResponse,
  MicrostructureMap,
  MicrostructureMapsResponse,
  MicrostructureProvenance,
  ModelsState,
  OpenApiPathItem,
  OpenApiSpec,
  OpenApiState,
  ProcessHistoryAnalysisResponse,
  ProcessHistoryRecord,
  SteelBenchRecord,
  StoredSettings,
  StrengthPredictionResultEntry,
  ToastMessage,
  InclusionClassificationResponse,
  DamageAssessmentResponse,
} from '@/src/types';
import { extractDatasetDetail, isDatasetNotProvisionedError } from '@/src/utils/validation';

const STORAGE_KEY = 'matx_settings';

interface AppSettingsState {
  baseUrl: string;
  demoMode: boolean;
  precision: number;
  compactTables: boolean;
}

interface AppCacheState {
  materials: SteelBenchRecord[] | null;
  materialsTotalMatches: number | null;
  evidence: EvidenceRecord[] | null;
  maps: MicrostructureMap[] | null;
  provenance: MicrostructureProvenance | null;
  processHistory: ProcessHistoryRecord[] | null;
  processAnalysis: ProcessHistoryAnalysisResponse | null;
  fatigue: FatigueResponsePoint[] | null;
  datasetsBySource: Partial<Record<DatasetSourceKey, DatasetQueryResponse>>;
}

const INITIAL_DATASET_STATUS: DatasetStatusMap = {
  fatigue: 'unknown',
  microstructure: 'unknown',
  experimentG: 'unknown',
  fatigueDetail: '',
  microstructureDetail: '',
  experimentGDetail: '',
};

const INITIAL_CACHE: AppCacheState = {
  materials: null,
  materialsTotalMatches: null,
  evidence: null,
  maps: null,
  provenance: null,
  processHistory: null,
  processAnalysis: null,
  fatigue: null,
  datasetsBySource: {},
};

function loadStoredConfig(): StoredSettings {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as StoredSettings)
      : {};
  } catch {
    return {};
  }
}

function getInitialSettings(): AppSettingsState {
  const s = loadStoredConfig();
  return {
    baseUrl:
      typeof s.baseUrl === 'string' && s.baseUrl.trim()
        ? s.baseUrl.trim().replace(/\/+$/, '')
        : DEFAULT_BASE_URL,
    demoMode: s.demoMode === true,
    precision:
      typeof s.precision === 'number' &&
      Number.isInteger(s.precision) &&
      s.precision >= 1 &&
      s.precision <= 4
        ? s.precision
        : 2,
    compactTables: s.compactTables === true,
  };
}

function saveStoredConfig(next: AppSettingsState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        baseUrl: next.baseUrl,
        demoMode: Boolean(next.demoMode),
        precision: next.precision,
        compactTables: Boolean(next.compactTables),
      })
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export interface AppContextValue {
  settings: AppSettingsState;
  clientConfig: ApiClientConfig;
  selectedMaterialId: string | null;
  setSelectedMaterialId: (id: string | null) => void;
  health: HealthState;
  openapi: OpenApiState;
  models: ModelsState;
  datasetStatus: DatasetStatusMap;
  updateDatasetStatus: (patch: Partial<DatasetStatusMap>) => void;
  cache: AppCacheState;
  setCacheSlice: <K extends keyof AppCacheState>(key: K, value: AppCacheState[K]) => void;
  clearCache: () => void;
  updateSettings: (
    patch: Partial<AppSettingsState>,
    options?: { clearCache?: boolean }
  ) => AppSettingsState;
  resetBaseUrl: () => AppSettingsState;
  probeBackend: (overrideSettings?: AppSettingsState) => Promise<boolean>;
  probeDatasetStatuses: (cfgOverride?: ApiClientConfig) => Promise<void>;
  lastPrediction: StrengthPredictionResultEntry[] | null;
  setLastPrediction: (v: StrengthPredictionResultEntry[] | null) => void;
  lastInclusion: InclusionClassificationResponse | null;
  setLastInclusion: (v: InclusionClassificationResponse | null) => void;
  lastReconstruction: MaterialStateReconstructionResponse | null;
  setLastReconstruction: (v: MaterialStateReconstructionResponse | null) => void;
  lastDamage: DamageAssessmentResponse | null;
  setLastDamage: (v: DamageAssessmentResponse | null) => void;
  lastInvestigation: InvestigationRecommendationResult | null;
  setLastInvestigation: (v: InvestigationRecommendationResult | null) => void;
  lastInvestigationMeta: InvestigationSubmitMeta | null;
  setLastInvestigationMeta: (v: InvestigationSubmitMeta | null) => void;
  lastReport: EngineeringReportResponse | null;
  setLastReport: (v: EngineeringReportResponse | null) => void;
  toasts: ToastMessage[];
  showToast: (message: string, kind?: 'ok' | 'error' | 'info') => void;
}

const AppStateContext = createContext<AppContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettingsState>(() => getInitialSettings());
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthState>({
    status: 'checking',
    data: null,
    error: null,
    checkedAt: null,
  });
  const [openapi, setOpenapi] = useState<OpenApiState>({
    loaded: false,
    spec: null,
    paths: {},
    error: null,
  });
  const [models, setModels] = useState<ModelsState>({
    loaded: false,
    items: [],
    byName: {},
    raw: null,
    error: null,
  });
  const [datasetStatus, setDatasetStatus] = useState<DatasetStatusMap>(
    INITIAL_DATASET_STATUS
  );
  const [cache, setCache] = useState<AppCacheState>(INITIAL_CACHE);

  const [lastPrediction, setLastPrediction] = useState<StrengthPredictionResultEntry[] | null>(null);
  const [lastInclusion, setLastInclusion] = useState<InclusionClassificationResponse | null>(null);
  const [lastReconstruction, setLastReconstruction] = useState<MaterialStateReconstructionResponse | null>(null);
  const [lastDamage, setLastDamage] = useState<DamageAssessmentResponse | null>(null);
  const [lastInvestigation, setLastInvestigation] = useState<InvestigationRecommendationResult | null>(null);
  const [lastInvestigationMeta, setLastInvestigationMeta] = useState<InvestigationSubmitMeta | null>(null);
  const [lastReport, setLastReport] = useState<EngineeringReportResponse | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(0);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const openapiRef = useRef(openapi);
  openapiRef.current = openapi;

  const clientConfig: ApiClientConfig = useMemo(
    () => ({
      baseUrl: settings.baseUrl,
      demoMode: settings.demoMode,
      openapiPaths: openapi.paths,
      openapiSpec: openapi.spec,
    }),
    [settings.baseUrl, settings.demoMode, openapi.paths, openapi.spec]
  );

  const showToast = useCallback(
    (message: string, kind: 'ok' | 'error' | 'info' = 'info') => {
      const id = ++toastIdRef.current;
      setToasts((prev) => [...prev, { id, message, kind }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const updateDatasetStatus = useCallback((patch: Partial<DatasetStatusMap>) => {
    setDatasetStatus((prev) => ({ ...prev, ...patch }));
  }, []);

  const setCacheSlice = useCallback(
    <K extends keyof AppCacheState>(key: K, value: AppCacheState[K]) => {
      setCache((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const clearCache = useCallback(() => {
    setCache(INITIAL_CACHE);
    setDatasetStatus(INITIAL_DATASET_STATUS);
  }, []);

  const updateSettings = useCallback(
    (
      patch: Partial<AppSettingsState>,
      options?: { clearCache?: boolean }
    ): AppSettingsState => {
      const merged: AppSettingsState = {
        baseUrl:
          patch.baseUrl !== undefined
            ? patch.baseUrl.trim().replace(/\/+$/, '')
            : settingsRef.current.baseUrl,
        demoMode:
          patch.demoMode !== undefined
            ? Boolean(patch.demoMode)
            : settingsRef.current.demoMode,
        precision:
          patch.precision !== undefined &&
          Number.isInteger(patch.precision) &&
          patch.precision >= 1 &&
          patch.precision <= 4
            ? patch.precision
            : settingsRef.current.precision,
        compactTables:
          patch.compactTables !== undefined
            ? Boolean(patch.compactTables)
            : settingsRef.current.compactTables,
      };
      settingsRef.current = merged;
      setSettings(merged);
      saveStoredConfig(merged);
      if (options?.clearCache) {
        setCache(INITIAL_CACHE);
        setDatasetStatus(INITIAL_DATASET_STATUS);
      }
      return merged;
    },
    []
  );

  const resetBaseUrl = useCallback((): AppSettingsState => {
    return updateSettings({ baseUrl: DEFAULT_BASE_URL }, { clearCache: true });
  }, [updateSettings]);

  const probeDatasetStatuses = useCallback(
    async (cfgOverride?: ApiClientConfig): Promise<void> => {
      const cfg: ApiClientConfig = cfgOverride ?? {
        baseUrl: settingsRef.current.baseUrl,
        demoMode: settingsRef.current.demoMode,
        openapiPaths: openapiRef.current.paths,
        openapiSpec: openapiRef.current.spec,
      };
      const fatPath = resolvePath(
        cfg.openapiPaths,
        '/api/v1/fatigue/response',
        ['/api/v1/fatigue/response/', '/api/v1/fatigue-response', '/api/v1/fatigue'],
        'GET'
      );
      const mapPath = resolvePath(
        cfg.openapiPaths,
        '/api/v1/microstructure/maps',
        ['/api/v1/microstructure/maps/', '/api/v1/microstructure'],
        'GET'
      );
      const expGPaths = Object.keys(cfg.openapiPaths || {}).filter(
        (p) => /experiment[-_]?g/i.test(p) && Boolean(cfg.openapiPaths?.[p]?.get)
      );

      const [fatRes, mapRes, expGRes] = await Promise.allSettled([
        apiRequest<FatigueResponsePayload>('GET', fatPath, cfg),
        apiRequest<MicrostructureMapsResponse>('GET', mapPath, cfg),
        expGPaths.length
          ? apiRequest<{ status?: string }>('GET', expGPaths[0], cfg)
          : Promise.resolve(null),
      ]);

      const nextStatus: Partial<DatasetStatusMap> = {};

      if (fatRes.status === 'fulfilled' && fatRes.value) {
        const pts = extractCollection<FatigueResponsePoint>(
          fatRes.value,
          cfg.openapiSpec,
          'GET',
          fatPath,
          ['records', 'data', 'points', 'items']
        );
        setCache((prev) => ({ ...prev, fatigue: pts }));
        nextStatus.fatigue = pts.length > 0 ? 'ready' : 'pending';
        nextStatus.fatigueDetail =
          pts.length > 0 ? '' : extractDatasetDetail(fatRes.value);
      } else if (
        fatRes.status === 'rejected' &&
        isDatasetNotProvisionedError(fatRes.reason as ApiError)
      ) {
        nextStatus.fatigue = 'pending';
        nextStatus.fatigueDetail = extractDatasetDetail(fatRes.reason);
      }

      if (mapRes.status === 'fulfilled' && mapRes.value) {
        const maps = extractCollection<MicrostructureMap>(
          mapRes.value,
          cfg.openapiSpec,
          'GET',
          mapPath,
          ['maps', 'items', 'records', 'data']
        );
        const rawMapCount =
          mapRes.value.map_count !== undefined
            ? Number(mapRes.value.map_count)
            : maps.length;
        setCache((prev) => ({ ...prev, maps }));
        if (maps.length > 0 && rawMapCount > 0) {
          nextStatus.microstructure = 'ready';
          nextStatus.microstructureDetail = '';
        } else {
          nextStatus.microstructure = 'pending';
          nextStatus.microstructureDetail =
            extractDatasetDetail(mapRes.value) || 'map_count: 0';
        }
      } else if (
        mapRes.status === 'rejected' &&
        isDatasetNotProvisionedError(mapRes.reason as ApiError)
      ) {
        nextStatus.microstructure = 'pending';
        nextStatus.microstructureDetail = extractDatasetDetail(mapRes.reason);
      }

      let expGState: DatasetAvailabilityState = 'pending';
      if (expGRes.status === 'fulfilled' && expGRes.value) {
        const stStr = String(expGRes.value.status || '').toUpperCase();
        expGState =
          !stStr ||
          stStr === 'UNAVAILABLE' ||
          stStr.includes('NOT_PROVISIONED') ||
          stStr.includes('MISSING')
            ? 'pending'
            : 'ready';
      }
      nextStatus.experimentG = expGState;

      setDatasetStatus((prev) => ({ ...prev, ...nextStatus }));
    },
    []
  );

  const probeBackend = useCallback(
    async (overrideSettings?: AppSettingsState): Promise<boolean> => {
      const target = overrideSettings ?? settingsRef.current;
      const baseCfg: ApiClientConfig = {
        baseUrl: target.baseUrl,
        demoMode: target.demoMode,
        openapiPaths: openapiRef.current.paths,
        openapiSpec: openapiRef.current.spec,
      };
      setHealth((prev) => ({ ...prev, status: 'checking', error: null }));

      try {
        const healthData = await fetchHealth(baseCfg);
        setHealth({
          status: 'connected',
          data: healthData,
          error: null,
          checkedAt: new Date().toISOString(),
        });

        const [oaRes, modRes] = await Promise.allSettled([
          fetchOpenApiSpec(baseCfg),
          fetchModels(baseCfg),
        ]);

        let activePaths: Record<string, OpenApiPathItem> = openapiRef.current.paths;
        let activeSpec: OpenApiSpec | null = openapiRef.current.spec;

        if (oaRes.status === 'fulfilled' && oaRes.value?.paths) {
          activeSpec = oaRes.value;
          activePaths = oaRes.value.paths;
          const nextOa: OpenApiState = {
            loaded: true,
            spec: activeSpec,
            paths: activePaths,
            error: null,
          };
          openapiRef.current = nextOa;
          setOpenapi(nextOa);
        }

        const resolvedCfg: ApiClientConfig = {
          baseUrl: target.baseUrl,
          demoMode: target.demoMode,
          openapiPaths: activePaths,
          openapiSpec: activeSpec,
        };

        if (modRes.status === 'fulfilled' && modRes.value) {
          const parsed = parseRegisteredModels(modRes.value);
          setModels({
            loaded: true,
            items: parsed.items,
            byName: parsed.byName,
            raw: modRes.value,
            error: null,
          });
        } else if (modRes.status === 'rejected') {
          const resolvedModelsPath = activeSpec
            ? resolvePath(activePaths, '/api/v1/models', ['/api/v1/models/'], 'GET')
            : '/api/v1/models';
          if (resolvedModelsPath !== '/api/v1/models') {
            try {
              const retryMod = await fetchModels(resolvedCfg);
              const parsed = parseRegisteredModels(retryMod);
              setModels({
                loaded: true,
                items: parsed.items,
                byName: parsed.byName,
                raw: retryMod,
                error: null,
              });
            } catch (retryErr) {
              setModels({
                loaded: false,
                items: [],
                byName: {},
                raw: null,
                error: retryErr as ApiError,
              });
            }
          } else {
            setModels({
              loaded: false,
              items: [],
              byName: {},
              raw: null,
              error: modRes.reason as ApiError,
            });
          }
        }

        await probeDatasetStatuses(resolvedCfg);
        return true;
      } catch (err) {
        const apiErr = err as ApiError;
        setHealth({
          status: 'unavailable',
          data: null,
          error: apiErr,
          checkedAt: new Date().toISOString(),
        });
        const emptyOa: OpenApiState = {
          loaded: false,
          spec: null,
          paths: {},
          error: apiErr,
        };
        openapiRef.current = emptyOa;
        setOpenapi(emptyOa);
        setModels({
          loaded: false,
          items: [],
          byName: {},
          raw: null,
          error: apiErr,
        });
        return false;
      }
    },
    [probeDatasetStatuses]
  );

  // Start backend health probe immediately on startup (never blocked by splash screen)
  useEffect(() => {
    void probeBackend();
  }, [probeBackend]);

  const value: AppContextValue = useMemo(
    () => ({
      settings,
      clientConfig,
      selectedMaterialId,
      setSelectedMaterialId,
      health,
      openapi,
      models,
      datasetStatus,
      updateDatasetStatus,
      cache,
      setCacheSlice,
      clearCache,
      updateSettings,
      resetBaseUrl,
      probeBackend,
      probeDatasetStatuses,
      lastPrediction,
      setLastPrediction,
      lastInclusion,
      setLastInclusion,
      lastReconstruction,
      setLastReconstruction,
      lastDamage,
      setLastDamage,
      lastInvestigation,
      setLastInvestigation,
      lastInvestigationMeta,
      setLastInvestigationMeta,
      lastReport,
      setLastReport,
      toasts,
      showToast,
    }),
    [
      settings,
      clientConfig,
      selectedMaterialId,
      health,
      openapi,
      models,
      datasetStatus,
      updateDatasetStatus,
      cache,
      setCacheSlice,
      clearCache,
      updateSettings,
      resetBaseUrl,
      probeBackend,
      probeDatasetStatuses,
      lastPrediction,
      lastInclusion,
      lastReconstruction,
      lastDamage,
      lastInvestigation,
      lastInvestigationMeta,
      lastReport,
      toasts,
      showToast,
    ]
  );

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
