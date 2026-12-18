import re
from pathlib import Path
from typing import List, Tuple

import fitz  # PyMuPDF
import pdfplumber

from app.core.logging import logger
from app.schemas.document import PageText


class PDFExtractionError(Exception):
    """Raised when a PDF cannot be parsed or contains no extractable text."""


def clean_extracted_text(text: str) -> str:
    """
    Clean extracted PDF text while preserving numerical values,
    currency symbols, percentages, and financial context.
    """
    if not text:
        return ""

    # Normalize line endings and collapse excessive blank lines
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Replace non-breaking spaces and tabs with regular spaces
    text = text.replace("\u00a0", " ").replace("\t", " ")
    # Collapse multiple spaces within lines while preserving newlines
    lines = [re.sub(r" {2,}", " ", line).strip() for line in text.split("\n")]
    # Remove completely empty consecutive lines (keep at most one blank line)
    cleaned_lines: List[str] = []
    prev_empty = False
    for line in lines:
        if not line:
            if not prev_empty:
                cleaned_lines.append("")
            prev_empty = True
        else:
            cleaned_lines.append(line)
            prev_empty = False

    return "\n".join(cleaned_lines).strip()


def extract_text_from_pdf(pdf_path: Path) -> Tuple[List[PageText], int]:
    """
    Extract text page-by-page using PyMuPDF, with pdfplumber fallback
    for pages where PyMuPDF yields minimal text.
    Returns (list of PageText, total_page_count).
    """
    if not pdf_path.exists():
        raise PDFExtractionError(f"PDF file not found: {pdf_path}")

    pages: List[PageText] = []
    total_pages = 0

    try:
        doc = fitz.open(str(pdf_path))
    except Exception as exc:
        raise PDFExtractionError(f"Failed to open PDF with PyMuPDF: {exc}") from exc

    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise PDFExtractionError("The uploaded PDF contains zero pages.")

        plumber_doc = None
        try:
            for idx in range(total_pages):
                page_num = idx + 1
                raw_text = doc[idx].get_text("text") or ""
                cleaned = clean_extracted_text(raw_text)
                method = "pymupdf"

                # Fallback to pdfplumber if PyMuPDF extracted very little text
                if len(cleaned) < 20:
                    if plumber_doc is None:
                        try:
                            plumber_doc = pdfplumber.open(str(pdf_path))
                        except Exception as plumber_err:
                            logger.warning(
                                "pdfplumber fallback open failed for %s: %s",
                                pdf_path.name,
                                plumber_err,
                            )
                    if plumber_doc is not None and idx < len(plumber_doc.pages):
                        plumber_raw = plumber_doc.pages[idx].extract_text() or ""
                        plumber_cleaned = clean_extracted_text(plumber_raw)
                        if len(plumber_cleaned) > len(cleaned):
                            cleaned = plumber_cleaned
                            method = "pdfplumber"

                pages.append(
                    PageText(
                        page_number=page_num,
                        text=cleaned,
                        char_count=len(cleaned),
                        extraction_method=method,
                    )
                )
        finally:
            if plumber_doc is not None:
                plumber_doc.close()
    finally:
        doc.close()

    non_empty_pages = sum(1 for p in pages if p.char_count > 0)
    if non_empty_pages == 0:
        raise PDFExtractionError(
            "No extractable text found in PDF. The file may be scanned or image-only without OCR."
        )

    logger.info(
        "Extracted text from %s: %d/%d non-empty pages",
        pdf_path.name,
        non_empty_pages,
        total_pages,
    )
    return pages, total_pages
