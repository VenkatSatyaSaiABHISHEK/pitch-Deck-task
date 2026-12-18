import re
from typing import Dict, List, Optional, Tuple

from app.schemas.analysis import (
    ClaimType,
    FinancialMetric,
    FundingRequirement,
    InconsistencyClassification,
    InconsistencyFinding,
    PitchDeckExtractionPayload,
    RevenueMetric,
    SeverityLevel,
    UserMetric,
)


REVENUE_CANONICAL_MAP: Dict[str, str] = {
    "arr": "arr",
    "annual recurring revenue": "arr",
    "annual recurring run-rate": "arr",
    "annual revenue": "net_revenue",
    "net revenue": "net_revenue",
    "total net revenue": "net_revenue",
    "total recognized revenue": "net_revenue",
    "recognized revenue": "net_revenue",
    "revenue from operations": "net_revenue",
    "q4 fy2026 net revenue": "net_revenue",
    "q4 fy2026 revenue": "net_revenue",
    "q4 revenue": "net_revenue",
    "revenue": "net_revenue",
    "subscription revenue": "subscription_revenue",
    "managed services revenue": "managed_services_revenue",
    "mrr": "mrr",
    "monthly recurring revenue": "mrr",
    "monthly revenue": "mrr",
    "gmv": "gmv",
    "gross merchandise value": "gmv",
    "gross merchandise / energy value": "gmv",
    "gross customer energy spend": "gmv",
}

USER_CANONICAL_MAP: Dict[str, str] = {
    "mau": "monthly_active_users",
    "monthly active users": "monthly_active_users",
    "dau": "daily_active_users",
    "daily active users": "daily_active_users",
    "registered users": "registered_users",
    "active users": "active_users",
    "total users": "total_users",
    "users": "users",
    "paying customers": "customers",
    "enterprise customers": "customers",
    "customers": "customers",
    "live sites": "live_sites",
    "active sites": "live_sites",
}

FINANCIAL_CANONICAL_MAP: Dict[str, str] = {
    "burn rate": "burn_rate",
    "monthly burn": "burn_rate",
    "monthly burn rate": "burn_rate",
    "runway": "runway",
    "ebitda": "ebitda",
    "gross margin": "gross_margin",
    "cash balance": "cash_balance",
    "closing cash": "cash_balance",
    "cash and cash equivalents": "cash_balance",
    "ending cash": "cash_balance",
    "fy2026 ending cash": "cash_balance",
    "net profit": "net_profit",
    "cac": "cac",
    "ltv": "ltv",
    "ndr": "ndr",
}

UNIT_MULTIPLIERS: Dict[str, float] = {
    "cr": 1e7,
    "crore": 1e7,
    "crores": 1e7,
    "l": 1e5,
    "lakh": 1e5,
    "lakhs": 1e5,
    "m": 1e6,
    "million": 1e6,
    "k": 1e3,
    "thousand": 1e3,
    "b": 1e9,
    "billion": 1e9,
}


APPENDIX_ROW_METRICS = {
    "monthly_energy",
    "monthly_fee",
    "customer_acv",
    "acv",
    "site_energy",
    "site_fee",
}


def _normalize_label(raw: str, mapping: Dict[str, str]) -> str:
    cleaned = re.sub(r"\s+", " ", raw.strip().lower())
    # Strip trailing parenthetical qualifiers like "(preliminary)"
    cleaned = re.sub(r"\s*\([^)]*\)\s*$", "", cleaned).strip()
    if cleaned in mapping:
        return mapping[cleaned]
    for key, canon in mapping.items():
        if key in cleaned and key not in ("revenue", "users", "customers"):
            return canon
    return cleaned.replace(" ", "_")


def _normalize_period(period: Optional[str]) -> Optional[str]:
    if not period:
        return None
    cleaned = re.sub(r"\s+", " ", period.strip().lower())
    cleaned = cleaned.replace("fy ", "fy")
    # Normalize "30 september 2026" / "sep 2026" -> "sep 2026"
    cleaned = re.sub(r"^\d{1,2}\s+", "", cleaned)
    cleaned = cleaned.replace("september", "sep").replace("march", "mar")
    cleaned = cleaned.replace("december", "dec").replace("november", "nov")
    cleaned = cleaned.replace("august", "aug").replace("october", "oct")
    # Strip trailing 'e' on projected years e.g. fy2027e -> fy2027
    cleaned = re.sub(r"\b(fy)?(\d{4})e\b", r"\1\2", cleaned)
    return cleaned.strip()


def _normalize_unit_value(value: Optional[float], unit: Optional[str]) -> Optional[float]:
    if value is None:
        return None
    if not unit:
        return value
    u = unit.strip().lower()
    mult = UNIT_MULTIPLIERS.get(u)
    if mult:
        return value * mult
    return value


