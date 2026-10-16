export type Disposition = "open" | "cleared" | "follow_up" | "selected_for_testing";
export type Severity = "high" | "medium" | "low";

export interface Engagement {
  id: number;
  client: string;
  period_start: string;
  period_end: string;
  created_at: number;
}

export interface EngagementState {
  engagement: Engagement | null;
  folder: string;
}

export interface User {
  username: string;
  role: "preparer" | "reviewer" | "manager" | "partner" | "quality_reviewer" | "read_only";
}

export interface Reconciliation {
  import_id: number;
  supplied: boolean;
  matches: boolean;
  accepted_rows: number;
  expected_rows: number | null;
  control_debits: number;
  expected_debits: number | null;
  control_credits: number;
  expected_credits: number | null;
  reconciled_at: number | null;
}

export interface ImportRow {
  id: number;
  kind: string;
  original_name: string;
  evidence_path: string;
  sha256: string;
  imported_at?: number;
  accepted_rows: number;
  rejected_rows: number;
  acknowledged_at: number | null;
  acknowledged_by: string | null;
  acknowledgement_note: string | null;
  reconciled_at?: number | null;
  reconciled_by?: string | null;
  reconciliation_note?: string | null;
  expected_rows: number | null;
  expected_debits: number | null;
  expected_credits: number | null;
  reconciliation: Reconciliation | null;
  supersedes_import_id: number | null;
}

export interface ModelRun {
  id: number;
  status: string;
  population_count: number;
  started_at: number;
  completed_at: number | null;
  limitation_note: string | null;
  model_name: string | null;
  validation_status: string | null;
  configuration: Record<string, unknown> | string;
}

export interface ReviewSetState {
  locked: boolean;
  event: "locked" | "reopened" | null;
  actor: string | null;
  reason: string | null;
  changed_at: number | null;
}

export interface ReviewSetEvent extends ReviewSetState {
  id: number;
  created_at: number;
}

export interface SampleSetSummary {
  id: number;
  run_id: number;
  name: string;
  method_json?: string;
  method?: Record<string, unknown>;
  created_at: number;
  created_by: string;
}

export interface StatusSummary {
  engagement: Engagement | null;
  population_acknowledged: boolean;
  imports: ImportRow[];
  entries: number;
  rejected_rows: number;
  latest_run: Partial<ModelRun>;
  exceptions: Record<string, number>;
  review_status: Record<string, number>;
  sample_sets: SampleSetSummary[];
  review_set: ReviewSetState;
  review_set_history: ReviewSetEvent[];
  settings: {
    analysis_policy?: {
      round_amount_threshold?: number;
      period_end_days?: number;
      outlier_robust_z?: number;
    };
    materiality?: {
      overall?: number;
      performance?: number;
    };
    [key: string]: unknown;
  };
}

export interface PreviewResult {
  file: string;
  headers: string[];
  mapping: Record<string, string | null>;
  missing_required: string[];
  sample_rows: Record<string, string>[];
  row_count?: number;
  ambiguous_date_rows?: number;
  date_format_assumed?: string | null;
}

export interface RejectedRow {
  source_row: number;
  reason: string;
  raw: Record<string, string>;
}

export interface RejectedRowsResult {
  import_id: number;
  total: number;
  rows: RejectedRow[];
}

export interface ImportResult {
  import_id: number;
  accepted: number;
  rejected: number;
  debits: number;
  credits: number;
  reconciliation?: Reconciliation;
}

export interface ExceptionRow {
  id: number;
  run_id: number;
  ledger_id: number;
  risk_score: number;
  severity: Severity;
  status: Disposition;
  materiality_band: string | null;
  assigned_to: string | null;
  due_date: string | null;
  reasons: string[];
  evidence: Record<string, unknown>;
  entry_id: string;
  posting_date: string;
  document_date?: string | null;
  account_code: string;
  account_name: string | null;
  debit: number;
  credit: number;
  signed_amount: number;
  description: string | null;
  preparer: string | null;
  reference: string | null;
  vendor?: string | null;
  entity: string | null;
  is_manual?: number | null;
  import_id: number;
  source_hash: string;
  source_row: number;
}

export interface ExceptionQueue {
  count: number;
  total: number;
  limit: number;
  offset: number;
  rows: ExceptionRow[];
}

export interface ReviewRecord {
  id: number;
  exception_id: number;
  reviewer: string;
  disposition: Disposition;
  note: string;
  created_at: number;
  second_reviewer: string | null;
  second_note: string | null;
}

export interface ExceptionDetail extends ExceptionRow {
  document_date: string | null;
  vendor: string | null;
  is_manual: number | null;
  import_id: number;
  source_record: Record<string, unknown>;
  reviews: ReviewRecord[];
}

