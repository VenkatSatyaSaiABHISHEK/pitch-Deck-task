from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.core.logging import logger
from app.schemas.analysis import PitchDeckAnalysis
from app.schemas.document import (
    ChatRequest,
    ChatResponse,
    DocumentDetailResponse,
    DocumentListResponse,
    DocumentMetadata,
    DocumentStatus,
    DocumentUploadResponse,
    SourceReference,
)
from app.services.consistency_checker import ConsistencyChecker
from app.services.document_store import DocumentStore, validate_document_id
from app.services.embedding_service import EmbeddingService
from app.services.extraction_service import ExtractionService
from app.services.groq_service import GroqConfigurationError, GroqInferenceError, GroqService
from app.services.hybrid_search import HybridSearchService
from app.services.keyword_search import KeywordSearchService
from app.services.pdf_extractor import PDFExtractionError, extract_text_from_pdf
from app.services.report_service import ReportService
from app.services.text_chunker import chunk_pages
from app.services.vector_store import VectorStoreService
from app.services.voice_service import VoiceService, VoiceServiceError


router = APIRouter(prefix="/api", tags=["PitchDeck AI"])


@lru_cache
def get_document_store() -> DocumentStore:
    return DocumentStore()


@lru_cache
def get_embedding_service() -> EmbeddingService:
    return EmbeddingService()


@lru_cache
def get_vector_store() -> VectorStoreService:
    return VectorStoreService()


@lru_cache
def get_keyword_search() -> KeywordSearchService:
    return KeywordSearchService()


@lru_cache
def get_hybrid_search() -> HybridSearchService:
    return HybridSearchService(
        embedding_service=get_embedding_service(),
        vector_store=get_vector_store(),
        keyword_search=get_keyword_search(),
    )


@lru_cache
def get_groq_service() -> GroqService:
    return GroqService()


@lru_cache
def get_consistency_checker() -> ConsistencyChecker:
    return ConsistencyChecker()


@lru_cache
def get_report_service() -> ReportService:
    return ReportService()


@lru_cache
def get_voice_service() -> VoiceService:
    return VoiceService()


class VoiceoverRequest(BaseModel):
    text: str = Field(..., min_length=2, max_length=2500)
    voice: str = Field(default="af_sarah")
    speed: float = Field(default=1.05, ge=0.7, le=1.5)


def _safe_doc_id(document_id: str) -> str:
    try:
        return validate_document_id(document_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/voiceover")
def generate_voiceover(
    payload: VoiceoverRequest,
    voice_service: VoiceService = Depends(get_voice_service),
) -> Response:
    try:
        wav_bytes = voice_service.synthesize_wav(
            text=payload.text,
            voice=payload.voice,
            speed=payload.speed,
        )
        return Response(content=wav_bytes, media_type="audio/wav")
    except VoiceServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except Exception as exc:
        logger.exception("Kokoro-82M voiceover failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Voice synthesis failed: {exc}",
        ) from exc


@router.get("/health")
def health_check(settings: Settings = Depends(get_settings)) -> Dict[str, Any]:
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "groq_configured": bool(
            settings.groq_api_key and settings.groq_api_key != "your_groq_api_key_here"
        ),
        "groq_model": settings.groq_model,
        "embedding_model": settings.embedding_model,
    }


@router.post("/documents/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
    store: DocumentStore = Depends(get_document_store),
    embedding_service: EmbeddingService = Depends(get_embedding_service),
    vector_store: VectorStoreService = Depends(get_vector_store),
) -> DocumentUploadResponse:
    original_filename = Path(file.filename or "document.pdf").name
    if not original_filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (.pdf) are supported.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > settings.max_file_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.max_file_size_mb} MB.",
        )
    if not content.startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file header. Please upload a valid PDF document.",
        )

    document_id = f"doc_{uuid.uuid4().hex[:12]}"
    upload_ts = datetime.now(timezone.utc).isoformat()
    pdf_path = store.pdf_path(document_id)
    pdf_path.write_bytes(content)

    try:
        pages, total_pages = extract_text_from_pdf(pdf_path)
        chunks = chunk_pages(
            pages=pages,
            document_id=document_id,
            original_filename=original_filename,
            upload_timestamp=upload_ts,
            chunk_size_tokens=settings.chunk_size_tokens,
            overlap_tokens=settings.chunk_overlap_tokens,
        )
        if not chunks:
            raise PDFExtractionError("PDF yielded no text chunks after processing.")

        embeddings = embedding_service.embed_texts([c.chunk_text for c in chunks])
        vector_store.add_chunks(chunks=chunks, embeddings=embeddings)
    except PDFExtractionError as exc:
        if pdf_path.exists():
            pdf_path.unlink()
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Failed to process uploaded PDF %s", original_filename)
        if pdf_path.exists():
            pdf_path.unlink()
        vector_store.delete_document(document_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to index PDF: {exc}",
        ) from exc

    metadata = DocumentMetadata(
        document_id=document_id,
        filename=original_filename,
        file_size_bytes=len(content),
        page_count=total_pages,
        chunk_count=len(chunks),
        status=DocumentStatus.UPLOADED,
        upload_timestamp=upload_ts,
    )
    store.save_metadata(metadata)

    return DocumentUploadResponse(
        document_id=document_id,
        filename=original_filename,
        file_size_bytes=len(content),
        page_count=total_pages,
        chunk_count=len(chunks),
        status=DocumentStatus.UPLOADED,
        upload_timestamp=upload_ts,
        message="PDF uploaded, extracted, and indexed in ChromaDB.",
    )


