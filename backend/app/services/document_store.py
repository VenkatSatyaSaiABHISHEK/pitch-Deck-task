import json
import re
from pathlib import Path
from typing import List, Optional

from app.core.config import get_settings
from app.schemas.analysis import PitchDeckAnalysis
from app.schemas.document import DocumentMetadata


SAFE_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{4,64}$")


def validate_document_id(document_id: str) -> str:
    if not SAFE_ID_PATTERN.match(document_id):
        raise ValueError("Invalid document ID format")
    return document_id


class DocumentStore:
    """Persists document metadata and structured analysis results on disk."""

    def __init__(self, analysis_dir: Optional[str] = None, upload_dir: Optional[str] = None) -> None:
        settings = get_settings()
        self.analysis_dir = Path(analysis_dir or settings.analysis_dir)
        self.upload_dir = Path(upload_dir or settings.upload_dir)
        self.analysis_dir.mkdir(parents=True, exist_ok=True)
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    def _meta_path(self, document_id: str) -> Path:
        validate_document_id(document_id)
        return self.analysis_dir / f"{document_id}.meta.json"

    def _analysis_path(self, document_id: str) -> Path:
        validate_document_id(document_id)
        return self.analysis_dir / f"{document_id}.analysis.json"

    def pdf_path(self, document_id: str) -> Path:
        validate_document_id(document_id)
        return self.upload_dir / f"{document_id}.pdf"

    def save_metadata(self, metadata: DocumentMetadata) -> None:
        path = self._meta_path(metadata.document_id)
        path.write_text(metadata.model_dump_json(indent=2), encoding="utf-8")

    def get_metadata(self, document_id: str) -> Optional[DocumentMetadata]:
        path = self._meta_path(document_id)
        if not path.exists():
            return None
        return DocumentMetadata.model_validate_json(path.read_text(encoding="utf-8"))

    def list_metadata(self) -> List[DocumentMetadata]:
        items: List[DocumentMetadata] = []
        for meta_file in self.analysis_dir.glob("*.meta.json"):
            try:
                items.append(DocumentMetadata.model_validate_json(meta_file.read_text(encoding="utf-8")))
            except Exception:
                continue
        items.sort(key=lambda m: m.upload_timestamp, reverse=True)
        return items

    def save_analysis(self, analysis: PitchDeckAnalysis) -> None:
        path = self._analysis_path(analysis.document_id)
        path.write_text(analysis.model_dump_json(indent=2), encoding="utf-8")

    def get_analysis(self, document_id: str) -> Optional[PitchDeckAnalysis]:
        path = self._analysis_path(document_id)
        if not path.exists():
            return None
        return PitchDeckAnalysis.model_validate_json(path.read_text(encoding="utf-8"))

    def delete_document_files(self, document_id: str) -> None:
        for path in [
            self._meta_path(document_id),
            self._analysis_path(document_id),
            self.pdf_path(document_id),
        ]:
            if path.exists():
                path.unlink()
