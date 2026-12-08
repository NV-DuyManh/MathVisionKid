import asyncio
import base64
import logging
from os import environ
from time import time
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from app.config import settings
from app.integrations.groq import session_routing as routing
from app.integrations.groq.client import GroqError
from app.integrations.groq.key_pool import GroqKeyPool
from app.tutoring import service


def scope():
    alias = base64.b64encode(uuid4().bytes + uuid4().bytes).decode()
    return routing.session_scope(alias, str(int(time()) + 60))


@pytest.fixture
def isolated_redis(monkeypatch):
    monkeypatch.setattr(routing, '_PREFIX', f'test:groq:{uuid4().hex}:')
    if address := environ.get('MATHVISION_TEST_ROUTING_REDIS'):
        monkeypatch.setattr(settings, 'redis_url', address)
    else:
        fake = pytest.importorskip('fakeredis')
        server = fake.FakeServer()
        monkeypatch.setattr(routing, 'redis_client', lambda: fake.FakeAsyncRedis(server=server, decode_responses=True))


@pytest.fixture
def mock_groq(monkeypatch, isolated_redis):
    pool = GroqKeyPool('synthetic-one,synthetic-two')
    monkeypatch.setattr(settings, 'groq_enabled', True)
    monkeypatch.setattr(settings, 'groq_api_keys', 'synthetic-one,synthetic-two')
    monkeypatch.setattr(settings, 'groq_session_routing_enabled', True)
    monkeypatch.setattr(settings, 'groq_key_organizations', 'org-a,org-b')
    monkeypatch.setattr(service, 'get_pool', lambda: pool)
    monkeypatch.setattr(service, '_cloud_slots', asyncio.Semaphore(3))
    return pool


async def choose(session, pool):
    async with routing.redis_client() as redis:
        return await routing.route(redis, session, pool.entries(), routing.organizations(pool.entries()))


async def run_in_session(session, operation):
    token = routing.student_request.set(session)
    try:
        return await operation()
    finally:
        routing.student_request.reset(token)


@pytest.mark.asyncio
async def test_three_sessions_reserve_two_keys_and_keep_assignments_across_workers(mock_groq):
    one, two, overflow = scope(), scope(), scope()
    first, second, third = await asyncio.gather(*(choose(session, mock_groq) for session in (one, two, overflow)))
    assert len({first[0], second[0], third[0]}) == 2
    assert all(primary and backup and primary != backup for primary, backup in (first, second, third))
    other_worker = GroqKeyPool('synthetic-one,synthetic-two')
    assert await choose(one, other_worker) == first
    assert await choose(two, other_worker) == second
    assert await choose(overflow, other_worker) == third
    async with routing.redis_client() as redis:
        keys = await redis.keys(routing._PREFIX + '*')
        assert all('synthetic-' not in key for key in keys)


@pytest.mark.asyncio
@pytest.mark.parametrize(('groups', 'failure', 'expected_calls', 'expected_reason'), [
    ('org-a,org-b', 'AUTH_INVALID', 2, None),
    ('org-a,org-b', 'RATE_LIMIT', 2, None),
    ('org-a,org-a', 'RATE_LIMIT', 1, 'rate_limit'),
    ('org-a,', 'RATE_LIMIT', 1, 'rate_limit'),
    ('', 'RATE_LIMIT', 1, 'rate_limit'),
    ('org-a,org-b', 'TIMEOUT', 1, 'timeout'),
    ('org-a,org-b', 'BAD_REQUEST', 1, 'unavailable'),
])
async def test_routing_fallback_requires_quota_independence_and_never_resends_ambiguous_requests(
        mock_groq, monkeypatch, caplog, groups, failure, expected_calls, expected_reason):
    monkeypatch.setattr(settings, 'groq_key_organizations', groups)
    provider = AsyncMock(side_effect=[GroqError(failure, 'synthetic-private-provider-text', retry_after=120),
                                      {'result': 'valid'}])
    monkeypatch.setattr(service, '_execute_chat_completion', provider)
    caplog.set_level(logging.INFO)
    session = scope()
    generate = lambda: service._generate('prompt', 'synthetic schoolwork')
    if expected_reason:
        with pytest.raises(service.TutorUnavailable) as error:
            await run_in_session(session, generate)
        assert error.value.reason == expected_reason
        if expected_reason == 'rate_limit':
            assert 118 <= error.value.retry_after <= 120
            with pytest.raises(service.TutorUnavailable):
                await run_in_session(session, generate)
    else:
        assert await run_in_session(session, generate) == {'result': 'valid'}
    assert provider.await_count == expected_calls
    if expected_calls == 2:
        assert provider.await_args_list[0].args[1].safe_id != provider.await_args_list[1].args[1].safe_id
    assert not any(secret in caplog.text for secret in
                   ('synthetic-one', 'synthetic-two', 'synthetic-private-provider-text', session.alias))


