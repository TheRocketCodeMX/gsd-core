/**
 * Strategy Sources (#150) — where a repository's decisions already are, with or without PROJECT.md.
 *
 * Two answers, both read-only: the GSD strategy files present, and the decision logs, specs and rules files the team
 * already keeps. A log that exists is the source: it is read and linked where it is, never copied or reformatted.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectContext } from './project-context.cjs';
import { execGit } from './shell-command-projection.cjs';
import { splitLines } from './text-lines.cjs';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #150 CommonJS `export =` module
import planningWorkspace = require('./planning-workspace.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #150 CommonJS `export =` module
import contextBackup = require('./context-backup.cjs');

interface StrategyFile { step: string; artifact: string; path: string }
interface DecisionLog { dir: string; count: number; newest: string }
interface StrategySources {
  /** No PROJECT.md: strategies run on their own and nothing records a Strategy Plan. */
  standalone: boolean;
  /** Something to read besides documentation: an empty repository is a new project, not an existing one. */
  has_code: boolean;
  strategies: StrategyFile[];
  decision_logs: DecisionLog[];
  documents: string[];
  rules: string[];
  truncated: boolean;
}

/** Strategy step → artifact tag and the file it writes beside PROJECT.md ('adr' = the newest decision record). */
const STEP_ARTIFACTS: Record<string, { artifact: string; rel: string }> = {
  'model-domain': { artifact: 'DOMAIN-MODEL', rel: 'DOMAIN-MODEL.md' },
  'recommend-architecture': { artifact: 'ADR', rel: 'adr' },
  'testing-strategy': { artifact: 'TEST-STRATEGY', rel: 'TEST-STRATEGY.md' },
  'security-strategy': { artifact: 'SECURITY-STRATEGY', rel: 'SECURITY-STRATEGY.md' },
  'frontend-architecture': { artifact: 'FRONTEND-ARCHITECTURE', rel: 'FRONTEND-ARCHITECTURE.md' },
  'infrastructure-strategy': { artifact: 'INFRA-STRATEGY', rel: 'INFRA-STRATEGY.md' },
  'cicd-strategy': { artifact: 'CICD-STRATEGY', rel: 'CICD-STRATEGY.md' },
  'discover-product': { artifact: 'PRODUCT-BRIEF', rel: 'PRODUCT-BRIEF.md' },
};

const MAX_FILES = 200_000;
const MAX_LISTED = 40;
const VENDORED_RE = /(?:^|\/)(?:node_modules|vendor|third_party|dist|build|target|\.git|\.venv|testdata|fixtures?|__fixtures__)\//i;
/** Translated copies (`docs/ja-JP/…`) repeat the original. */
const TRANSLATION_RE = /(?:^|\/)[a-z]{2}-[A-Z]{2}\//;
const TOOLING_RE = /^\.(?:claude|codex|cursor|agents|gemini|github|windsurf|opencode)\//;
const LOG_DIR_RE = /(?:^|\/)(?:adrs?|decisions?|decision[-_]records?|architecture[-_]decisions?|rfcs?)$/i;
const SPEC_RE = /(?:^|\/)openspec\/(?:specs\/.+|project)\.md$/i;
const DOCUMENT_RE = /(?:^|\/)(?:architecture|arquitectura|security|seguridad|testing|test[-_]strategy|infrastructure|infraestructura|deploy(?:ment)?|despliegue)\.md$/i;
const RULES_RE = /(?:^|\/)(?:CLAUDE|AGENTS)\.md$/;
const CODE_RE = /\.(?:[cm]?[jt]sx?|vue|svelte|py|go|rs|java|kt|kts|swift|cs|fs|rb|php|scala|c|cc|cpp|h|hpp|dart|ex|exs|clj|lua|sql|tf|sh)$/i;

function newestAdr(planningDir: string): string | null {
  const dir = path.join(planningDir, 'adr');
  let files: string[];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort(); } catch { return null; }
  return files.length > 0 ? path.join(dir, files[files.length - 1]) : null;
}