@router.post("/documents/{document_id}/analyze", response_model=PitchDeckAnalysis)
def analyze_document(
    document_id: str,
    store: DocumentStore = Depends(get_document_store),
    vector_store: VectorStoreService = Depends(get_vector_store),
    hybrid_search: HybridSearchService = Depends(get_hybrid_search),
    groq_service: GroqService = Depends(get_groq_service),
    consistency_checker: ConsistencyChecker = Depends(get_consistency_checker),
) -> PitchDeckAnalysis:
    doc_id = _safe_doc_id(document_id)
    metadata = store.get_metadata(doc_id)
    if not metadata:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    metadata.status = DocumentStatus.PROCESSING
    metadata.error_message = None
    metadata.progress_message = "Initializing hybrid retrieval and extraction..."
    metadata.progress_percent = 15
    store.save_metadata(metadata)

    def _update_progress(done_batches: int, total_batches: int) -> None:
        pct = 20 + int((done_batches / max(total_batches, 1)) * 65)
        metadata.progress_message = f"Completed extraction batch {done_batches}/{total_batches}"
        metadata.progress_percent = pct
        store.save_metadata(metadata)

    try:
        extraction_service = ExtractionService(
            vector_store=vector_store,
            hybrid_search=hybrid_search,
            groq_service=groq_service,
        )
        extracted = extraction_service.extract(doc_id, on_progress=_update_progress)
        metadata.progress_message = "Running deterministic consistency audit..."
        metadata.progress_percent = 90
        store.save_metadata(metadata)
        inconsistencies = consistency_checker.check(extracted)
        analyzed_ts = datetime.now(timezone.utc).isoformat()

        analysis = PitchDeckAnalysis(
            document_id=doc_id,
            filename=metadata.filename,
            analyzed_at=analyzed_ts,
            total_pages=metadata.page_count,
            total_chunks=metadata.chunk_count,
            company=extracted.company,
            revenue=extracted.revenue,
            users=extracted.users,
            funding=extracted.funding,
            growth_claims=extracted.growth_claims,
            financial_metrics=extracted.financial_metrics,
            missing_information=extracted.missing_information,
            inconsistencies=inconsistencies,
        )
        store.save_analysis(analysis)

        metadata.status = DocumentStatus.ANALYZED
        metadata.analyzed_timestamp = analyzed_ts
        metadata.company_name = analysis.company.name
        metadata.revenue_count = len(analysis.revenue)
        metadata.user_metric_count = len(analysis.users)
        metadata.funding_count = len(analysis.funding)
        metadata.inconsistency_count = len(analysis.inconsistencies)
        metadata.progress_message = "Analysis complete"
        metadata.progress_percent = 100
        store.save_metadata(metadata)

        return analysis
    except GroqConfigurationError as exc:
        metadata.status = DocumentStatus.FAILED
        metadata.error_message = str(exc)
        store.save_metadata(metadata)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GroqInferenceError as exc:
        metadata.status = DocumentStatus.FAILED
        metadata.error_message = str(exc)
        store.save_metadata(metadata)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Analysis failed for %s", doc_id)
        metadata.status = DocumentStatus.FAILED
        metadata.error_message = str(exc)
        store.save_metadata(metadata)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Document analysis failed: {exc}",
        ) from exc


@router.get("/documents", response_model=DocumentListResponse)
def list_documents(store: DocumentStore = Depends(get_document_store)) -> DocumentListResponse:
    docs = store.list_metadata()
    return DocumentListResponse(documents=docs, total=len(docs))


