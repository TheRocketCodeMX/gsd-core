/**
 * CI Health (#155) — what really happens between a change and the main branch, measured from GitHub's own records.
 *
 * Three questions that look alike and have different answers: is there a gate (what was the state of the checks at the
 * moment of each merge), where do the minutes go (per step), and how many runs repeat the same change. Read-only.
 * The analysis is pure and tested on recorded shapes; only `collect` talks to GitHub.
 */

import type { ProjectContext } from './project-context.cjs';
import { execTool } from './shell-command-projection.cjs';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #155 CommonJS `export =` module
import contextBackup = require('./context-backup.cjs');

interface Check { name: string; startedAt: string | null; completedAt: string | null; conclusion: string | null }
interface PullRequest { number: number; createdAt: string; mergedAt: string; checks: Check[] }
interface Run { id: number; name: string; branch: string; commit: string }
interface Step { name: string; seconds: number }
interface Job { run: number; seconds: number; steps: Step[] }
interface Collected { repository: string; pulls: PullRequest[]; runs: Run[]; jobs: Job[]; sampledChanges: number; mainRuns: Array<{ name: string; conclusion: string }> }

interface CiHealth {
  repository: string;
  window: { from: string | null; to: string | null; days: number | null };
  gate: { merged: number; green: number; still_running: number; red: number; no_checks: number; median_life_minutes: number | null; unfinished_or_red: Array<{ check: string; times: number }> };
  main: { runs: number; red: number; longest_red_streak: number; workflow: string | null };
  repeats: { runs: number; repeated: number; percent: number | null };
  minutes: { sampled_changes: number; jobs: number; billed: number; ran: number; lost_to_rounding: number; per_change: number | null; steps: Array<{ name: string; minutes: number; percent: number }> };
  reading: string[];
  not_measured: string[];
}

const BAD = new Set(['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE']);
const pct = (part: number, whole: number): number | null => (whole > 0 ? Math.round((100 * part) / whole) : null);
const round1 = (n: number): number => Math.round(n * 10) / 10;

type GateState = 'green' | 'still_running' | 'red' | 'no_checks';

/** The checks as they stood at the merge. One that started later says nothing about that decision. */
function gateState(pr: PullRequest): { state: GateState; checks: string[] } {
  const merged = Date.parse(pr.mergedAt);
  const known = pr.checks.filter((c) => c.startedAt !== null && Date.parse(c.startedAt) <= merged);
  if (known.length === 0) return { state: 'no_checks', checks: [] };
  const done = (c: Check): boolean => c.completedAt !== null && Date.parse(c.completedAt) <= merged;
  // A rerun replaces the earlier result of the same check: only the newest one counts.
  const newest = new Map<string, Check>();
  for (const c of known) { const old = newest.get(c.name); if (!old || Date.parse(c.startedAt as string) >= Date.parse(old.startedAt as string)) newest.set(c.name, c); }
  const last = [...newest.values()];
  const red = last.filter((c) => done(c) && BAD.has(c.conclusion ?? '')).map((c) => c.name);
  if (red.length > 0) return { state: 'red', checks: red };
  const running = last.filter((c) => !done(c)).map((c) => c.name);
  return { state: running.length > 0 ? 'still_running' : 'green', checks: running };
}

