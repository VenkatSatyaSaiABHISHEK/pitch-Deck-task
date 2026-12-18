from typing import List, Optional

from sentence_transformers import SentenceTransformer

from app.core.config import get_settings
from app.core.logging import logger


class EmbeddingService:
    """Generates local dense embeddings using Sentence Transformers."""

    _model: Optional[SentenceTransformer] = None

    def __init__(self, model_name: Optional[str] = None) -> None:
        settings = get_settings()
        self.model_name = model_name or settings.embedding_model

    def _get_model(self) -> SentenceTransformer:
        if EmbeddingService._model is None:
            logger.info("Loading SentenceTransformer model: %s", self.model_name)
            EmbeddingService._model = SentenceTransformer(self.model_name)
        return EmbeddingService._model

    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        model = self._get_model()
        embeddings = model.encode(texts, convert_to_numpy=True, normalize_embeddings=True)
        return embeddings.tolist()

    def embed_query(self, query: str) -> List[float]:
        model = self._get_model()
        embedding = model.encode([query], convert_to_numpy=True, normalize_embeddings=True)
        return embedding[0].tolist()
