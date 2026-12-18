from pathlib import Path
from typing import Any, Dict, List

from fastapi.testclient import TestClient
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from app.api import routes
from app.main import app
from app.schemas.analysis import (
    ClaimType,
    CompanyInfo,
    FundingRequirement,
    PitchDeckExtractionPayload,
    RevenueMetric,
    UserMetric,
)
from app.services.document_store import DocumentStore
from app.services.keyword_search import KeywordSearchService
from app.services.pdf_extractor import extract_text_from_pdf
from app.services.text_chunker import chunk_pages
from app.services.vector_store import VectorStoreService


def _create_test_pdf(path: Path) -> None:
    c = canvas.Canvas(str(path), pagesize=letter)
    c.drawString(72, 720, "NovaFlow AI - Seed Pitch Deck")
    c.drawString(72, 700, "Automated workflow intelligence for enterprise finance teams.")
    c.showPage()

    c.drawString(72, 720, "Traction & Revenue")
    c.drawString(72, 700, "2025 Annual Revenue: $500,000 USD")
    c.drawString(72, 680, "Active Users: 25,000 MAU")
    c.showPage()

    c.drawString(72, 720, "Financial Summary & Ask")
    c.drawString(72, 700, "2025 Annual Revenue: $300,000 USD")
    c.drawString(72, 680, "Funding Ask: $2,000,000 USD Seed Round")
    c.showPage()
    c.save()


class _FakeEmbeddingService:
    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        return [[0.1, 0.2, 0.3, 0.4] for _ in texts]

    def embed_query(self, query: str) -> List[float]:
        return [0.1, 0.2, 0.3, 0.4]


class _FakeGroqService:
    def extract_structured_data(self, context_text: str) -> PitchDeckExtractionPayload:
        return PitchDeckExtractionPayload(
            company=CompanyInfo(
                name="NovaFlow AI",
                description="Automated workflow intelligence for enterprise finance teams.",
                industry="B2B SaaS",
            ),
            revenue=[
                RevenueMetric(
                    metric="Annual Revenue",
                    value=500000,
                    currency="USD",
                    period="2025",
                    claim_type=ClaimType.ACTUAL,
                    page=2,
                    evidence="2025 Annual Revenue: $500,000 USD",
                ),
                RevenueMetric(
                    metric="Annual Revenue",
                    value=300000,
                    currency="USD",
                    period="2025",
                    claim_type=ClaimType.ACTUAL,
                    page=3,
                    evidence="2025 Annual Revenue: $300,000 USD",
                ),
            ],
            users=[
                UserMetric(
                    metric="MAU",
                    value=25000,
                    period="Monthly",
                    claim_type=ClaimType.ACTUAL,
                    page=2,
                    evidence="Active Users: 25,000 MAU",
                )
            ],
            funding=[
                FundingRequirement(
                    amount=2000000,
                    currency="USD",
                    funding_type="Seed Round Ask",
                    page=3,
                    evidence="Funding Ask: $2,000,000 USD Seed Round",
                )
            ],
        )

    def answer_question(self, question: str, chunks: List[Dict[str, Any]]) -> str:
        pages = sorted({str(c["page_number"]) for c in chunks})
        return f"Grounded answer from pages {', '.join(pages)}."


def test_pdf_extraction_chunking_and_bm25(tmp_path: Path):
    pdf_path = tmp_path / "test_deck.pdf"
    _create_test_pdf(pdf_path)

    pages, total_pages = extract_text_from_pdf(pdf_path)
    assert total_pages == 3
    assert "NovaFlow AI" in pages[0].text

    chunks = chunk_pages(
        pages=pages,
        document_id="doc_test1234",
        original_filename="test_deck.pdf",
        upload_timestamp="2026-12-18T00:00:00Z",
    )
    assert len(chunks) == 3

    bm25 = KeywordSearchService()
    hits = bm25.search(
        chunks=[c.model_dump() for c in chunks],
        query="Funding Ask Seed Round",
        top_k=2,
    )
    assert len(hits) >= 1
    assert hits[0]["page_number"] == 3


def test_end_to_end_api_flow(tmp_path: Path):
    pdf_path = tmp_path / "sample.pdf"
    _create_test_pdf(pdf_path)

    store = DocumentStore(
        analysis_dir=str(tmp_path / "analyses"),
        upload_dir=str(tmp_path / "uploads"),
    )
    vector_store = VectorStoreService(
        persist_dir=str(tmp_path / "chromadb"),
        collection_name="test_collection",
    )
    fake_embed = _FakeEmbeddingService()
    fake_groq = _FakeGroqService()

    from app.services.hybrid_search import HybridSearchService

    hybrid = HybridSearchService(
        embedding_service=fake_embed,  # type: ignore[arg-type]
        vector_store=vector_store,
        keyword_search=KeywordSearchService(),
    )

    app.dependency_overrides[routes.get_document_store] = lambda: store
    app.dependency_overrides[routes.get_vector_store] = lambda: vector_store
    app.dependency_overrides[routes.get_embedding_service] = lambda: fake_embed
    app.dependency_overrides[routes.get_hybrid_search] = lambda: hybrid
    app.dependency_overrides[routes.get_groq_service] = lambda: fake_groq

    try:
        client = TestClient(app)

        # 1. Health
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # 2. Upload
        with pdf_path.open("rb") as f:
            upload_res = client.post(
                "/api/documents/upload",
                files={"file": ("sample.pdf", f, "application/pdf")},
            )
        assert upload_res.status_code == 201
        doc_id = upload_res.json()["document_id"]
        assert upload_res.json()["page_count"] == 3

        # 3. Analyze
        analyze_res = client.post(f"/api/documents/{doc_id}/analyze")
        assert analyze_res.status_code == 200
        data = analyze_res.json()
        assert data["company"]["name"] == "NovaFlow AI"
        assert len(data["inconsistencies"]) == 1

        # 4. Chat
        chat_res = client.post(
            f"/api/documents/{doc_id}/chat",
            json={"question": "What is the funding ask?"},
        )
        assert chat_res.status_code == 200
        assert chat_res.json()["grounded"] is True

        # 5. Export JSON & CSV
        json_export = client.get(f"/api/documents/{doc_id}/export?format=json")
        assert json_export.status_code == 200
        csv_export = client.get(f"/api/documents/{doc_id}/export?format=csv")
        assert csv_export.status_code == 200
        assert "NovaFlow AI" not in csv_export.text or "Revenue" in csv_export.text

        # 6. Delete
        del_res = client.delete(f"/api/documents/{doc_id}")
        assert del_res.status_code == 200
        assert del_res.json()["deleted"] is True
    finally:
        app.dependency_overrides.clear()