def _format_display_value(
    value: Optional[float],
    currency: Optional[str],
    unit: Optional[str],
    original_value: Optional[str] = None,
) -> str:
    if original_value:
        return original_value
    if value is None:
        return "N/A"
    cur = (currency or "").strip().upper()
    sym = "₹" if cur == "INR" else "$" if cur == "USD" else f"{cur} " if cur else ""
    if unit and unit.strip().lower() in ("%", "percent", "percentage"):
        return f"{value:g}%"
    formatted_num = f"{value:,.2f}".rstrip("0").rstrip(".") if abs(value) >= 100 else f"{value:,.2f}"
    parts = [f"{sym}{formatted_num}", unit or ""]
    return " ".join(p for p in parts if p).strip()


def _values_conflict(v1: Optional[float], v2: Optional[float], tolerance_ratio: float = 0.015) -> bool:
    if v1 is None or v2 is None:
        return False
    denom = max(abs(v1), abs(v2), 1e-9)
    return abs(v1 - v2) / denom > tolerance_ratio


def _classify_pair(
    a_type: ClaimType,
    b_type: ClaimType,
    a_period: Optional[str],
    b_period: Optional[str],
    a_scope: Optional[str],
    b_scope: Optional[str],
    a_cur: Optional[str],
    b_cur: Optional[str],
) -> Tuple[Optional[InconsistencyClassification], SeverityLevel, bool]:
    """
    Determine whether two differing claims represent:
    - None (non-conflict / different reporting period / forecast vs actual)
    - SUPERSEDED_VALUE
    - SCOPE_DIFFERENCE
    - POTENTIAL_CONFLICT
    - CONFIRMED_CONFLICT
    """
    # 1. Forecast / Projection vs Actual -> non-conflict
    forecast_types = {ClaimType.FORECAST, ClaimType.PROJECTION}
    if (a_type in forecast_types) != (b_type in forecast_types):
        return (None, SeverityLevel.LOW, False)

    # 2. Reporting period check
    np1 = _normalize_period(a_period)
    np2 = _normalize_period(b_period)
    if np1 and np2 and np1 != np2:
        return (None, SeverityLevel.LOW, False)

    # 3. Superseded or preliminary draft vs final/actual/target
    stale_types = {ClaimType.SUPERSEDED, ClaimType.PRELIMINARY}
    if (a_type in stale_types) != (b_type in stale_types) or (
        a_type in stale_types and b_type in stale_types
    ):
        return (InconsistencyClassification.SUPERSEDED_VALUE, SeverityLevel.LOW, False)

    # 4. Scope difference check
    s1 = (a_scope or "").strip().lower()
    s2 = (b_scope or "").strip().lower()
    if s1 and s2 and s1 != s2:
        return (InconsistencyClassification.SCOPE_DIFFERENCE, SeverityLevel.MEDIUM, True)

    # 5. Cross-currency without explicit FX rate -> potential conflict
    c1 = (a_cur or "").strip().upper()
    c2 = (b_cur or "").strip().upper()
    if c1 and c2 and c1 != c2:
        return (InconsistencyClassification.POTENTIAL_CONFLICT, SeverityLevel.MEDIUM, True)

    # 6. Missing period or unknown claim type -> potential conflict
    if not np1 or not np2 or ClaimType.UNKNOWN in (a_type, b_type):
        return (InconsistencyClassification.POTENTIAL_CONFLICT, SeverityLevel.MEDIUM, True)

    # 7. Same metric, same period, same currency, same scope, both active -> confirmed conflict
    return (InconsistencyClassification.CONFIRMED_CONFLICT, SeverityLevel.HIGH, False)