/** The strategy files on disk, in chain order. Existence decides: no plan row is needed. */
function presentStrategies(planningDir: string): StrategyFile[] {
  const out: StrategyFile[] = [];
  for (const [step, { artifact, rel }] of Object.entries(STEP_ARTIFACTS)) {
    const file = rel === 'adr' ? newestAdr(planningDir) : path.join(planningDir, rel);
    if (file && fs.existsSync(file)) out.push({ step, artifact, path: file });
  }
  return out;
}

/** Tracked files plus new ones that are not ignored. Not a Git repository → null, and nothing is guessed. */
function repositoryFiles(root: string): string[] | null {
  const r = execGit(['-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, timeout: 20_000 });
  return r.exitCode === 0 ? splitLines(r.stdout).filter(Boolean) : null;
}

function findSources(ctx: ProjectContext): StrategySources {
  const planning = planningWorkspace.planningDir(ctx, null);
  const all = repositoryFiles(ctx.projectRoot) ?? [];
  const files = all.slice(0, MAX_FILES).filter((f) => !VENDORED_RE.test(f) && !TOOLING_RE.test(f) && !TRANSLATION_RE.test(f) && !f.startsWith('.planning/'));
  const logs = new Map<string, string[]>();
  const documents: string[] = [];
  const rules: string[] = [];
  for (const file of files) {
    if (!/\.(?:md|adoc|rst)$/i.test(file)) continue;
    const dir = path.posix.dirname(file);
    if (RULES_RE.test(file)) rules.push(file);
    else if (LOG_DIR_RE.test(dir)) { if (!/^(?:readme|index|template|_template|0000-template)\./i.test(path.posix.basename(file))) logs.set(dir, [...(logs.get(dir) ?? []), file]); }
    else if (DOCUMENT_RE.test(file) || SPEC_RE.test(file)) documents.push(file);
  }
  const decisionLogs = [...logs.entries()]
    .map(([dir, list]) => ({ dir, count: list.length, newest: [...list].sort()[list.length - 1] }))
    .sort((a, b) => b.count - a.count || (a.dir < b.dir ? -1 : 1));
  return {
    standalone: !fs.existsSync(path.join(planning, 'PROJECT.md')),
    has_code: files.some((f) => CODE_RE.test(f)),
    strategies: presentStrategies(planning),
    decision_logs: decisionLogs.slice(0, MAX_LISTED),
    documents: documents.sort().slice(0, MAX_LISTED),
    rules: rules.sort().slice(0, MAX_LISTED),
    truncated: all.length > MAX_FILES || decisionLogs.length > MAX_LISTED || documents.length > MAX_LISTED || rules.length > MAX_LISTED,
  };
}

interface Exposure { warn: boolean; ignored: boolean; visibility: string }

/** GitHub is asked only when `.planning/` could be committed. An answer nobody could get is "unknown", never "private". */
function planningExposure(ctx: ProjectContext, confirm: (repo: string) => { visibility: string | null } = contextBackup.confirmRemote): Exposure {
  const ignored = execGit(['check-ignore', '-q', '.planning/x'], { cwd: ctx.projectRoot }).exitCode === 0;
  if (ignored) return { warn: false, ignored, visibility: 'not-asked' };
  const visibility = confirm(ctx.projectRoot).visibility ?? 'unknown';
  return { warn: visibility === 'public', ignored, visibility };
}

/** The paths a planner should open, one per line, and nothing when there are none. */
function renderBrief(s: StrategySources, root: string): string {
  const rel = (p: string): string => path.relative(root, p).split(path.sep).join('/');
  return [
    ...s.strategies.map((f) => `- ${rel(f.path)} (${f.artifact})`),
    ...s.decision_logs.map((l) => `- ${l.dir}/ (${l.count} decision records; open the ones whose title matches this task)`),
    ...s.documents.map((d) => `- ${d}`),
  ].join('\n');
}

export = { STEP_ARTIFACTS, findSources, planningExposure, newestAdr, presentStrategies, renderBrief };