export interface SemanticInvestigation {
  run_id: number;
  ledger_id: number;
  stale: boolean;
  entry: Record<string, unknown>;
  cluster_id: number | null;
  metrics: Record<string, number | null>;
  cues: string[];
  evidence: {
    normal_peers: EvidenceEntry[];
    alternative_matches: EvidenceEntry[];
    related_population: Record<string, { count: number; truncated: boolean; entries: EvidenceEntry[] }>;
    comparisons: Record<string, unknown>;
    suggested_evidence: string[];
    limitations: string[];
  };
  other_signals: Array<Record<string, unknown>>;
  provenance: Record<string, unknown>;
}

export interface EvidenceEntry {
  ledger_id: number;
  similarity: number;
  entry: Record<string, unknown>;
}

export interface SimilarResult {
  ledger_id: number;
  entry_id: string;
  posting_date: string;
  account_code: string;
  account_name: string | null;
  signed_amount: number;
  description: string | null;
  token_score: number;
  semantic_score: number | null;
  score: number;
  shared_tokens: string[];
  token_classes: string[];
}

export interface SampleItem {
  ledger_id: number;
  rationale: string;
  entry_id: string;
  posting_date: string;
  account_code: string;
  account_name: string | null;
  signed_amount: number;
  description: string | null;
  preparer: string | null;
  reference: string | null;
  entity: string | null;
  vendor: string | null;
  is_manual: number | null;
  import_id: number;
  source_row: number;
  source_hash: string;
  exception: {
    id: number;
    run_id: number;
    risk_score: number;
    severity: Severity;
    status: Disposition;
    materiality_band: string | null;
    assigned_to: string | null;
    due_date: string | null;
    reasons: string[];
    evidence: Record<string, unknown>;
  } | null;
}

export interface SampleSetDetail {
  id: number;
  run_id: number;
  name: string;
  method: Record<string, unknown>;
  created_at: number;
  created_by: string;
  item_count: number;
  selected_count: number;
  items: SampleItem[];
  items_truncated: boolean;
}

export interface AuditLogEntry {
  id: number;
  created_at: number;
  actor: string;
  action: string;
  target_type: string;
  target_id: string;
  detail: Record<string, unknown>;
}

export interface AuditLogPage {
  rows: AuditLogEntry[];
  limit: number;
  offset: number;
}

export interface InvestigatorCue {
  cue_id: string;
  label: string;
  source: "analytical_rule" | "calculated_statistic" | "semantic_model" | "experimental_ranker";
  status: "available" | "not_applicable" | "unavailable";
  value: unknown | null;
  supporting_evidence: Array<{ field: string; value: unknown | null }>;
  procedure: {
    description: string;
    why: string;
    inspect_evidence: string[];
    suggested_next_step: string;
    audit_objective: string;
    non_conclusive: boolean;
    experimental?: boolean;
    unrecognized?: boolean;
  };
  limitation: string | null;
}

export interface BankEvidence {
  available: boolean;
  status: "available" | "not_applicable" | "not_flagged";
  match_type?: string | null;
  amount_diff?: number | null;
  bank_entry?: {
    bank_row: number;
    bank_date: string | null;
    bank_narration: string;
    bank_debit?: number | null;
    bank_credit?: number | null;
    bank_balance?: number | null;
    bank_source_hash: string;
  };
  note?: string;
}

export interface ReviewHistoryContext {
  available: boolean;
  review_count: number;
  latest_disposition: Disposition | null;
  history: Array<{
    review_id: number;
    reviewer: string;
    disposition: Disposition;
    note: string;
    created_at: number;
    second_reviewer: string | null;
    second_note: string | null;
  }>;
  governance: {
    locked: boolean;
    event: string | null;
    actor: string | null;
    reason: string | null;
    changed_at: number | null;
  };
  note: string;
}

export interface SemanticEvidenceContext {
  available: boolean;
  status: "complete" | "unavailable" | "failed" | "not_started";
  run_id?: number | null;
  model?: string | null;
  model_digest?: string | null;
  dimensions?: number | null;
  template_version?: string | null;
  approximate_retrieval_disclosed?: boolean;
  approximate_retrieval_note?: string;
  population_hash?: string | null;
  engagement_hash_matches?: boolean;
  limitation?: string;
  note?: string;
}

export interface PeerStatistics {
  available: boolean;
  status: string;
  population_count: number;
  sample_count?: number;
  sample_of_population?: boolean;
  median: number | null;
  median_available: boolean;
  mad: number | null;
  mad_positive: boolean;
  calculation: string;
}

export interface DuplicateGroup {
  available: boolean;
  count: number;
  members: Array<{
    ledger_id: number;
    entry_id: string;
    posting_date: string;
    signed_amount: number;
    description: string;
    preparer: string;
    source_row: number;
    source_hash: string;
  }>;
  matching_rationale: string;
}

export interface ReversalResult {
  available: boolean;
  status: "flagged" | "not_flagged" | "not_applicable";
  counterpart?: {
    ledger_id: number;
    entry_id: string;
    posting_date: string;
    signed_amount: number;
    narration: string;
    preparer: string;
    source_row: number;
    source_hash: string;
  } | null;
  basis?: string;
  days_difference?: number;
}

