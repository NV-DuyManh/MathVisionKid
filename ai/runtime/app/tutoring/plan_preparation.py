"""Private, bounded preparation while the pupil reviews a transcription."""
import asyncio
from collections import OrderedDict
import time
from weakref import WeakKeyDictionary

from pydantic import Field, model_validator

from app.tutoring.service import TutorModel, TutorUnavailable
from app.tutoring import lesson


class SourceDraft(TutorModel):
    owner: str = Field(min_length=1, max_length=200)
    problemText: str = Field(min_length=3, max_length=4000)
    workText: str = Field(default='', max_length=6000)

    @model_validator(mode='after')
    def readable(self):
        if '[?]' in self.problemText or '[?]' in self.workText:
            raise ValueError('Clarify the source before preparation')
        lesson.safe_public(self.problemText)
        return self


_jobs: OrderedDict[tuple, tuple] = OrderedDict()
_retry_at: WeakKeyDictionary = WeakKeyDictionary()


def source_key(request):
    return request.owner, request.problemText, request.workText


def cancel_source(request):
    key = source_key(request)
    entry = _jobs.get(key)
    if entry is not None and not entry[1].done():
        _jobs.pop(key)
        entry[1].cancel()


def prune():
    for key, (expires, task) in list(_jobs.items()):
        if expires <= time.monotonic() and task.done():
            _jobs.pop(key)


def launch(request):
    task = asyncio.create_task(lesson.checked_plan(request))
    # Observe failures without exposing a draft, answer, or raw provider error.
    def remember_failure(done):
        if not done.cancelled() and isinstance(error := done.exception(), TutorUnavailable) and error.retry_after:
            _retry_at[done] = time.monotonic() + error.retry_after

    task.add_done_callback(remember_failure)
    _jobs[source_key(request)] = time.monotonic() + 300, task
    return task


async def prepare(request: SourceDraft):
    from app.tutoring.source_clarification import source_issue
    if source_issue(request.problemText):
        return {'phase': 'unavailable'}
    prune()
    key = source_key(request)
    if key in _jobs:
        task = _jobs[key][1]
        phase = 'preparing' if not task.done() else 'unavailable' if task.cancelled() or task.exception() else 'ready'
        return {'phase': phase}
    if sum(not task.done() for _, task in _jobs.values()) >= 2 or any(
            item[0] == request.owner and not task.done() for item, (_, task) in _jobs.items()):
        return {'phase': 'busy'}
    if len(_jobs) >= 16:
        oldest = next((item for item, (_, task) in _jobs.items() if task.done()), None)
        if oldest is None:
            return {'phase': 'busy'}
        _jobs.pop(oldest)
    launch(request)
    return {'phase': 'preparing'}


async def prepared_plan(request, *, start_missing=False):
    prune()
    key = source_key(request)
    entry = _jobs.get(key)
    if entry is None and start_missing:
        # Completed work reviews may never open a guided lesson. Use the same
        # bounded, owner-specific job instead of waiting for a job nobody starts.
        await prepare(SourceDraft(owner=request.owner, problemText=request.problemText, workText=request.workText))
        entry = _jobs.get(key)
    if entry is None:
        return None
    task = entry[1]
    if task.done() and not task.cancelled() and (error := task.exception()):
        if isinstance(error, TutorUnavailable) and error.retry_after:
            retry_at = _retry_at.setdefault(task, time.monotonic() + error.retry_after)
            remaining = retry_at - time.monotonic()
            if remaining > 0:
                raise TutorUnavailable(error.reason, retry_after=remaining)
        task = launch(request)
    elif task.cancelled():
        task = launch(request)
    plan = await asyncio.shield(task)
    return plan.model_copy(deep=True)
