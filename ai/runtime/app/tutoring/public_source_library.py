"""Prepare reusable lessons from reviewed public exercises bundled with the service."""
from fractions import Fraction
from functools import lru_cache
import json
import logging
from pathlib import Path
import re
from urllib.parse import urlsplit

from app.tutoring.catalog_store import normalized_source

SOURCE = Path(__file__).with_name('data') / 'public_source_exercises.json'
logger = logging.getLogger(__name__)

_QUANTITY_FRACTIONS = {'¼': '1/4', '½': '1/2', '¾': '3/4'}
_FRACTION_QUANTITY = re.compile(r'[¼½¾](?=\s+(?:ki-lô-gam|kg|gam|cm|m|dặm)\b)', re.I)
_NOTATION = str.maketrans({'⁄': '/', '∕': '/', '−': '-', '×': '*'})


def expand_quantity_fractions(text):
    # A vulgar fraction immediately before a unit cannot be a division operand.
    # In a mixed number, the added space separates the whole part and numerator.
    return _FRACTION_QUANTITY.sub(lambda match: ' ' + _QUANTITY_FRACTIONS[match[0]], text)


def source_key(text):
    text = expand_quantity_fractions(normalized_source(text)).translate(_NOTATION)
    # Keep every word, sign, unit, decimal mark and fraction boundary.
    return re.sub(r'(?<=\d)\s*([+*/÷=-])\s*(?=[\d?])', r'\1', normalized_source(text))


@lru_cache(maxsize=1)
def entries():
    """Index only trusted repository files and return an empty index on corruption."""
    try:
        return load_reviewed_sources(SOURCE)
    except (OSError, KeyError, TypeError, ValueError, ArithmeticError, SyntaxError):
        logger.warning('Public source library unavailable; using the normal lesson path')
        return {}


def load_reviewed_sources(path):
    from app.tutoring import lesson, quiz_variants

    if path.stat().st_size > 1_000_000:
        raise ValueError('Public source library is too large')
    data = json.loads(path.read_text(encoding='utf-8'))
    if (set(data) != {'version', 'packs'} or data['version'] != 1
            or not isinstance(data['packs'], list) or not 1 <= len(data['packs']) <= 32):
        raise ValueError('Invalid public source library')
    found, pack_ids = {}, set()
    for pack in data['packs']:
        if (set(pack) != {'id', 'sourceUrl', 'answerKeyUrl', 'licenseUrl', 'attribution', 'entries'}
                or not re.fullmatch(r'[a-z0-9-]{1,80}', pack['id']) or pack['id'] in pack_ids
                or not isinstance(pack['entries'], list) or not 1 <= len(pack['entries']) <= 500
                or not isinstance(pack['attribution'], str) or not 1 <= len(pack['attribution'].strip()) <= 500):
            raise ValueError('Invalid public source pack')
        for field in ('sourceUrl', 'answerKeyUrl', 'licenseUrl'):
            if not isinstance(pack[field], str):
                raise ValueError('Invalid public source reference')
            url = urlsplit(pack[field])
            if url.scheme != 'https' or not url.hostname or url.username or url.password:
                raise ValueError('Invalid public source reference')
        pack_ids.add(pack['id'])
        entry_ids = set()
        for row in pack['entries']:
            if (set(row) != {'id', 'problemText', 'expectedSteps'} or not re.fullmatch(r'[a-z0-9-]{1,80}', row['id'])
                    or row['id'] in entry_ids or not isinstance(row['problemText'], str)
                    or not 3 <= len(row['problemText']) <= 4000 or len(found) >= 500):
                raise ValueError('Invalid public source exercise')
            source = row['problemText']
            key = source_key(source)
            if key in found or re.search(r'\[\?\]|@|https?://|Bearer |accessToken|sessionId', source, re.I):
                raise ValueError('Duplicate or unreviewed public source')
            plan = quiz_variants.checked_exact(source)
            expected = row['expectedSteps']
            if plan is None or not isinstance(expected, list) or len(expected) != len(plan.steps):
                raise ValueError('Public source lacks an exact proof or complete reference answers')
            answers = []
            for step, reference in zip(plan.steps, expected, strict=True):
                if (set(reference) != {'answer', 'unit'} or step.kind != 'MATH' or not step.expression
                        or step.workExcerpt or step.unit != reference['unit']
                        or not isinstance(reference['answer'], str) or not 1 <= len(reference['answer']) <= 40):
                    raise ValueError('Invalid public source step or unit')
                answer = lesson.calculate_exact(lesson.expression_at(step, answers))
                if answer != Fraction(reference['answer']):
                    raise ValueError('Public source proof disagrees with the reference answer')
                answers.append(str(answer))
            if plan.finalAnswerStep != len(plan.steps) - 1:
                raise ValueError('Public source must prove the requested final answer')
            found[key] = plan
            entry_ids.add(row['id'])
    return found


def lookup(problem):
    plan = entries().get(source_key(problem))
    return plan.model_copy(deep=True) if plan is not None else None