class ConsistencyChecker:
    """Deterministic Python validation engine for detecting pitch deck contradictions."""

    def check(self, payload: PitchDeckExtractionPayload) -> List[InconsistencyFinding]:
        findings: List[InconsistencyFinding] = []
        counter = 1

        findings.extend(self._check_revenue(payload.revenue, start_idx=counter))
        counter = len(findings) + 1

        findings.extend(self._check_users(payload.users, start_idx=counter))
        counter = len(findings) + 1

        findings.extend(self._check_funding(payload.funding, start_idx=counter))
        counter = len(findings) + 1

        findings.extend(self._check_financials(payload.financial_metrics, start_idx=counter))

        return findings

    def _check_revenue(self, items: List[RevenueMetric], start_idx: int) -> List[InconsistencyFinding]:
        findings: List[InconsistencyFinding] = []
        idx = start_idx

        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                a, b = items[i], items[j]
                norm_a = _normalize_label(a.metric, REVENUE_CANONICAL_MAP)
                norm_b = _normalize_label(b.metric, REVENUE_CANONICAL_MAP)
                if norm_a != norm_b or norm_a in APPENDIX_ROW_METRICS:
                    continue

                classification, severity, manual = _classify_pair(
                    a.claim_type, b.claim_type, a.period, b.period, a.scope, b.scope, a.currency, b.currency
                )
                if classification is None:
                    continue

                v1 = _normalize_unit_value(a.value, a.unit)
                v2 = _normalize_unit_value(b.value, b.unit)
                if classification != InconsistencyClassification.POTENTIAL_CONFLICT and not _values_conflict(v1, v2):
                    continue
                if classification == InconsistencyClassification.POTENTIAL_CONFLICT and not _values_conflict(v1, v2) and (a.currency == b.currency):
                    continue

                d1 = _format_display_value(a.value, a.currency, a.unit, a.original_value)
                d2 = _format_display_value(b.value, b.currency, b.unit, b.original_value)
                findings.append(
                    InconsistencyFinding(
                        id=f"INC-{idx:03d}",
                        metric=a.metric,
                        category="revenue",
                        classification=classification,
                        first_value=d1,
                        first_page=a.page,
                        first_period=a.period,
                        first_date=a.source_date,
                        first_scope=a.scope,
                        first_status=a.claim_type.value,
                        first_evidence=a.evidence,
                        second_value=d2,
                        second_page=b.page,
                        second_period=b.period,
                        second_date=b.source_date,
                        second_scope=b.scope,
                        second_status=b.claim_type.value,
                        second_evidence=b.evidence,
                        explanation=(
                            f"[{classification.value.replace('_', ' ').title()}] {a.metric}: "
                            f"Slide {a.page} states {d1} ({a.claim_type.value}, {a.period or 'unspecified'}) "
                            f"vs. Slide {b.page} stating {d2} ({b.claim_type.value}, {b.period or 'unspecified'})."
                        ),
                        severity=severity,
                        suggested_action=(
                            f"Verify {a.metric} between Slide {a.page} and Slide {b.page} against final audited accounts."
                        ),
                        needs_manual_review=manual,
                    )
                )
                idx += 1

        return findings

    def _check_users(self, items: List[UserMetric], start_idx: int) -> List[InconsistencyFinding]:
        findings: List[InconsistencyFinding] = []
        idx = start_idx

        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                a, b = items[i], items[j]
                if _normalize_label(a.metric, USER_CANONICAL_MAP) != _normalize_label(
                    b.metric, USER_CANONICAL_MAP
                ):
                    continue

                classification, severity, manual = _classify_pair(
                    a.claim_type, b.claim_type, a.period, b.period, a.scope, b.scope, None, None
                )
                if classification is None:
                    continue

                v1 = _normalize_unit_value(a.value, a.unit)
                v2 = _normalize_unit_value(b.value, b.unit)
                if not _values_conflict(v1, v2):
                    continue

                d1 = _format_display_value(a.value, None, a.unit, a.original_value)
                d2 = _format_display_value(b.value, None, b.unit, b.original_value)
                findings.append(
                    InconsistencyFinding(
                        id=f"INC-{idx:03d}",
                        metric=a.metric,
                        category="users",
                        classification=classification,
                        first_value=d1,
                        first_page=a.page,
                        first_period=a.period,
                        first_date=a.source_date,
                        first_scope=a.scope,
                        first_status=a.claim_type.value,
                        first_evidence=a.evidence,
                        second_value=d2,
                        second_page=b.page,
                        second_period=b.period,
                        second_date=b.source_date,
                        second_scope=b.scope,
                        second_status=b.claim_type.value,
                        second_evidence=b.evidence,
                        explanation=(
                            f"[{classification.value.replace('_', ' ').title()}] {a.metric}: "
                            f"Slide {a.page} reports {d1} ({a.period or 'unspecified'}) "
                            f"vs. Slide {b.page} reporting {d2} ({b.period or 'unspecified'})."
                        ),
                        severity=severity,
                        suggested_action=(
                            f"Confirm definition and measurement scope for {a.metric} on Slides {a.page} and {b.page}."
                        ),
                        needs_manual_review=manual,
                    )
                )
                idx += 1

        return findings

    def _check_funding(self, items: List[FundingRequirement], start_idx: int) -> List[InconsistencyFinding]:
        findings: List[InconsistencyFinding] = []
        idx = start_idx

        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                a, b = items[i], items[j]
                if a.amount is None or b.amount is None:
                    continue
                ft_a = a.funding_type.strip().lower()
                ft_b = b.funding_type.strip().lower()
                if any(k in ft_a for k in ("allocation", "use_of_funds", "use of funds", "workstream")) or any(
                    k in ft_b for k in ("allocation", "use_of_funds", "use of funds", "workstream")
                ):
                    continue

                classification, severity, manual = _classify_pair(
                    a.claim_type, b.claim_type, a.period, b.period, a.scope, b.scope, a.currency, b.currency
                )
                # For funding asks, even if period is omitted on one slide, compare them!
                if classification is None:
                    continue

                v1 = _normalize_unit_value(a.amount, a.unit)
                v2 = _normalize_unit_value(b.amount, b.unit)
                c1 = (a.currency or "USD").upper()
                c2 = (b.currency or "USD").upper()

                if c1 == c2 and not _values_conflict(v1, v2):
                    continue

                # If both are TARGET / ACTUAL with same currency and no superseded marker, it's a confirmed conflict
                if c1 == c2 and a.claim_type not in (ClaimType.SUPERSEDED, ClaimType.PRELIMINARY) and b.claim_type not in (ClaimType.SUPERSEDED, ClaimType.PRELIMINARY):
                    classification = InconsistencyClassification.CONFIRMED_CONFLICT
                    severity = SeverityLevel.HIGH
                    manual = False

                d1 = _format_display_value(a.amount, a.currency, a.unit, a.original_value)
                d2 = _format_display_value(b.amount, b.currency, b.unit, b.original_value)
                findings.append(
                    InconsistencyFinding(
                        id=f"INC-{idx:03d}",
                        metric="Funding ask",
                        category="funding",
                        classification=classification,
                        first_value=d1,
                        first_page=a.page,
                        first_period=a.period,
                        first_date=a.source_date,
                        first_scope=a.scope,
                        first_status=a.claim_type.value,
                        first_evidence=a.evidence,
                        second_value=d2,
                        second_page=b.page,
                        second_period=b.period,
                        second_date=b.source_date,
                        second_scope=b.scope,
                        second_status=b.claim_type.value,
                        second_evidence=b.evidence,
                        explanation=(
                            f"[{classification.value.replace('_', ' ').title()}] Funding ask: "
                            f"Slide {a.page} ({a.funding_type}) states {d1} "
                            f"vs. Slide {b.page} ({b.funding_type}) stating {d2}."
                        ),
                        severity=severity,
                        suggested_action=(
                            f"Reconcile target raise amount between Slides {a.page} and {b.page} against the board mandate."
                        ),
                        needs_manual_review=manual,
                    )
                )
                idx += 1

        return findings

    def _check_financials(self, items: List[FinancialMetric], start_idx: int) -> List[InconsistencyFinding]:
        findings: List[InconsistencyFinding] = []
        idx = start_idx

        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                a, b = items[i], items[j]
                norm_a = _normalize_label(a.metric, FINANCIAL_CANONICAL_MAP)
                norm_b = _normalize_label(b.metric, FINANCIAL_CANONICAL_MAP)
                if norm_a != norm_b or norm_a in APPENDIX_ROW_METRICS:
                    continue

                classification, severity, manual = _classify_pair(
                    a.claim_type, b.claim_type, a.period, b.period, a.scope, b.scope, a.currency, b.currency
                )
                if classification is None:
                    continue

                v1 = _normalize_unit_value(a.value, a.unit)
                v2 = _normalize_unit_value(b.value, b.unit)
                if not _values_conflict(v1, v2):
                    continue

                d1 = _format_display_value(a.value, a.currency, a.unit, a.original_value)
                d2 = _format_display_value(b.value, b.currency, b.unit, b.original_value)
                findings.append(
                    InconsistencyFinding(
                        id=f"INC-{idx:03d}",
                        metric=a.metric,
                        category="financial",
                        classification=classification,
                        first_value=d1,
                        first_page=a.page,
                        first_period=a.period,
                        first_date=a.source_date,
                        first_scope=a.scope,
                        first_status=a.claim_type.value,
                        first_evidence=a.evidence,
                        second_value=d2,
                        second_page=b.page,
                        second_period=b.period,
                        second_date=b.source_date,
                        second_scope=b.scope,
                        second_status=b.claim_type.value,
                        second_evidence=b.evidence,
                        explanation=(
                            f"[{classification.value.replace('_', ' ').title()}] {a.metric}: "
                            f"Slide {a.page} reports {d1} ({a.period or 'unspecified'}) "
                            f"vs. Slide {b.page} reporting {d2} ({b.period or 'unspecified'})."
                        ),
                        severity=severity,
                        suggested_action=(
                            f"Reconcile {a.metric} across Slides {a.page} and {b.page}."
                        ),
                        needs_manual_review=manual,
                    )
                )
                idx += 1

        return findings
