from typing import Any, Dict, List, Optional

import chromadb

from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.document import TextChunk


class VectorStoreService:
    """Persistent ChromaDB vector store with strict document-level filtering."""

    def __init__(
        self,
        persist_dir: Optional[str] = None,
        collection_name: Optional[str] = None,
    ) -> None:
        settings = get_settings()
        self.persist_dir = persist_dir or settings.chroma_persist_dir
        self.collection_name = collection_name or settings.chroma_collection_name
        self._client = chromadb.PersistentClient(path=self.persist_dir)
        self._collection = self._client.get_or_create_collection(
            name=self.collection_name,
            metadata={"hnsw:space": "cosine"},
        )

    def add_chunks(
        self,
        chunks: List[TextChunk],
        embeddings: List[List[float]],
    ) -> int:
        if not chunks:
            return 0
        if len(chunks) != len(embeddings):
            raise ValueError("Number of chunks must match number of embeddings")

        ids = [c.chunk_id for c in chunks]
        documents = [c.chunk_text for c in chunks]
        metadatas: List[Dict[str, Any]] = [
            {
                "document_id": c.document_id,
                "chunk_id": c.chunk_id,
                "page_number": c.page_number,
                "original_filename": c.original_filename,
                "chunk_index": c.chunk_index,
                "upload_timestamp": c.upload_timestamp,
            }
            for c in chunks
        ]

        self._collection.upsert(
            ids=ids,
            embeddings=embeddings,
            documents=documents,
            metadatas=metadatas,
        )
        logger.info("Stored %d chunks in ChromaDB for document %s", len(chunks), chunks[0].document_id)
        return len(chunks)

    def query_document(
        self,
        document_id: str,
        query_embedding: List[float],
        top_k: int = 8,
    ) -> List[Dict[str, Any]]:
        """Semantic search strictly filtered to a single document_id."""
        doc_chunks = self.get_document_chunks(document_id)
        if not doc_chunks:
            return []

        n_results = min(top_k, len(doc_chunks))
        results = self._collection.query(
            query_embeddings=[query_embedding],
            n_results=n_results,
            where={"document_id": document_id},
            include=["documents", "metadatas", "distances"],
        )

        hits: List[Dict[str, Any]] = []
        ids = results.get("ids", [[]])[0]
        docs = results.get("documents", [[]])[0]
        metas = results.get("metadatas", [[]])[0]
        dists = results.get("distances", [[]])[0]

        for chunk_id, text, meta, dist in zip(ids, docs, metas, dists):
            similarity = max(0.0, 1.0 - float(dist))
            hits.append(
                {
                    "chunk_id": chunk_id,
                    "chunk_text": text,
                    "page_number": int(meta.get("page_number", 1)),
                    "original_filename": meta.get("original_filename", ""),
                    "chunk_index": int(meta.get("chunk_index", 0)),
                    "score": similarity,
                }
            )
        return hits

    def get_document_chunks(self, document_id: str) -> List[Dict[str, Any]]:
        """Retrieve all stored chunks for a document, ordered by page and chunk_index."""
        results = self._collection.get(
            where={"document_id": document_id},
            include=["documents", "metadatas"],
        )
        ids = results.get("ids", [])
        docs = results.get("documents", [])
        metas = results.get("metadatas", [])

        chunks: List[Dict[str, Any]] = []
        for chunk_id, text, meta in zip(ids, docs, metas):
            chunks.append(
                {
                    "chunk_id": chunk_id,
                    "chunk_text": text,
                    "page_number": int(meta.get("page_number", 1)),
                    "original_filename": meta.get("original_filename", ""),
                    "chunk_index": int(meta.get("chunk_index", 0)),
                    "upload_timestamp": meta.get("upload_timestamp", ""),
                }
            )

        chunks.sort(key=lambda item: (item["page_number"], item["chunk_index"]))
        return chunks

    def delete_document(self, document_id: str) -> int:
        """Delete all vector records belonging to document_id."""
        existing = self._collection.get(where={"document_id": document_id}, include=[])
        ids = existing.get("ids", [])
        if not ids:
            return 0
        self._collection.delete(where={"document_id": document_id})
        logger.info("Deleted %d ChromaDB chunks for document %s", len(ids), document_id)
        return len(ids)
