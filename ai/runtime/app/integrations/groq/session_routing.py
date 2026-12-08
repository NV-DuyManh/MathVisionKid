"""Keep only opaque aliases and provider availability in the shared router."""
import asyncio
from contextvars import ContextVar
from dataclasses import dataclass, field
from hashlib import sha256
import json
import re
import time

from redis.asyncio import Redis

from app.config import settings


_PREFIX = 'mvk:tutor:groq:'
_ASSIGN = """
local existing = redis.call('GET', KEYS[1])
if existing then return existing end
local now = tonumber(ARGV[1])
local expires = tonumber(ARGV[2])
if expires <= now then return '' end
local primary, minimum = nil, nil
for i = 6, #ARGV do
    local key = ARGV[4] .. 'leases:' .. ARGV[i]
    redis.call('ZREMRANGEBYSCORE', key, '-inf', now)
    local count = redis.call('ZCARD', key)
    if not minimum or count < minimum then primary, minimum = ARGV[i], count end
end
if not primary then return '' end
local backup = ''
local orgs = cjson.decode(ARGV[5])
for i = 6, #ARGV do
    local candidate = ARGV[i]
    if candidate ~= primary then
        if backup == '' then backup = candidate end
        local primaryOrg = orgs[primary]
        local candidateOrg = orgs[candidate]
        if primaryOrg and candidateOrg and primaryOrg ~= candidateOrg then
            backup = candidate
            break
        end
    end
end
local route = primary .. ':' .. backup
local lease = ARGV[4] .. 'leases:' .. primary
redis.call('ZADD', lease, expires, ARGV[3])
redis.call('EXPIRE', lease, 604801)
redis.call('SET', KEYS[1], route, 'EXAT', expires)
return route
"""


@dataclass
class StudentRequest:
    alias: str = ''
    expires: int = 0
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


student_request: ContextVar[StudentRequest | None] = ContextVar('student_request', default=None)


def session_scope(alias: str, expires: str) -> StudentRequest:
    now = int(time.time())
    if re.fullmatch(r'[A-Za-z0-9+/]{43}=', alias) and re.fullmatch(r'[0-9]{1,10}', expires):
        deadline = int(expires)
        if now < deadline <= now + 604800:
            return StudentRequest(alias, deadline)
    return StudentRequest()


def organizations(entries) -> dict[str, str]:
    raw = settings.groq_key_organizations.split(',')
    if len(raw) != len(entries):
        return {}
    return {entry.safe_id: org.strip() for entry, org in zip(entries, raw)
            if re.fullmatch(r'[a-zA-Z0-9_-]{1,64}', org.strip())}


def independent(organizations_by_key, primary, backup):
    first = organizations_by_key.get(primary.safe_id)
    second = organizations_by_key.get(backup.safe_id)
    return bool(first and second and first != second)


def redis_client():
    return Redis.from_url(settings.redis_url, decode_responses=True,
                          socket_connect_timeout=0.25, socket_timeout=0.4)


async def route(redis, scope, entries, organizations_by_key):
    now = int(time.time())
    # Config namespaces can coexist during a rolling change, without alias collisions.
    config = sha256(repr([(entry.safe_id, organizations_by_key.get(entry.safe_id)) for entry in entries]).encode()).hexdigest()[:16]
    prefix = _PREFIX + config + ':'
    prior = await redis.get(prefix + 'session:' + scope.alias)
    if prior:
        return prior.split(':', 1)
    eligible = []
    for entry in entries:
        if not await unavailable(redis, entry, organizations_by_key):
            eligible.append(entry.safe_id)
    if not eligible:
        return []
    assigned = await redis.eval(_ASSIGN, 1, prefix + 'session:' + scope.alias,
                                now, scope.expires, scope.alias, prefix, json.dumps(organizations_by_key), *eligible)
    return assigned.split(':', 1) if assigned else []


async def unavailable(redis, entry, organizations_by_key):
    if await redis.exists(_PREFIX + 'auth:' + entry.safe_id):
        return 'configuration', 0
    group = organizations_by_key.get(entry.safe_id)
    # Unknown keys cannot be proven independent of any known quota.
    keys = [_PREFIX + 'quota:unknown', _PREFIX + ('quota:org:' + group if group else 'quota:any')]
    async with redis.pipeline(transaction=False) as pipe:
        for key in keys:
            pipe.pttl(key)
        delay = max(await pipe.execute()) / 1000
    return ('rate_limit', delay) if delay > 0 else None


async def mark_unavailable(redis, entry, organizations_by_key, category, delay):
    if category == 'configuration':
        await redis.set(_PREFIX + 'auth:' + entry.safe_id, '1', ex=max(1, settings.groq_auth_disable_seconds))
    elif category == 'rate_limit':
        org = organizations_by_key.get(entry.safe_id)
        group = 'org:' + org if org else 'unknown'
        delay_ms = max(1, int(delay * 1000 + 0.999))
        # A later short response must never shorten a previously announced cooldown.
        await redis.eval("""
            for _, key in ipairs(KEYS) do
                if redis.call('PTTL', key) < tonumber(ARGV[1]) then
                    redis.call('PSETEX', key, ARGV[1], '1')
                end
            end
        """, 2, _PREFIX + 'quota:' + group, _PREFIX + 'quota:any', delay_ms)
