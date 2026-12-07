import assert from 'node:assert/strict';
import test from 'node:test';
import { followUp } from './dependabot-ci.mjs';

const repository = { id: 10, full_name: 'example/repo', owner: { login: 'example' } };
const actor = { login: 'dependabot[bot]' };
const branch = 'dependabot/npm_and_yarn/develop/patches';
const run = {
  id: 51,
  event: 'pull_request',
  path: '.github/workflows/ci.yml',
  actor,
  head_repository: { id: repository.id },
  head_branch: branch,
  head_sha: 'head',
  status: 'completed',
  conclusion: 'success',
  run_attempt: 1,
};
const pr = {
  number: 42,
  node_id: 'PR_id',
  state: 'open',
  user: actor,
  draft: true,
  head: { ref: branch, sha: run.head_sha, repo: { id: repository.id } },
  base: { ref: 'develop', sha: 'base', repo: { id: repository.id } },
};
const gate = { name: 'Quality gate', conclusion: 'success' };

function fixture({
  eventRun = run,
  runs = [run],
  pulls = [pr],
  current = pulls[0],
  currentRun = runs[0],
  jobs = [gate],
  compare = 'ahead',
} = {}) {
  const writes = [];
  const api = async (path, body) => {
    if (body) {
      writes.push({ path, body });
      return;
    }
    if (path.includes('/pulls?')) return pulls;
    if (path.endsWith('/pulls/42')) return current;
    if (path.includes('/workflows/ci.yml/runs?')) return { workflow_runs: runs };
    if (path.includes('/jobs?')) return { jobs };
    if (path.includes('/compare/')) return { status: compare };
    if (path.endsWith('/runs/51')) return currentRun;
    throw new Error(`Unexpected API request: ${path}`);
  };
  return { writes, result: followUp({ repository, workflow_run: eventRun }, api) };
}

test('only the newest successful Quality gate for the current up-to-date Dependabot head makes it ready', async () => {
  const options = fixture();
  assert.match(await options.result, /ready for review/);
  assert.equal(options.writes.length, 1);
  assert.match(options.writes[0].body.query, /markPullRequestReadyForReview/);
  assert.deepEqual(options.writes[0].body.variables, { id: pr.node_id });

  for (const input of [
    { jobs: [] },
    { compare: 'diverged' },
    { runs: [{ ...run, head_sha: 'old' }] },
    { runs: [run, { ...run, id: 52, status: 'in_progress' }] },
    { current: { ...pr, head: { ...pr.head, sha: 'moved' } } },
    { current: { ...pr, base: { ...pr.base, sha: 'moved' } } },
    { eventRun: { ...run, head_repository: { id: 99 } } },
    { pulls: [{ ...pr, user: { login: 'someone' } }] },
  ]) {
    const ignored = fixture(input);
    await ignored.result;
    assert.deepEqual(ignored.writes, []);
  }
});

test('reconciles CI for a bot-authored PR when a maintainer updated its branch', async () => {
  const maintainerRun = { ...run, actor: { login: 'maintainer' } };
  const options = fixture({ eventRun: maintainerRun, runs: [maintainerRun] });
  assert.match(await options.result, /ready for review/);
  assert.match(options.writes[0].body.query, /markPullRequestReadyForReview/);
});

test('pending and failed CI put bot PRs in draft, including reproducible install failures', async () => {
  for (const candidate of [{ ...run, status: 'in_progress' }, { ...run, conclusion: 'failure' }]) {
    const options = fixture({
      runs: [candidate],
      pulls: [{ ...pr, draft: false }],
      jobs: [{ name: 'npm lockfile and Expo compatibility', conclusion: 'failure' }],
    });
    assert.match(await options.result, /draft/);
    assert.equal(options.writes.length, 1);
    assert.match(options.writes[0].body.query, /convertPullRequestToDraft/);
  }
});

test('startup failure retries once and mixed deterministic failures stay red', async () => {
  const startup = { ...run, conclusion: 'startup_failure' };
  const failure = { ...run, conclusion: 'failure' };
  const failedJob = { name: 'Web checks', conclusion: 'startup_failure' };
  for (const [candidate, jobs, endpoint] of [
    [startup, [], 'rerun'],
    [failure, [failedJob, { ...gate, conclusion: 'failure' }], 'rerun-failed-jobs'],
  ]) {
    const options = fixture({ runs: [candidate], jobs });
    assert.match(await options.result, /retried CI run/);
    assert.deepEqual(options.writes, [{ path: `/repos/example/repo/actions/runs/51/${endpoint}`, body: {} }]);
  }
  for (const input of [
    { runs: [{ ...startup, run_attempt: 2 }] },
    { runs: [{ ...run, conclusion: 'cancelled' }] },
    { runs: [failure], jobs: [failedJob, { name: 'Student checks', conclusion: 'timed_out' }] },
    { runs: [startup], currentRun: { ...startup, status: 'queued', run_attempt: 2 } },
  ]) {
    const options = fixture(input);
    await options.result;
    assert.deepEqual(options.writes, []);
  }
});
