import re
from typing import Any, Dict, List

from rank_bm25 import BM25Okapi


def tokenize_for_bm25(text: str) -> List[str]:
    """Tokenize text while preserving financial identifiers and numbers."""
    return re.findall(r"[a-z0-9]+(?:[._-][a-z0-9]+)*", text.lower())


class KeywordSearchService:
    """BM25 keyword retrieval over a document's chunks."""

    def search(
        self,
        chunks: List[Dict[str, Any]],
        query: str,
        top_k: int = 8,
    ) -> List[Dict[str, Any]]:
        if not chunks or not query.strip():
            return []

        tokenized_corpus = [tokenize_for_bm25(c["chunk_text"]) for c in chunks]
        if all(len(doc) == 0 for doc in tokenized_corpus):
            return []

        bm25 = BM25Okapi(tokenized_corpus)
        query_tokens = tokenize_for_bm25(query)
        if not query_tokens:
            return []

        scores = bm25.get_scores(query_tokens)
        scored_items = []
        for idx, score in enumerate(scores):
            if score > 0:
                chunk = chunks[idx]
                scored_items.append(
                    {
                        "chunk_id": chunk["chunk_id"],
                        "chunk_text": chunk["chunk_text"],
                        "page_number": chunk["page_number"],
                        "original_filename": chunk.get("original_filename", ""),
                        "chunk_index": chunk.get("chunk_index", 0),
                        "score": float(score),
                    }
                )

        scored_items.sort(key=lambda item: item["score"], reverse=True)
        return scored_items[:top_k]
