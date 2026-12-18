import csv
import io
from typing import Tuple

from app.schemas.analysis import PitchDeckAnalysis


class ReportService:
    """Generates downloadable JSON and CSV analysis reports."""

    def export_json(self, analysis: PitchDeckAnalysis) -> Tuple[str, str]:
        filename = f"{analysis.document_id}_report.json"
        return analysis.model_dump_json(indent=2), filename

    def export_csv(self, analysis: PitchDeckAnalysis) -> Tuple[str, str]:
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(
            [
                "Category",
                "Metric",
                "Value",
                "Currency/Unit",
                "Period",
                "Claim Type",
                "Page",
                "Confidence",
                "Evidence / Details",
            ]
        )

        for r in analysis.revenue:
            writer.writerow(
                [
                    "Revenue",
                    r.metric,
                    r.value if r.value is not None else "",
                    r.currency or r.unit or "",
                    r.period or "",
                    r.claim_type.value,
                    r.page,
                    r.confidence.value,
                    r.evidence,
                ]
            )

        for u in analysis.users:
            writer.writerow(
                [
                    "Users",
                    u.metric,
                    u.value if u.value is not None else "",
                    u.unit or "",
                    u.period or "",
                    u.claim_type.value,
                    u.page,
                    u.confidence.value,
                    u.evidence,
                ]
            )

        for f in analysis.funding:
            writer.writerow(
                [
                    "Funding",
                    f.funding_type,
                    f.amount if f.amount is not None else "",
                    f.currency or "",
                    f.period or "",
                    "ask",
                    f.page,
                    f.confidence.value,
                    f.evidence,
                ]
            )

        for g in analysis.growth_claims:
            writer.writerow(
                [
                    "Growth",
                    g.metric,
                    g.value if g.value is not None else "",
                    g.unit or "",
                    g.period or "",
                    g.claim_type.value,
                    g.page,
                    g.confidence.value,
                    g.evidence,
                ]
            )

        for fin in analysis.financial_metrics:
            writer.writerow(
                [
                    "Financial",
                    fin.metric,
                    fin.value if fin.value is not None else "",
                    fin.currency or fin.unit or "",
                    fin.period or "",
                    fin.claim_type.value,
                    fin.page,
                    fin.confidence.value,
                    fin.evidence,
                ]
            )

        for inc in analysis.inconsistencies:
            writer.writerow(
                [
                    "Inconsistency",
                    inc.metric,
                    f"{inc.first_value} vs {inc.second_value}",
                    "",
                    f"{inc.first_period or ''} vs {inc.second_period or ''}".strip(),
                    inc.severity.value,
                    f"{inc.first_page}, {inc.second_page}",
                    "manual_review" if inc.needs_manual_review else "flagged",
                    inc.explanation,
                ]
            )

        for miss in analysis.missing_information:
            writer.writerow(
                [
                    "Missing Info",
                    miss.field,
                    "",
                    "",
                    "",
                    miss.importance.value,
                    "",
                    "",
                    miss.reason,
                ]
            )

        filename = f"{analysis.document_id}_report.csv"
        return output.getvalue(), filename
