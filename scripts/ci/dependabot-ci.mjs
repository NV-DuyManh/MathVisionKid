import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const bot = 'dependabot[bot]';
const qualityGate = 'Quality gate';

function isBotRun(run, repository, branch) {
  return run.event === 'pull_request' &&
    run.path === '.github/workflows/ci.yml' &&
    run.actor?.login === bot &&
    run.head_branch === branch &&
    run.head_repository?.id === repository.id;
}

function isBotPR(pr, repository, branch) {
  return pr.state === 'open' && pr.user?.login === bot &&
    pr.head.ref === branch && pr.head.repo?.id === repository.id &&
    pr.base.ref === 'develop' && pr.base.repo?.id === repository.id;
}

export async function followUp({ repository, workflow_run: eventRun }, api) {
  const branch = eventRun.head_branch;
  if (!branch?.startsWith('dependabot/') || !isBotRun(eventRun, repository, branch)) return 'ignored';

  const repo = `/repos/${repository.full_name}`;
  const pulls = new URLSearchParams({ state: 'open', head: `${repository.owner.login}:${branch}`, base: 'develop' });
  const [pr, ...others] = (await api(`${repo}/pulls?${pulls}`)).filter(item => isBotPR(item, repository, branch));
  if (!pr || others.length) return 'ignored';

  // A label or a new push can supersede the event that queued this job.
  // Reconcile the newest run for the current PR revision.
  const query = new URLSearchParams({ event: 'pull_request', branch, head_sha: pr.head.sha, per_page: '100' });
  const { workflow_runs: runs } = await api(`${repo}/actions/workflows/ci.yml/runs?${query}`);
  const run = runs
    .filter(item => item.head_sha === pr.head.sha && isBotRun(item, repository, branch))
    .sort((a, b) => b.id - a.id)[0];
  const runPath = `${repo}/actions/runs/${run?.id}`;

  let ready = false;
  let rerun;
  if (run?.status === 'completed') {
    if (run.conclusion === 'startup_failure' && run.run_attempt === 1) {
      rerun = 'rerun';
    } else if (run.conclusion === 'success' || (run.conclusion === 'failure' && run.run_attempt === 1)) {
      const { jobs } = await api(`${runPath}/attempts/${run.run_attempt}/jobs?per_page=100`);
      if (run.conclusion === 'success' && jobs.some(job => job.name === qualityGate && job.conclusion === 'success')) {
        const comparison = await api(`${repo}/compare/${pr.base.sha}...${pr.head.sha}?per_page=1`);
        ready = ['ahead', 'identical'].includes(comparison.status);
      } else if (run.conclusion === 'failure' && jobs.some(job => job.conclusion === 'startup_failure') &&
          !jobs.some(job => job.name !== qualityGate && ['failure', 'timed_out'].includes(job.conclusion))) {
        rerun = 'rerun-failed-jobs';
      }
    }
  }

  const current = await api(`${repo}/pulls/${pr.number}`);
  if (!isBotPR(current, repository, branch) || current.head.sha !== pr.head.sha || current.base.sha !== pr.base.sha) {
    return 'revision changed';
  }

  const shouldBeDraft = !ready;
  if (current.draft !== shouldBeDraft) {
    const mutation = ready ? 'markPullRequestReadyForReview' : 'convertPullRequestToDraft';
    await api('/graphql', {
      query: `mutation($id: ID!) { ${mutation}(input: {pullRequestId: $id}) { pullRequest { isDraft } } }`,
      variables: { id: current.node_id },
    });
  }

  if (rerun) {
    const currentRun = await api(runPath);
    if (currentRun.status === 'completed' && currentRun.run_attempt === 1 && currentRun.conclusion === run.conclusion) {
      await api(`${runPath}/${rerun}`, {});
      return `#${pr.number}: retried CI run ${run.id} after a runner startup failure`;
    }
  }
  return `#${pr.number}: ${ready ? 'ready for review' : 'draft pending green CI'}`;
}

async function githubAPI(path, body) {
  const response = await fetch(new URL(path, process.env.GITHUB_API_URL), {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status} for ${path}`);
  if (response.status === 204 || response.status === 201) return;
  const result = await response.json();
  if (result.errors?.length) throw new Error(result.errors.map(error => error.message).join('; '));
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  console.log(await followUp(event, githubAPI));
}
