export interface EvidenceFileMetadata {
  filename?: string | null;
  content_type?: string | null;
  size_bytes?: number | null;
}

export interface EvidenceRecord {
  evidence_id: string;
  material_id?: string | null;
  investigation_id?: string | null;
  evidence_category?: string | null;
  measured_quantity?: string | null;
  value?: number | null;
  unit?: string | null;
  uncertainty_value?: number | null;
  uncertainty?: number | string | null;
  measurement_method?: string | null;
  method?: string | null;
  test_standard?: string | null;
  standard?: string | null;
  source_type?: string | null;
  source_category?: string | null;
  source_name?: string | null;
  source_record_id?: string | null;
  doi_or_url?: string | null;
  specimen_id?: string | null;
  specimen_info?: string | null;
  observed_at?: string | null;
  provenance_classification?: string | null;
  validation_status?: string | null;
  file_metadata?: EvidenceFileMetadata | null;
  file_content?: string | null;
  [key: string]: unknown;
}

export interface EvidenceCreatePayload {
  material_id: string;
  evidence_category: string;
  measured_quantity: string;
  source_type: string;
  provenance_classification: string;
  value?: number;
  unit?: string;
  uncertainty_value?: number;
  measurement_method?: string;
  test_standard?: string;
  source_name?: string;
  source_record_id?: string;
  doi_or_url?: string;
  specimen_id?: string;
  investigation_id?: string;
  observed_at?: string;
}

export interface EvidenceCollectionResponse {
  records?: EvidenceRecord[];
  evidence?: EvidenceRecord[];
  items?: EvidenceRecord[];
  data?: EvidenceRecord[];
}
