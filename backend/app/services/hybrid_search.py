from typing import Any, Dict, List

from app.services.embedding_service import EmbeddingService
from app.services.keyword_search import KeywordSearchService
from app.services.vector_store import VectorStoreService


class HybridSearchService:
    """
    Combines ChromaDB semantic search and BM25 keyword search
    using Reciprocal Rank Fusion (RRF).
    """

    def __init__(
        self,
        embedding_service: EmbeddingService,
        vector_store: VectorStoreService,
        keyword_search: KeywordSearchService,
        rrf_k: int = 60,
    ) -> None:
        self.embedding_service = embedding_service
        self.vector_store = vector_store
        self.keyword_search = keyword_search
        self.rrf_k = rrf_k

    def search(
        self,
        document_id: str,
        query: str,
        top_k: int = 6,
    ) -> List[Dict[str, Any]]:
        doc_chunks = self.vector_store.get_document_chunks(document_id)
        if not doc_chunks:
            return []

        candidate_k = max(top_k * 2, 10)
        query_embedding = self.embedding_service.embed_query(query)
        semantic_hits = self.vector_store.query_document(
            document_id=document_id,
            query_embedding=query_embedding,
            top_k=candidate_k,
        )
        keyword_hits = self.keyword_search.search(
            chunks=doc_chunks,
            query=query,
            top_k=candidate_k,
        )

        rrf_scores: Dict[str, float] = {}
        chunk_lookup: Dict[str, Dict[str, Any]] = {}

        for rank, hit in enumerate(semantic_hits, start=1):
            cid = hit["chunk_id"]
            chunk_lookup[cid] = hit
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (self.rrf_k + rank)

        for rank, hit in enumerate(keyword_hits, start=1):
            cid = hit["chunk_id"]
            if cid not in chunk_lookup:
                chunk_lookup[cid] = hit
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (self.rrf_k + rank)

        fused: List[Dict[str, Any]] = []
        for cid, rrf_score in rrf_scores.items():
            item = dict(chunk_lookup[cid])
            item["rrf_score"] = round(rrf_score, 6)
            fused.append(item)

        fused.sort(key=lambda item: item["rrf_score"], reverse=True)
        return fused[:top_k]
