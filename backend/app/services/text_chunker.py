from typing import List

from app.schemas.document import PageText, TextChunk


def _estimate_tokens(text: str) -> List[str]:
    """Split text into whitespace-delimited tokens for deterministic chunking."""
    return text.split()


def chunk_pages(
    pages: List[PageText],
    document_id: str,
    original_filename: str,
    upload_timestamp: str,
    chunk_size_tokens: int = 800,
    overlap_tokens: int = 120,
) -> List[TextChunk]:
    """
    Split extracted pages into meaningful chunks while keeping page numbers
    attached to every chunk. Each chunk belongs to a single source page so
    citations and page references remain exact.
    """
    if chunk_size_tokens <= 0:
        raise ValueError("chunk_size_tokens must be positive")
    if overlap_tokens < 0 or overlap_tokens >= chunk_size_tokens:
        raise ValueError("overlap_tokens must be >= 0 and < chunk_size_tokens")

    chunks: List[TextChunk] = []
    chunk_counter = 0
    step = chunk_size_tokens - overlap_tokens

    for page in pages:
        if not page.text.strip():
            continue

        tokens = _estimate_tokens(page.text)
        if not tokens:
            continue

        if len(tokens) <= chunk_size_tokens:
            chunk_text = " ".join(tokens)
            chunks.append(
                TextChunk(
                    chunk_id=f"{document_id}_p{page.page_number}_c{chunk_counter}",
                    document_id=document_id,
                    page_number=page.page_number,
                    original_filename=original_filename,
                    chunk_index=chunk_counter,
                    chunk_text=chunk_text,
                    token_count=len(tokens),
                    upload_timestamp=upload_timestamp,
                )
            )
            chunk_counter += 1
            continue

        start = 0
        while start < len(tokens):
            end = min(start + chunk_size_tokens, len(tokens))
            slice_tokens = tokens[start:end]
            chunk_text = " ".join(slice_tokens)
            chunks.append(
                TextChunk(
                    chunk_id=f"{document_id}_p{page.page_number}_c{chunk_counter}",
                    document_id=document_id,
                    page_number=page.page_number,
                    original_filename=original_filename,
                    chunk_index=chunk_counter,
                    chunk_text=chunk_text,
                    token_count=len(slice_tokens),
                    upload_timestamp=upload_timestamp,
                )
            )
            chunk_counter += 1
            if end >= len(tokens):
                break
            start += step

    return chunks
