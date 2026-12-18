import io
from pathlib import Path
from typing import Optional

import soundfile as sf
from kokoro_onnx import Kokoro

from app.core.config import get_settings
from app.core.logging import logger


class VoiceServiceError(Exception):
    """Raised when Kokoro-82M TTS generation fails."""


class VoiceService:
    """Local open-source Kokoro-82M (kokoro-onnx) text-to-speech service."""

    _kokoro: Optional[Kokoro] = None

    def __init__(self) -> None:
        settings = get_settings()
        self.model_path = Path(settings.kokoro_model_path)
        self.voices_path = Path(settings.kokoro_voices_path)

    def _get_engine(self) -> Kokoro:
        if VoiceService._kokoro is None:
            if not self.model_path.exists() or not self.voices_path.exists():
                raise VoiceServiceError(
                    "Kokoro-82M model files not found in backend/data/models/."
                )
            logger.info("Loading Kokoro-82M ONNX voice model from %s", self.model_path)
            VoiceService._kokoro = Kokoro(str(self.model_path), str(self.voices_path))
        return VoiceService._kokoro

    def synthesize_wav(
        self,
        text: str,
        voice: str = "af_sarah",
        speed: float = 1.05,
    ) -> bytes:
        engine = self._get_engine()
        samples, sample_rate = engine.create(
            text=text,
            voice=voice,
            speed=speed,
            lang="en-us",
        )
        buf = io.BytesIO()
        sf.write(buf, samples, sample_rate, format="WAV")
        return buf.getvalue()
