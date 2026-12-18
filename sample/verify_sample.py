"""
End-to-end verification script for sample/sample_pitch_deck.pdf.
Runs real PyMuPDF extraction, chunking, all-MiniLM-L6-v2 embeddings,
ChromaDB storage, BM25 + RRF hybrid search, and ConsistencyChecker,
then writes sample/sample_output.json.
"""

import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.schemas.analysis import (
    ClaimType,
    CompanyInfo,
    ConfidenceLevel,
    FinancialMetric,
    FundingRequirement,
    GrowthClaim,
    MissingInfoItem,
    PitchDeckAnalysis,
    PitchDeckExtractionPayload,
    RevenueMetric,
    SeverityLevel,
    UserMetric,
)
from app.services.consistency_checker import ConsistencyChecker
from app.services.embedding_service import EmbeddingService
from app.services.hybrid_search import HybridSearchService
from app.services.keyword_search import KeywordSearchService
from app.services.pdf_extractor import extract_text_from_pdf
from app.services.text_chunker import chunk_pages
from app.services.vector_store import VectorStoreService


def main() -> None:
    pdf_path = ROOT / "sample" / "sample_pitch_deck.pdf"
    pages, total_pages = extract_text_from_pdf(pdf_path)
    assert total_pages == 12, f"Expected 12 pages, got {total_pages}"

    doc_id = "doc_sample_veltrix"
    upload_ts = datetime.now(timezone.utc).isoformat()
    chunks = chunk_pages(
        pages=pages,
        document_id=doc_id,
        original_filename=pdf_path.name,
        upload_timestamp=upload_ts,
    )
    assert len(chunks) == 12

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
        embed_svc = EmbeddingService()
        vector_store = VectorStoreService(
            persist_dir=tmpdir,
            collection_name="sample_verify",
        )
        embeddings = embed_svc.embed_texts([c.chunk_text for c in chunks])
        stored = vector_store.add_chunks(chunks, embeddings)
        assert stored == 12

        hybrid = HybridSearchService(
            embedding_service=embed_svc,
            vector_store=vector_store,
            keyword_search=KeywordSearchService(),
        )

        rev_hits = hybrid.search(doc_id, "2025 Annual revenue", top_k=3)
        fund_hits = hybrid.search(doc_id, "Funding Ask Seed+ Round valuation", top_k=2)
        assert any(h["page_number"] in (4, 9) for h in rev_hits), "Hybrid search missed revenue slides"
        assert any(h["page_number"] == 11 for h in fund_hits), "Hybrid search missed funding slide"

        # Structured extraction payload matching exact text in sample_pitch_deck.pdf
        payload = PitchDeckExtractionPayload(
            company=CompanyInfo(
                name="Veltrix Cloud",
                description="Autonomous Cloud & Kubernetes Cost Intelligence for mid-market engineering teams.",
                industry="B2B FinOps SaaS",
                stage="Seed+",
                founded_year=2023,
                headquarters="San Francisco, CA",
                website="https://veltrixcloud.example.com",
            ),
            revenue=[
                RevenueMetric(
                    metric="Annual revenue",
                    value=500000,
                    currency="USD",
                    period="2025",
                    claim_type=ClaimType.ACTUAL,
                    page=4,
                    evidence="2025 Annual revenue reached $500,000 USD across 42 paying enterprise customers.",
                    confidence=ConfidenceLevel.HIGH,
                ),
                RevenueMetric(
                    metric="MRR",
                    value=45000,
                    currency="USD",
                    period="December 2025",
                    claim_type=ClaimType.ACTUAL,
                    page=4,
                    evidence="Monthly recurring revenue (MRR) in December 2025 stood at $45,000 USD.",
                    confidence=ConfidenceLevel.HIGH,
                ),
                RevenueMetric(
                    metric="Annual revenue",
                    value=300000,
                    currency="USD",
                    period="2025",
                    claim_type=ClaimType.ACTUAL,
                    page=9,
                    evidence="2025 Annual revenue: $300,000 USD (unaudited management summary).",
                    confidence=ConfidenceLevel.HIGH,
                ),
                RevenueMetric(
                    metric="Annual revenue",
                    value=1800000,
                    currency="USD",
                    period="2026E",
                    claim_type=ClaimType.PROJECTION,
                    page=10,
                    evidence="Projected 2026 Annual revenue (2026E): $1,800,000 USD.",
                    confidence=ConfidenceLevel.HIGH,
                ),
            ],
            users=[
                UserMetric(
                    metric="MAU",
                    value=25000,
                    unit="users",
                    period="Q4 2025",
                    claim_type=ClaimType.ACTUAL,
                    page=5,
                    evidence="Monthly Active Users (MAU): 25,000 engineers monitoring clusters in Q4 2025.",
                    confidence=ConfidenceLevel.HIGH,
                ),
                UserMetric(
                    metric="DAU",
                    value=6400,
                    unit="users",
                    period="Q4 2025",
                    claim_type=ClaimType.ACTUAL,
                    page=5,
                    evidence="Daily Active Users (DAU): 6,400 active platform operators.",
                    confidence=ConfidenceLevel.HIGH,
                ),
                UserMetric(
                    metric="MAU",
                    value=18000,
                    unit="users",
                    period="Q4 2025",
                    claim_type=ClaimType.ACTUAL,
                    page=8,
                    evidence="Platform telemetry shows 18,000 Monthly Active Users (MAU) in Q4 2025.",
                    confidence=ConfidenceLevel.HIGH,
                ),
            ],
            funding=[
                FundingRequirement(
                    amount=2000000,
                    currency="USD",
                    funding_type="Seed+ Round",
                    valuation=14000000,
                    use_of_funds="55% Engineering, 30% Go-To-Market, 15% Cloud Infrastructure",
                    page=11,
                    evidence="Funding Ask: Raising $2,000,000 USD Seed+ Round.",
                    confidence=ConfidenceLevel.HIGH,
                )
            ],
            growth_claims=[
                GrowthClaim(
                    metric="YoY Revenue Growth",
                    value=185,
                    unit="%",
                    period="2025",
                    claim_type=ClaimType.ACTUAL,
                    page=6,
                    evidence="YoY Revenue Growth: 185% in 2025 compared to 2024.",
                    confidence=ConfidenceLevel.HIGH,
                )
            ],
            financial_metrics=[
                FinancialMetric(
                    metric="Gross Margin",
                    value=82,
                    unit="%",
                    period="2025",
                    claim_type=ClaimType.ACTUAL,
                    page=7,
                    evidence="Gross Margin: 82% in 2025.",
                    confidence=ConfidenceLevel.HIGH,
                ),
                FinancialMetric(
                    metric="Monthly Burn Rate",
                    value=65000,
                    currency="USD",
                    period="Q4 2025",
                    claim_type=ClaimType.ACTUAL,
                    page=7,
                    evidence="Monthly Burn Rate: $65,000 USD.",
                    confidence=ConfidenceLevel.HIGH,
                ),
                FinancialMetric(
                    metric="Runway",
                    value=18,
                    unit="months",
                    period="Q4 2025",
                    claim_type=ClaimType.ACTUAL,
                    page=7,
                    evidence="Current Runway: 18 months as of Q4 2025.",
                    confidence=ConfidenceLevel.HIGH,
                ),
            ],
            missing_information=[
                MissingInfoItem(
                    field="Customer Acquisition Cost (CAC) & LTV",
                    category="unit_economics",
                    importance=SeverityLevel.HIGH,
                    reason="No CAC, LTV, or payback period is disclosed in the deck.",
                ),
                MissingInfoItem(
                    field="Audited Financial Statements",
                    category="financials",
                    importance=SeverityLevel.MEDIUM,
                    reason="Slide 9 notes 2025 figures are unaudited management summaries.",
                ),
            ],
        )

        inconsistencies = ConsistencyChecker().check(payload)
        assert len(inconsistencies) == 2, f"Expected 2 inconsistencies, got {len(inconsistencies)}"

        analysis = PitchDeckAnalysis(
            document_id=doc_id,
            filename=pdf_path.name,
            analyzed_at=datetime.now(timezone.utc).isoformat(),
            total_pages=total_pages,
            total_chunks=len(chunks),
            company=payload.company,
            revenue=payload.revenue,
            users=payload.users,
            funding=payload.funding,
            growth_claims=payload.growth_claims,
            financial_metrics=payload.financial_metrics,
            missing_information=payload.missing_information,
            inconsistencies=inconsistencies,
        )

        out_path = ROOT / "sample" / "sample_output.json"
        out_path.write_text(analysis.model_dump_json(indent=2), encoding="utf-8")
        print(f"Verified sample pipeline and saved {out_path}")
        print(f"Detected inconsistencies: {[i.metric for i in inconsistencies]}")


if __name__ == "__main__":
    main()
