import asyncio
import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.api import tutor


@pytest.mark.parametrize('request_id,expected', [
    ('req_32abc-123', 'req_32abc-123'),
    ('invalid\nprivate material', 'none'),
    ('a' * 101, 'none'),
    ('', 'none'),
])
def test_inspect_logs_only_valid_request_ids(monkeypatch, caplog, request_id, expected):
    monkeypatch.setattr(tutor, 'image_body', AsyncMock(return_value=b'private image data'))
    response = SimpleNamespace(kind='WORK', problemText='never log pupil text')
    monkeypatch.setattr(tutor, 'inspect_notebook', AsyncMock(return_value=response))
    request = SimpleNamespace(headers={'X-Request-ID': request_id})
    with caplog.at_level(logging.INFO, logger=tutor.logger.name):
        assert asyncio.run(tutor.inspect_endpoint(request)) is response
    assert f'request={expected} kind=WORK elapsed_ms=' in caplog.text
    assert 'private material' not in caplog.text
    assert 'private image data' not in caplog.text
    assert 'never log pupil text' not in caplog.text


def test_inspect_bad_image_trace_does_not_echo_input_error(monkeypatch, caplog):
    monkeypatch.setattr(tutor, 'image_body', AsyncMock(side_effect=ValueError('private image error')))
    request = SimpleNamespace(headers={'X-Request-ID': 'req_invalid_image'})
    with caplog.at_level(logging.INFO, logger=tutor.logger.name):
        with pytest.raises(HTTPException) as failure:
            asyncio.run(tutor.inspect_endpoint(request))
    assert failure.value.status_code == 400
    assert 'request=req_invalid_image category=invalid_image elapsed_ms=' in caplog.text
    assert 'private image error' not in caplog.text


def test_inspect_timeout_trace_preserves_retry_after(monkeypatch, caplog):
    monkeypatch.setattr(tutor, 'image_body', AsyncMock(return_value=b'private image data'))
    monkeypatch.setattr(tutor, 'inspect_notebook', AsyncMock(
        side_effect=tutor.TutorUnavailable('timeout', retry_after=2.1)))
    request = SimpleNamespace(headers={'X-Request-ID': 'req_timeout'})
    with caplog.at_level(logging.INFO, logger=tutor.logger.name):
        with pytest.raises(HTTPException) as failure:
            asyncio.run(tutor.inspect_endpoint(request))
    assert failure.value.status_code == 503
    assert failure.value.headers == {'Retry-After': '3', 'X-Tutor-Failure': 'timeout'}
    assert 'request=req_timeout category=timeout elapsed_ms=' in caplog.text
    assert 'private image data' not in caplog.text
