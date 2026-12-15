"""Read operator-reviewed assets from a private, read-only directory."""
from hashlib import sha256
import logging

from app.config import settings

logger = logging.getLogger(__name__)


def read(subdirectory: str, key: bytes, suffix: str, limit: int) -> bytes | None:
    directory = settings.tutor_transcript_dir
    if directory is None:
        return None
    path = directory / subdirectory / (sha256(key).hexdigest() + suffix)
    try:
        with path.open('rb') as asset:
            data = asset.read(limit + 1)
        return data if len(data) <= limit else None
    except FileNotFoundError:
        return None
    except OSError:
        logger.warning('Could not read a reviewed tutoring asset')
        return None
