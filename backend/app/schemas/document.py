from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field

from app.schemas.analysis import PitchDeckAnalysis


class DocumentStatus(str, Enum):
    UPLOADED = "uploaded"
    PROCESSING = "processing"
    ANALYZED = "analyzed"
    FAILED = "failed"


class PageText(BaseModel):
    page_number: int = Field(..., ge=1)
    text: str
    char_count: int = Field(..., ge=0)
    extraction_method: str = Field(default="pymupdf")


class TextChunk(BaseModel):
    chunk_id: str
    document_id: str
    page_number: int = Field(..., ge=1)
    original_filename: str
    chunk_index: int = Field(..., ge=0)
    chunk_text: str
    token_count: int = Field(..., ge=0)
    upload_timestamp: str


class DocumentMetadata(BaseModel):
    document_id: str
    filename: str
    file_size_bytes: int
    page_count: int
    chunk_count: int = 0
    status: DocumentStatus = DocumentStatus.UPLOADED
    upload_timestamp: str
    analyzed_timestamp: Optional[str] = None
    error_message: Optional[str] = None
    company_name: Optional[str] = None
    revenue_count: int = 0
    user_metric_count: int = 0
    funding_count: int = 0
    inconsistency_count: int = 0
    progress_message: Optional[str] = None
    progress_percent: int = 0


class DocumentUploadResponse(BaseModel):
    document_id: str
    filename: str
    file_size_bytes: int
    page_count: int
    chunk_count: int
    status: DocumentStatus
    upload_timestamp: str
    message: str


class DocumentListResponse(BaseModel):
    documents: List[DocumentMetadata]
    total: int


class DocumentDetailResponse(BaseModel):
    metadata: DocumentMetadata
    analysis: Optional[PitchDeckAnalysis] = None


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    top_k: int = Field(default=6, ge=1, le=15)


class SourceReference(BaseModel):
    page_number: int
    chunk_id: str
    score: float
    excerpt: str


class ChatResponse(BaseModel):
    document_id: str
    question: str
    answer: str
    sources: List[SourceReference] = Field(default_factory=list)
    grounded: bool = True
