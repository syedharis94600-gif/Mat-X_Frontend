export type DatasetSourceKey = 'steelbench' | 'local' | 'jarvis' | 'aflow' | 'zenodo';

export interface LocalDatasetFile {
  filename: string;
  format?: string;
  size_bytes?: number;
  [key: string]: unknown;
}

export interface DatasetQueryResponse {
  source?: string;
  filename?: string;
  elements?: string[];
  query?: string;
  status?: string;
  total?: number;
  total_matches?: number;
  total_count?: number;
  record_count?: number;
  count?: number;
  limit?: number;
  offset?: number;
  scientific_notice?: string | Record<string, unknown> | null;
  limitations?: string[] | string | null;
  records?: Record<string, unknown>[];
  structures?: Record<string, unknown>[];
  results?: Record<string, unknown>[];
  entries?: Record<string, unknown>[];
  items?: Record<string, unknown>[];
  datasets?: Array<LocalDatasetFile | string>;
  files?: Array<LocalDatasetFile | string>;
  data?: Record<string, unknown>[];
  [key: string]: unknown;
}