function analyse(data: Collected): CiHealth {
  const gate = { merged: data.pulls.length, green: 0, still_running: 0, red: 0, no_checks: 0, median_life_minutes: null as number | null, unfinished_or_red: [] as Array<{ check: string; times: number }> };
  const names = new Map<string, number>();
  for (const pr of data.pulls) { const g = gateState(pr); gate[g.state] += 1; for (const n of g.checks) names.set(n, (names.get(n) ?? 0) + 1); }
  gate.unfinished_or_red = [...names].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([check, times]) => ({ check, times }));
  const lives = data.pulls.map((p) => (Date.parse(p.mergedAt) - Date.parse(p.createdAt)) / 60_000).sort((a, b) => a - b);
  if (lives.length > 0) gate.median_life_minutes = Math.round(lives[Math.floor(lives.length / 2)]);

  // Per workflow: a red deploy between two green test runs is not a broken test streak, nor the other way round.
  const isRed = (r: { conclusion: string }): boolean => BAD.has(r.conclusion.toUpperCase());
  const main = { runs: data.mainRuns.length, red: data.mainRuns.filter(isRed).length, longest_red_streak: 0, workflow: null as string | null };
  for (const name of new Set(data.mainRuns.map((r) => r.name))) {
    let streak = 0;
    for (const r of data.mainRuns.filter((x) => x.name === name)) { streak = isRed(r) ? streak + 1 : 0; if (streak > main.longest_red_streak) { main.longest_red_streak = streak; main.workflow = name; } }
  }

  const repeated = data.runs.length - new Set(data.runs.map((r) => `${r.branch}\0${r.name}`)).size;
  const billed = data.jobs.reduce((n, j) => n + Math.max(1, Math.ceil(j.seconds / 60)), 0);
  const ran = data.jobs.reduce((n, j) => n + j.seconds, 0) / 60;
  const perStep = new Map<string, number>();
  for (const s of data.jobs.flatMap((j) => j.steps)) perStep.set(s.name, (perStep.get(s.name) ?? 0) + s.seconds);
  const total = [...perStep.values()].reduce((a, b) => a + b, 0);
  const steps = [...perStep].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, sec]) => ({ name, minutes: round1(sec / 60), percent: pct(sec, total) ?? 0 }));

  const mergedAt = data.pulls.map((p) => Date.parse(p.mergedAt)).sort((a, b) => a - b);
  const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
  const window = mergedAt.length === 0 ? { from: null, to: null, days: null }
    : { from: day(mergedAt[0]), to: day(mergedAt[mergedAt.length - 1]), days: round1((mergedAt[mergedAt.length - 1] - mergedAt[0]) / 86_400_000) };

  const reading: string[] = [];
  if (window.days !== null && window.days < 7 && data.pulls.length >= 20) reading.push(`These ${data.pulls.length} changes cover only ${window.days} days (${window.from} to ${window.to}): an emergency week gives another picture. Compare with a normal one before deciding.`);
  const open = gate.still_running + gate.red;
  if ((pct(open, gate.merged) ?? 0) >= 10) reading.push(`No gate: ${open} of ${gate.merged} changes were merged while checks were running or red. Most often: ${gate.unfinished_or_red.slice(0, 2).map((c) => `"${c.check}" (${c.times})`).join(', ')}. If one of those matters, make it required: more tests will not help before that.`);
  if (gate.no_checks > 0) reading.push(`${gate.no_checks} of ${gate.merged} changes were merged without any check.`);
  if (main.longest_red_streak >= 3) reading.push(`"${main.workflow}" was red on the main branch ${main.longest_red_streak} times in a row: a red that nobody fixes is one that nobody reads.`);
  if ((pct(repeated, data.runs.length) ?? 0) >= 25) reading.push(`${pct(repeated, data.runs.length)}% of the runs repeat a change that had already run: push once, or run the full suite only when the change is ready.`);
  if (steps.length > 0 && steps[0].percent >= 40) reading.push(`One step takes ${steps[0].percent}% of the time: "${steps[0].name}". Look there first; tuning the rest moves little.`);
  if (billed > 0 && (pct(billed - ran, billed) ?? 0) >= 25) reading.push(`${pct(billed - ran, billed)}% of the billed minutes are rounding: many short jobs. Join them.`);
  if (gate.median_life_minutes !== null && gate.median_life_minutes < 15) reading.push(`Half of the changes live less than ${Math.max(1, gate.median_life_minutes)} minutes: a review that waits for a quiet moment arrives after the merge.`);
  return {
    repository: data.repository, window, gate, main,
    repeats: { runs: data.runs.length, repeated, percent: pct(repeated, data.runs.length) },
    minutes: { sampled_changes: data.sampledChanges, jobs: data.jobs.length, billed, ran: round1(ran), lost_to_rounding: round1(Math.max(0, billed - ran)), per_change: data.sampledChanges > 0 ? round1(billed / data.sampledChanges) : null, steps },
    reading,
    not_measured: ['which checks are required (the names above tell you whether it matters)', 'the real bill (runner size, included minutes and other repositories change it)', 'whether the tests check anything', 'runs outside GitHub Actions'],
  };
}

function gh<T>(args: string[]): T {
  const r = execTool('gh', ['api', ...args], { timeout: 60_000 });
  if (r.exitCode !== 0) throw new Error('GitHub did not answer: is `gh` installed, signed in, and able to see this repository?');
  return JSON.parse(r.stdout) as T;
}

const PULLS = `query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){defaultBranchRef{name} pullRequests(first:10,after:$after,states:MERGED,orderBy:{field:UPDATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{number createdAt mergedAt baseRefName commits(last:1){nodes{commit{checkSuites(first:15){nodes{checkRuns(first:50){nodes{name conclusion startedAt completedAt}}}}}}}}}}}`;