@pytest.mark.asyncio
async def test_single_key_and_exhausted_pool_keep_cooldown_without_gemini(mock_groq, monkeypatch):
    pool = GroqKeyPool('synthetic-one')
    monkeypatch.setattr(service, 'get_pool', lambda: pool)
    monkeypatch.setattr(settings, 'groq_key_organizations', 'org-a')
    monkeypatch.setattr(settings, 'gemini_enabled', True)
    monkeypatch.setattr(settings, 'gemini_api_keys', 'synthetic-gemini')
    gemini = AsyncMock()
    monkeypatch.setattr(service, '_call_gemini', gemini)
    provider = AsyncMock(side_effect=GroqError('RATE_LIMIT', 'private', retry_after=90))
    monkeypatch.setattr(service, '_execute_chat_completion', provider)
    for session in (scope(), scope()):
        with pytest.raises(service.TutorUnavailable) as failure:
            await run_in_session(session, lambda: service._generate('prompt', 'source', preferred_provider='gemini'))
        assert failure.value.reason == 'rate_limit'
        assert failure.value.retry_after > 87
    assert provider.await_count == 1
    gemini.assert_not_called()


@pytest.mark.asyncio
async def test_student_without_groq_cannot_use_gemini_even_with_explicit_preference(mock_groq, monkeypatch):
    monkeypatch.setattr(settings, 'groq_api_keys', '')
    monkeypatch.setattr(settings, 'gemini_enabled', True)
    monkeypatch.setattr(settings, 'gemini_api_keys', 'synthetic-gemini')
    gemini = AsyncMock()
    monkeypatch.setattr(service, '_call_gemini', gemini)
    with pytest.raises(service.TutorUnavailable) as failure:
        await run_in_session(routing.StudentRequest(), lambda: service._generate('prompt', 'source', only_provider='gemini'))
    assert failure.value.reason == 'configuration'
    gemini.assert_not_called()


def test_expired_or_untrusted_scope_has_no_session_alias():
    alias = scope().alias
    assert not routing.session_scope(alias, str(int(time()) - 1)).alias
    assert not routing.session_scope('raw-user-provided-data', str(int(time()) + 10)).alias

@pytest.mark.asyncio
async def test_internal_tutor_endpoint_uses_verified_context_and_returns_retry_after(mock_groq, monkeypatch):
    from io import BytesIO

    from fastapi import FastAPI
    from httpx import ASGITransport, AsyncClient
    from PIL import Image

    from app.api import tutor

    monkeypatch.setattr(settings, 'internal_api_key', 'synthetic-internal-key')
    scope_value = scope()
    monkeypatch.setattr(settings, 'groq_key_organizations', 'org-a,org-a')
    provider = AsyncMock(side_effect=GroqError('RATE_LIMIT', 'private', retry_after=90))
    monkeypatch.setattr(service, '_execute_chat_completion', provider)
    app = FastAPI()
    app.include_router(tutor.router)
    image = BytesIO()
    Image.new('RGB', (128, 128), 'white').save(image, format='PNG')
    headers = {'Content-Type': 'image/png', 'X-Tutor-Session': scope_value.alias,
               'X-Tutor-Session-Expires': str(scope_value.expires)}
    async with AsyncClient(transport=ASGITransport(app=app), base_url='http://test') as client:
        denied = await client.post('/inspect', content=image.getvalue(), headers=headers)
        assert denied.status_code == 401
        assert provider.await_count == 0
        reply = await client.post('/inspect', content=image.getvalue(),
                                  headers={**headers, 'X-Internal-API-Key': settings.internal_api_key})
    assert reply.status_code == 503
    assert reply.headers['X-Tutor-Failure'] == 'rate_limit'
    assert 88 <= int(reply.headers['Retry-After']) <= 90
    assert provider.await_count == 1
    assert routing.student_request.get() is None