export interface MaterialityContext {
  configured: boolean;
  status: string;
  overall?: number | null;
  performance?: number | null;
  amount: number;
  band: string;
  note?: string;
}

export interface DataQuality {
  missing_narration: boolean;
  missing_preparer: boolean;
  missing_reference: boolean;
  missing_entity: boolean;
  missing_vendor: boolean;
  missing_document_date: boolean;
}

export interface TransactionLine {
  available: boolean;
  ledger_identity: number;
  entry_id: string;
  posting_date: string;
  document_date: string | null;
  account_code: string;
  account_name: string;
  signed_amount: number;
  debit: number;
  credit: number;
  narration: string;
  preparer: string;
  reference: string;
  entity: string;
  vendor: string;
  manual_or_system: string;
  import_id: number;
  source_file_display: string;
  source_row: number;
  source_hash: string;
  raw_json_available: boolean;
}

export interface Lineage {
  analysis_run_id: number;
  run_status: string;
  started_at: number;
  completed_at: number | null;
  model_name: string;
  validation_status: string;
  limitation_note: string;
  population_count: number;
  source_import_id: number;
  source_display_name: string;
  source_sha256: string;
  accepted_rows: number;
  rejected_rows: number;
  lineage_available: boolean;
  semantic_profile_run_id: number | null;
  semantic_model?: string | null;
  semantic_model_digest?: string | null;
  semantic_template_version?: string | null;
  semantic_approximate_retrieval?: boolean;
  semantic_approximate_retrieval_note?: string;
  semantic_population_hash?: string | null;
}

export interface FlaggedReason {
  deterministic_reasons: string[];
  experimental_reasons: string[];
  deterministic_evidence_available: boolean;
  experimental_evidence_available: boolean;
  signal_components_source: string;
  explanation: string;
}

export interface PopulationAndPeers {
  account: string;
  available: boolean;
  status: string | null;
  population_count: number;
  peer_statistics: PeerStatistics | null;
  duplicate_entries: DuplicateGroup;
  possible_reversal: ReversalResult;
  materiality: MaterialityContext;
  population_indicators: { benford: unknown | null };
  data_quality: DataQuality;
}

export interface SuggestedProcedure {
  cue_id: string;
  description: string | null;
  why: string | null;
  inspect_evidence: string[];
  suggested_next_step: string | null;
  audit_objective: string | null;
  non_conclusive: boolean;
  experimental: boolean;
  unrecognized: boolean;
}

export interface InvestigationContext {
  investigation_context_version: string;
  read_only: boolean;
  contract: {
    run_id: number;
    ledger_id: number;
    semantic_run_id: number | null;
    max_related: number;
  };
  transaction_line: TransactionLine;
  lineage: Lineage;
  why_flagged: FlaggedReason;
  cues: InvestigatorCue[];
  population_and_peers: PopulationAndPeers;
  supporting_evidence: {
    bank: BankEvidence;
    review_history: ReviewHistoryContext;
    semantic: SemanticEvidenceContext;
  };
  suggested_procedures: SuggestedProcedure[];
  limitations: string[];
  provenance_note: string;
}

/** One posted ledger entry from GET /api/ledger-entries. */
export interface LedgerEntry {
  id: number;
  import_id: number;
  entry_id: string;
  posting_date: string;
  document_date: string | null;
  account_code: string;
  account_name: string | null;
  debit: number;
  credit: number;
  signed_amount: number;
  description: string | null;
  preparer: string | null;
  reference: string | null;
  entity: string | null;
  vendor: string | null;
  is_manual: number | null;
  source_row: number;
  source_hash: string;
}

export interface LedgerEntryPage {
  rows: LedgerEntry[];
  total: number;
  limit: number;
  offset: number;
}

/** One account observed in the posted population, from GET /api/coa. */
export interface CoaRow {
  account_code: string;
  account_name: string | null;
  account_type: string | null;
  taxonomy_label: string | null;
  risk_weight: number | null;
  entry_count: number;
  debit_total: number;
  credit_total: number;
  net_amount: number;
  first_posting: string | null;
  last_posting: string | null;
}

/** One cue definition from GET /api/cues. */
export interface CueCatalogEntry {
  name: string;
  label: string;
  category: "deterministic" | "semantic";
  validation: string;
  setting?: string | null;
  thresholds?: string[];
  question: string;
  occurrences: number;
}

export interface CueCatalog {
  vocabulary: string;
  policy: Record<string, unknown>;
  latest_analysis_run: { id: number; completed_at: number | null } | null;
  latest_semantic_run: { id: number; completed_at: number | null } | null;
  cues: CueCatalogEntry[];
}

/** One in-memory background job from GET /api/jobs (import or analysis run). */
export interface JobRecord {
  job_id: string;
  kind: "import" | "analysis";
  status: "queued" | "running" | "complete" | "failed";
  created_at: number;
  accepted_rows?: number;
  rejected_rows?: number;
  total_rows?: number;
  import_id?: number;
  run_id?: number | null;
  error?: string;
}
