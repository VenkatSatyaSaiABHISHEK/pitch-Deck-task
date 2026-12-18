from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class ClaimType(str, Enum):
    ACTUAL = "actual"
    FORECAST = "forecast"
    PROJECTION = "projection"
    TARGET = "target"
    PRELIMINARY = "preliminary"
    SUPERSEDED = "superseded"
    UNKNOWN = "unknown"


class ConfidenceLevel(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    UNVERIFIED = "unverified"


class SeverityLevel(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class InconsistencyClassification(str, Enum):
    CONFIRMED_CONFLICT = "confirmed_conflict"
    POTENTIAL_CONFLICT = "potential_conflict"
    SUPERSEDED_VALUE = "superseded_value"
    SCOPE_DIFFERENCE = "scope_difference"
    DIFFERENT_REPORTING_PERIOD = "different_reporting_period"
    NON_CONFLICT = "non_conflict"


class CompanyInfo(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    industry: Optional[str] = None
    stage: Optional[str] = None
    founded_year: Optional[int] = None
    headquarters: Optional[str] = None
    website: Optional[str] = None


class RevenueMetric(BaseModel):
    metric: str = Field(..., description="Canonical metric name e.g. Net revenue, Subscription revenue, Managed services revenue, GMV, ARR")
    original_label: Optional[str] = None
    original_value: Optional[str] = None
    value: Optional[float] = Field(None, description="Numeric value; never fabricated as 0 if missing")
    currency: Optional[str] = Field(None, description="ISO currency code e.g. INR, USD, EUR")
    unit: Optional[str] = Field(None, description="Unit e.g. Cr, lakh, M, K")
    period: Optional[str] = Field(None, description="Reporting period e.g. FY2026, Q4 FY2026, Sep 2026")
    scope: Optional[str] = None
    source_date: Optional[str] = None
    claim_type: ClaimType = Field(default=ClaimType.UNKNOWN)
    page: int = Field(..., ge=1)
    evidence: str = Field(..., description="Original supporting text from the slide")
    confidence: ConfidenceLevel = Field(default=ConfidenceLevel.MEDIUM)


class UserMetric(BaseModel):
    metric: str = Field(..., description="Metric name e.g. Registered users, Monthly active users, Customers, Live sites")
    original_label: Optional[str] = None
    original_value: Optional[str] = None
    value: Optional[float] = Field(None, description="Numeric value; never fabricated as 0 if missing")
    unit: Optional[str] = Field(default="users")
    period: Optional[str] = Field(None, description="Relevant time period if available")
    scope: Optional[str] = None
    source_date: Optional[str] = None
    claim_type: ClaimType = Field(default=ClaimType.UNKNOWN)
    page: int = Field(..., ge=1)
    evidence: str = Field(..., description="Original supporting text from the slide")
    confidence: ConfidenceLevel = Field(default=ConfidenceLevel.MEDIUM)


class FundingRequirement(BaseModel):
    amount: Optional[float] = Field(None, description="Requested or approved funding amount")
    original_value: Optional[str] = None
    currency: Optional[str] = Field(default="USD")
    unit: Optional[str] = None
    funding_type: str = Field(..., description="e.g. Funding ask, Board mandate, Seed Round, Series A")
    valuation: Optional[float] = Field(None, description="Pre-money or post-money valuation if stated")
    use_of_funds: Optional[str] = None
    period: Optional[str] = None
    scope: Optional[str] = None
    source_date: Optional[str] = None
    claim_type: ClaimType = Field(default=ClaimType.TARGET)
    page: int = Field(..., ge=1)
    evidence: str = Field(..., description="Original supporting text")
    confidence: ConfidenceLevel = Field(default=ConfidenceLevel.MEDIUM)


class GrowthClaim(BaseModel):
    metric: str = Field(..., description="e.g. YoY Revenue Growth, MoM User Growth")
    original_value: Optional[str] = None
    value: Optional[float] = None
    unit: Optional[str] = Field(default="%")
    period: Optional[str] = None
    scope: Optional[str] = None
    source_date: Optional[str] = None
    claim_type: ClaimType = Field(default=ClaimType.UNKNOWN)
    page: int = Field(..., ge=1)
    evidence: str
    confidence: ConfidenceLevel = Field(default=ConfidenceLevel.MEDIUM)


class FinancialMetric(BaseModel):
    metric: str = Field(..., description="e.g. EBITDA, Cash balance, Gross margin, Burn Rate, Runway")
    original_label: Optional[str] = None
    original_value: Optional[str] = None
    value: Optional[float] = None
    currency: Optional[str] = None
    unit: Optional[str] = None
    period: Optional[str] = None
    scope: Optional[str] = None
    source_date: Optional[str] = None
    claim_type: ClaimType = Field(default=ClaimType.UNKNOWN)
    page: int = Field(..., ge=1)
    evidence: str
    confidence: ConfidenceLevel = Field(default=ConfidenceLevel.MEDIUM)


class InconsistencyFinding(BaseModel):
    id: str
    metric: str
    category: str = Field(..., description="revenue, users, funding, financial, or period")
    classification: InconsistencyClassification = Field(
        default=InconsistencyClassification.CONFIRMED_CONFLICT
    )
    first_value: str
    first_page: int = Field(..., ge=1)
    first_period: Optional[str] = None
    first_date: Optional[str] = None
    first_scope: Optional[str] = None
    first_status: Optional[str] = None
    first_evidence: str
    second_value: str
    second_page: int = Field(..., ge=1)
    second_period: Optional[str] = None
    second_date: Optional[str] = None
    second_scope: Optional[str] = None
    second_status: Optional[str] = None
    second_evidence: str
    explanation: str
    severity: SeverityLevel
    suggested_action: str
    needs_manual_review: bool = False


class MissingInfoItem(BaseModel):
    field: str
    category: str
    importance: SeverityLevel = SeverityLevel.MEDIUM
    reason: str


class PitchDeckExtractionPayload(BaseModel):
    """Structured schema expected from LLM extraction before deterministic consistency checks."""

    company: CompanyInfo = Field(default_factory=CompanyInfo)
    revenue: List[RevenueMetric] = Field(default_factory=list)
    users: List[UserMetric] = Field(default_factory=list)
    funding: List[FundingRequirement] = Field(default_factory=list)
    growth_claims: List[GrowthClaim] = Field(default_factory=list)
    financial_metrics: List[FinancialMetric] = Field(default_factory=list)
    missing_information: List[MissingInfoItem] = Field(default_factory=list)


class PitchDeckAnalysis(PitchDeckExtractionPayload):
    """Complete verified analysis result including deterministic inconsistency checks."""

    document_id: str
    filename: str
    analyzed_at: str
    total_pages: int
    total_chunks: int
    inconsistencies: List[InconsistencyFinding] = Field(default_factory=list)
