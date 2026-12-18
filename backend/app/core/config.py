import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "PitchDeck AI"
    app_version: str = "1.0.0"
    debug: bool = False

    # Groq LLM Configuration
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"

    # Embedding & Vector Store Configuration
    embedding_model: str = "all-MiniLM-L6-v2"
    chroma_persist_dir: str = str(BASE_DIR / "data" / "chromadb")
    chroma_collection_name: str = "pitchdeck_chunks"

    # Kokoro-82M Local Voice Configuration
    kokoro_model_path: str = str(BASE_DIR / "data" / "models" / "kokoro-v1.0.onnx")
    kokoro_voices_path: str = str(BASE_DIR / "data" / "models" / "voices-v1.0.bin")

    # File Storage Configuration
    upload_dir: str = str(BASE_DIR / "data" / "uploads")
    analysis_dir: str = str(BASE_DIR / "data" / "analyses")
    max_file_size_mb: int = 25

    # Chunking Configuration
    chunk_size_tokens: int = 800
    chunk_overlap_tokens: int = 120

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    model_config = SettingsConfigDict(
        env_file=(str(BASE_DIR / ".env"), str(BASE_DIR.parent / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    def ensure_directories(self) -> None:
        os.makedirs(self.upload_dir, exist_ok=True)
        os.makedirs(self.chroma_persist_dir, exist_ok=True)
        os.makedirs(self.analysis_dir, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
