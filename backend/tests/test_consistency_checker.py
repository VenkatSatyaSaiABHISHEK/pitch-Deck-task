from app.schemas.analysis import (
    ClaimType,
    FundingRequirement,
    PitchDeckExtractionPayload,
    RevenueMetric,
    UserMetric,
)
from app.services.consistency_checker import ConsistencyChecker


def test_detects_conflicting_annual_revenue_same_period():
    payload = PitchDeckExtractionPayload(
        revenue=[
            RevenueMetric(
                metric="Annual revenue",
                value=500000,
                currency="USD",
                period="2025",
                claim_type=ClaimType.ACTUAL,
                page=4,
                evidence="2025 annual revenue reached $500,000.",
            ),
            RevenueMetric(
                metric="ARR",
                value=300000,
                currency="USD",
                period="2025",
                claim_type=ClaimType.ACTUAL,
                page=9,
                evidence="Current 2025 annual recurring revenue is $300,000.",
            ),
        ]
    )
    checker = ConsistencyChecker()
    # Annual revenue vs ARR have distinct canonical keys unless both are annual_revenue/arr;
    # let's also test identical metric name "Annual revenue"
    payload.revenue[1].metric = "Annual revenue"
    findings = checker.check(payload)
    assert len(findings) == 1
    assert findings[0].first_page == 4
    assert findings[0].second_page == 9
    assert findings[0].severity.value == "high"


def test_does_not_flag_monthly_vs_annual_revenue():
    payload = PitchDeckExtractionPayload(
        revenue=[
            RevenueMetric(
                metric="Annual revenue",
                value=600000,
                currency="USD",
                period="2025",
                claim_type=ClaimType.ACTUAL,
                page=4,
                evidence="Annual revenue is $600,000.",
            ),
            RevenueMetric(
                metric="Monthly revenue",
                value=50000,
                currency="USD",
                period="2025",
                claim_type=ClaimType.ACTUAL,
                page=6,
                evidence="Monthly revenue is $50,000.",
            ),
        ]
    )
    findings = ConsistencyChecker().check(payload)
    assert findings == []


def test_does_not_flag_actual_vs_projection():
    payload = PitchDeckExtractionPayload(
        revenue=[
            RevenueMetric(
                metric="ARR",
                value=500000,
                currency="USD",
                period="2025",
                claim_type=ClaimType.ACTUAL,
                page=4,
                evidence="2025 actual ARR: $500,000.",
            ),
            RevenueMetric(
                metric="ARR",
                value=1500000,
                currency="USD",
                period="2025",
                claim_type=ClaimType.PROJECTION,
                page=10,
                evidence="2025 projected ARR target: $1,500,000.",
            ),
        ]
    )
    findings = ConsistencyChecker().check(payload)
    assert findings == []


def test_detects_user_and_funding_conflicts():
    payload = PitchDeckExtractionPayload(
        users=[
            UserMetric(
                metric="MAU",
                value=25000,
                period="Q4 2025",
                claim_type=ClaimType.ACTUAL,
                page=5,
                evidence="25,000 MAU in Q4 2025.",
            ),
            UserMetric(
                metric="Monthly Active Users",
                value=18000,
                period="Q4 2025",
                claim_type=ClaimType.ACTUAL,
                page=8,
                evidence="18,000 monthly active users in Q4 2025.",
            ),
        ],
        funding=[
            FundingRequirement(
                amount=2000000,
                currency="USD",
                funding_type="Seed Round Ask",
                page=2,
                evidence="Raising $2M Seed Round.",
            ),
            FundingRequirement(
                amount=2500000,
                currency="USD",
                funding_type="Funding Ask",
                page=11,
                evidence="Seeking $2.5M investment.",
            ),
        ],
    )
    findings = ConsistencyChecker().check(payload)
    assert len(findings) == 2
    categories = {f.category for f in findings}
    assert categories == {"users", "funding"}
