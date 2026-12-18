export type ClaimType =
  | "actual"
  | "forecast"
  | "projection"
  | "target"
  | "preliminary"
  | "superseded"
  | "unknown";
export type ConfidenceLevel = "high" | "medium" | "low" | "unverified";
export type SeverityLevel = "high" | "medium" | "low";
export type InconsistencyClassification =
  | "confirmed_conflict"
  | "potential_conflict"
  | "superseded_value"
  | "scope_difference"
  | "different_reporting_period"
  | "non_conflict";
export type DocumentStatus = "uploaded" | "processing" | "analyzed" | "failed";

export interface CompanyInfo {
  name: string | null;
  description: string | null;
  industry: string | null;
  stage: string | null;
  founded_year: number | null;
  headquarters: string | null;
  website: string | null;
}

export interface RevenueMetric {
  metric: string;
  original_label?: string | null;
  original_value?: string | null;
  value: number | null;
  currency: string | null;
  unit: string | null;
  period: string | null;
  scope?: string | null;
  source_date?: string | null;
  claim_type: ClaimType;
  page: number;
  evidence: string;
  confidence: ConfidenceLevel;
}

export interface UserMetric {
  metric: string;
  original_label?: string | null;
  original_value?: string | null;
  value: number | null;
  unit: string | null;
  period: string | null;
  scope?: string | null;
  source_date?: string | null;
  claim_type: ClaimType;
  page: number;
  evidence: string;
  confidence: ConfidenceLevel;
}

export interface FundingRequirement {
  amount: number | null;
  original_value?: string | null;
  currency: string | null;
  unit?: string | null;
  funding_type: string;
  valuation: number | null;
  use_of_funds: string | null;
  period: string | null;
  scope?: string | null;
  source_date?: string | null;
  claim_type?: ClaimType;
  page: number;
  evidence: string;
  confidence: ConfidenceLevel;
}

export interface GrowthClaim {
  metric: string;
  value: number | null;
  unit: string | null;
  period: string | null;
  claim_type: ClaimType;
  page: number;
  evidence: string;
  confidence: ConfidenceLevel;
}

export interface FinancialMetric {
  metric: string;
  value: number | null;
  currency: string | null;
  unit: string | null;
  period: string | null;
  claim_type: ClaimType;
  page: number;
  evidence: string;
  confidence: ConfidenceLevel;
}

export interface InconsistencyFinding {
  id: string;
  metric: string;
  category: string;
  classification?: InconsistencyClassification;
  first_value: string;
  first_page: number;
  first_period: string | null;
  first_date?: string | null;
  first_scope?: string | null;
  first_status?: string | null;
  first_evidence: string;
  second_value: string;
  second_page: number;
  second_period: string | null;
  second_date?: string | null;
  second_scope?: string | null;
  second_status?: string | null;
  second_evidence: string;
  explanation: string;
  severity: SeverityLevel;
  suggested_action: string;
  needs_manual_review: boolean;
}

export interface MissingInfoItem {
  field: string;
  category: string;
  importance: SeverityLevel;
  reason: string;
}

export interface PitchDeckAnalysis {
  document_id: string;
  filename: string;
  analyzed_at: string;
  total_pages: number;
  total_chunks: number;
  company: CompanyInfo;
  revenue: RevenueMetric[];
  users: UserMetric[];
  funding: FundingRequirement[];
  growth_claims: GrowthClaim[];
  financial_metrics: FinancialMetric[];
  inconsistencies: InconsistencyFinding[];
  missing_information: MissingInfoItem[];
}

export interface DocumentMetadata {
  document_id: string;
  filename: string;
  file_size_bytes: number;
  page_count: number;
  chunk_count: number;
  status: DocumentStatus;
  upload_timestamp: string;
  analyzed_timestamp: string | null;
  error_message: string | null;
  company_name: string | null;
  revenue_count: number;
  user_metric_count: number;
  funding_count: number;
  inconsistency_count: number;
  progress_message?: string | null;
  progress_percent?: number;
}

export interface DocumentDetailResponse {
  metadata: DocumentMetadata;
  analysis: PitchDeckAnalysis | null;
}

export interface SourceReference {
  page_number: number;
  chunk_id: string;
  score: number;
  excerpt: string;
}

export interface ChatResponse {
  document_id: string;
  question: string;
  answer: string;
  sources: SourceReference[];
  grounded: boolean;
}

export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  groq_configured: boolean;
  groq_model: string;
  embedding_model: string;
}