interface PullPage { data: { repository: { defaultBranchRef: { name: string } | null; pullRequests: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Array<{ number: number; createdAt: string; mergedAt: string; commits: { nodes: Array<{ commit: { checkSuites: { nodes: Array<{ checkRuns: { nodes: Check[] } }> } } }> } }> } } } }
interface RunPage { workflow_runs: Array<{ id: number; name: string; head_branch: string; conclusion: string | null; status: string; head_sha: string }> }
interface JobPage { jobs: Array<{ conclusion: string | null; started_at: string | null; completed_at: string | null; steps?: Array<{ name: string; started_at: string | null; completed_at: string | null }> }> }

// GitHub's full records run to megabytes; only these fields are asked for.
const RUN_FIELDS = ['--jq', '{workflow_runs:[.workflow_runs[]|{id,name,head_branch,head_sha,conclusion,status}]}'];
const JOB_FIELDS = ['--jq', '{jobs:[.jobs[]|{conclusion,started_at,completed_at,steps:[.steps[]?|{name,started_at,completed_at}]}]}'];

const seconds = (a: string | null, b: string | null): number => (a && b ? Math.max(0, (Date.parse(b) - Date.parse(a)) / 1000) : 0);

function collect(slug: string, pulls = 60, sample = 6): Collected {
  const [owner, name] = slug.split('/');
  const out: Collected = { repository: slug, pulls: [], runs: [], jobs: [], sampledChanges: 0, mainRuns: [] };
  let after: string | null = null;
  let branch = 'main';
  while (out.pulls.length < pulls) {
    const page: PullPage = gh<PullPage>(['graphql', '-f', `query=${PULLS}`, '-f', `owner=${owner}`, '-f', `name=${name}`, ...(after ? ['-f', `after=${after}`] : [])]);
    const repo = page.data.repository;
    branch = repo.defaultBranchRef?.name ?? branch;
    for (const p of repo.pullRequests.nodes) out.pulls.push({ number: p.number, createdAt: p.createdAt, mergedAt: p.mergedAt, checks: p.commits.nodes.flatMap((c) => c.commit.checkSuites.nodes.flatMap((s) => s.checkRuns.nodes)) });
    after = repo.pullRequests.pageInfo.endCursor;
    if (!repo.pullRequests.pageInfo.hasNextPage || !after) break;
  }
  out.pulls = out.pulls.slice(0, pulls);
  const recent = gh<RunPage>([`repos/${slug}/actions/runs?event=pull_request&per_page=100`, ...RUN_FIELDS]).workflow_runs;
  out.runs = recent.map((r) => ({ id: r.id, name: r.name, branch: r.head_branch, commit: r.head_sha }));
  out.mainRuns = gh<RunPage>([`repos/${slug}/actions/runs?event=push&branch=${encodeURIComponent(branch)}&status=completed&per_page=60`, ...RUN_FIELDS]).workflow_runs.map((r) => ({ name: r.name, conclusion: r.conclusion ?? '' }));
  // Whole changes (every workflow of one commit), spread over the list so that one busy afternoon does not decide the answer.
  const usable = recent.filter((r) => r.status === 'completed' && ['success', 'failure'].includes(r.conclusion ?? ''));
  const commits = [...new Set(usable.map((r) => r.head_sha))];
  const every = Math.max(1, Math.floor(commits.length / sample));
  for (const sha of commits.filter((_, i) => i % every === 0).slice(0, sample)) {
    out.sampledChanges += 1;
    for (const r of usable.filter((x) => x.head_sha === sha).slice(0, 12)) {
      for (const j of gh<JobPage>([`repos/${slug}/actions/runs/${r.id}/jobs?per_page=100`, ...JOB_FIELDS]).jobs) {
        if (j.conclusion === 'skipped' || !j.completed_at) continue;
        out.jobs.push({ run: r.id, seconds: seconds(j.started_at, j.completed_at), steps: (j.steps ?? []).map((s) => ({ name: s.name, seconds: seconds(s.started_at, s.completed_at) })) });
      }
    }
  }
  return out;
}

function ciHealth(ctx: ProjectContext, slug?: string): CiHealth {
  const target = slug ?? contextBackup.fetchSlug(ctx.projectRoot);
  if (!target || !/^[\w.-]+\/[\w.-]+$/.test(target)) throw new Error('no github.com repository found here: name it as owner/name');
  return analyse(collect(target));
}

export = { analyse, ciHealth, gateState };