@router.get("/documents/{document_id}", response_model=DocumentDetailResponse)
def get_document(
    document_id: str,
    store: DocumentStore = Depends(get_document_store),
) -> DocumentDetailResponse:
    doc_id = _safe_doc_id(document_id)
    metadata = store.get_metadata(doc_id)
    if not metadata:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    analysis = store.get_analysis(doc_id)
    return DocumentDetailResponse(metadata=metadata, analysis=analysis)


@router.get("/documents/{document_id}/pdf")
def get_document_pdf(
    document_id: str,
    store: DocumentStore = Depends(get_document_store),
) -> FileResponse:
    doc_id = _safe_doc_id(document_id)
    metadata = store.get_metadata(doc_id)
    pdf_path = store.pdf_path(doc_id)
    if not metadata or not pdf_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF file not found.")
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=metadata.filename,
    )


@router.get("/documents/{document_id}/metrics")
def get_document_metrics(
    document_id: str,
    store: DocumentStore = Depends(get_document_store),
) -> Dict[str, Any]:
    doc_id = _safe_doc_id(document_id)
    analysis = store.get_analysis(doc_id)
    if not analysis:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis not found for this document. Run analyze first.",
        )
    return {
        "document_id": doc_id,
        "company": analysis.company,
        "revenue": analysis.revenue,
        "users": analysis.users,
        "funding": analysis.funding,
        "growth_claims": analysis.growth_claims,
        "financial_metrics": analysis.financial_metrics,
        "missing_information": analysis.missing_information,
    }


@router.get("/documents/{document_id}/inconsistencies")
def get_document_inconsistencies(
    document_id: str,
    store: DocumentStore = Depends(get_document_store),
) -> Dict[str, Any]:
    doc_id = _safe_doc_id(document_id)
    analysis = store.get_analysis(doc_id)
    if not analysis:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis not found for this document. Run analyze first.",
        )
    return {
        "document_id": doc_id,
        "total": len(analysis.inconsistencies),
        "inconsistencies": analysis.inconsistencies,
    }


@router.post("/documents/{document_id}/chat", response_model=ChatResponse)
def chat_with_document(
    document_id: str,
    payload: ChatRequest,
    store: DocumentStore = Depends(get_document_store),
    hybrid_search: HybridSearchService = Depends(get_hybrid_search),
    groq_service: GroqService = Depends(get_groq_service),
) -> ChatResponse:
    doc_id = _safe_doc_id(document_id)
    metadata = store.get_metadata(doc_id)
    if not metadata:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    hits = hybrid_search.search(document_id=doc_id, query=payload.question, top_k=payload.top_k)
    sources = [
        SourceReference(
            page_number=h["page_number"],
            chunk_id=h["chunk_id"],
            score=float(h.get("rrf_score", 0.0)),
            excerpt=h["chunk_text"][:280] + ("..." if len(h["chunk_text"]) > 280 else ""),
        )
        for h in hits
    ]

    try:
        answer = groq_service.answer_question(question=payload.question, chunks=hits)
    except GroqConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GroqInferenceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return ChatResponse(
        document_id=doc_id,
        question=payload.question,
        answer=answer,
        sources=sources,
        grounded=len(sources) > 0,
    )


@router.get("/documents/{document_id}/export")
def export_document_report(
    document_id: str,
    format: str = Query(default="json", pattern="^(json|csv)$"),
    store: DocumentStore = Depends(get_document_store),
    report_service: ReportService = Depends(get_report_service),
) -> Response:
    doc_id = _safe_doc_id(document_id)
    analysis = store.get_analysis(doc_id)
    if not analysis:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis not found for this document. Run analyze first.",
        )

    if format == "csv":
        content, filename = report_service.export_csv(analysis)
        media_type = "text/csv; charset=utf-8"
    else:
        content, filename = report_service.export_json(analysis)
        media_type = "application/json; charset=utf-8"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.delete("/documents/{document_id}")
def delete_document(
    document_id: str,
    store: DocumentStore = Depends(get_document_store),
    vector_store: VectorStoreService = Depends(get_vector_store),
) -> Dict[str, Any]:
    doc_id = _safe_doc_id(document_id)
    metadata = store.get_metadata(doc_id)
    if not metadata:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    deleted_vectors = vector_store.delete_document(doc_id)
    store.delete_document_files(doc_id)
    return {
        "document_id": doc_id,
        "deleted": True,
        "deleted_chunks": deleted_vectors,
    }
