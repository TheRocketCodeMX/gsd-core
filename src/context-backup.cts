/**
 * Context Setup and Backup (#143) — where a project's agent memory is copied, and the refusals that protect it.
 *
 * The choices live beside Claude Code's transcripts for the project (`<config>/projects/<slug>/gsd-context.json`): never
 * in the project's repository, never in the notes. The context hook reads the same file, so reminders work without
 * `.planning/`.
 *
 * Refusals are code, not advice. Nothing is copied when a file may hold a secret or cannot be scanned, or when the source
 * is missing or empty. Nothing is pushed unless GitHub confirms that the remote is private. A secret is never printed.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ProjectContext } from './project-context.cjs';
import { execGit, execTool, platformWriteSync, posixNormalize, resolveGsdToolsPath, shellSingleQuote } from './shell-command-projection.cjs';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #143 CommonJS `export =` module
import contextHealthModule = require('./context-health.cjs');

const { SECRET_RE, defaultMemoryDir, expandHome, resolveMemoryDir } = contextHealthModule;

/** `existing`: a backup the user already runs. GSD only reads its status file, when there is one. */
type BackupChoice = 'none' | 'local' | 'private-repo' | 'existing';
interface Setup {
  version: 1;
  decided: string;
  reminders: boolean;
  backup: { choice: BackupChoice; repo?: string; name?: string; account?: string; status_file?: string };
}
interface Result { status: string; ok: boolean; detail: string; files?: string[] }
interface Opts { home?: string; now?: number; confirm?: (repo: string, account?: string) => { visibility: string | null; detail?: string } }

const CHOICES: readonly string[] = ['none', 'local', 'private-repo', 'existing'];
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_FILES = 2000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const GIT_TIMEOUT_MS = 60_000;
const LOCK_STALE_MS = 10 * 60_000;

const rootOf = (ctx: ProjectContext): string => ctx.repoRoot || ctx.projectRoot;

function setupFile(ctx: ProjectContext, home: string): string {
  return path.join(path.dirname(defaultMemoryDir(rootOf(ctx), home)), 'gsd-context.json');
}

/** null when nothing was decided yet. A damaged file throws: guessing could send notes somewhere the user refused. */
function readSetup(ctx: ProjectContext, home: string = os.homedir()): Setup | null {
  const file = setupFile(ctx, home);
  if (!fs.existsSync(file)) return null;
  let value: Setup | null = null;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')) as Setup; } catch { /* reported below */ }
  if (!value || value.version !== 1 || !CHOICES.includes(value.backup?.choice)) throw new Error(`${file} is damaged; run the setup again`);
  return value;
}

/** Every regular file under dir, POSIX-relative. A symlink or special file is refused: it could pull in anything. */
function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (rel: string): void => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (e.name === '.git') continue;
      const r = path.join(rel, e.name);
      if (e.isDirectory()) walk(r);
      else if (e.isFile()) out.push(posixNormalize(r));
      else throw new Error(`${posixNormalize(r)} is a link or special file`);
      if (out.length > MAX_FILES) throw new Error(`more than ${MAX_FILES} files`);
    }
  };
  walk('');
  return out.sort();
}

const digest = (data: Buffer): string => crypto.createHash('sha256').update(data).digest('hex');

/** Read once and scan those same bytes, so what is copied is what was scanned. */
function readScanned(dir: string): { files: Map<string, Buffer>; suspicious: string[] } {
  const files = new Map<string, Buffer>();
  const suspicious: string[] = [];
  for (const rel of listFiles(dir)) {
    const full = path.join(dir, rel);
    if (fs.statSync(full).size > MAX_FILE_BYTES) throw new Error(`${rel} is too large to scan`);
    const data = fs.readFileSync(full);
    // Both readings: UTF-8 text, and the same bytes with NULs dropped, so UTF-16 text does not hide a key.
    if (SECRET_RE.test(data.toString('utf8')) || SECRET_RE.test(data.toString('latin1').replaceAll('\0', '')) || SECRET_RE.test(rel)) suspicious.push(rel);
    files.set(rel, data);
  }
  return { files, suspicious };
}

function writeMirror(files: Map<string, Buffer>, target: string): void {
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  if (fs.lstatSync(target).isSymbolicLink()) throw new Error('the backup folder is a link');
  for (const rel of listFiles(target)) {
    if (files.has(rel)) continue;
    fs.rmSync(path.join(target, rel));
    // A folder emptied here goes too, so a note may later take its name.
    for (let dir = path.dirname(rel); dir !== '.' && fs.readdirSync(path.join(target, dir)).length === 0; dir = path.dirname(dir)) fs.rmdirSync(path.join(target, dir));
  }
  for (const [rel, data] of files) {
    const full = path.join(target, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o700 });
    if (!fs.existsSync(full) || !fs.readFileSync(full).equals(data)) fs.writeFileSync(full, data, { mode: 0o600 });
  }
}

function git(repo: string, args: string[], env?: Record<string, string>): { ok: boolean; out: string } {
  const r = execGit(['-c', 'core.autocrlf=false', '-c', 'core.quotePath=false', ...args], { cwd: repo, timeout: GIT_TIMEOUT_MS, ...(env ? { env } : {}) });
  return { ok: r.exitCode === 0, out: r.stdout.trim() };
}

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function accountToken(account: string): string | null {
  const token = execTool('gh', ['auth', 'token', '--user', account], { timeout: 15_000 });
  return token.exitCode === 0 && token.stdout.trim() !== '' ? token.stdout.trim() : null;
}

/** With several `gh` accounts, the chosen one also fetches and pushes. Git reads the token from its environment: it is
 *  never an argument, never in the repository's configuration. The empty helper drops the ones Git would ask first. */
function gitRemote(repo: string, args: string[], account?: string): { ok: boolean; out: string } {
  if (!account) return git(repo, args);
  const token = accountToken(account);
  if (!token) return { ok: false, out: '' };
  const helper = '!f() { test "$1" = get && echo username=x-access-token && echo "password=$GSD_BACKUP_TOKEN"; }; f';
  return git(repo, ['-c', 'credential.helper=', '-c', `credential.https://github.com.helper=${helper}`, ...args], { GSD_BACKUP_TOKEN: token });
}

/** GitHub's own answer, or null when it could not be asked. The token stays in the child's environment. */
function githubVisibility(slug: string, account?: string): string | null {
  let env: Record<string, string> | undefined;
  if (account) {
    const token = accountToken(account);
    if (!token) return null;
    env = { GH_TOKEN: token };
  }
  const r = execTool('gh', ['api', `repos/${slug}`, '--jq', '.visibility'], { timeout: 30_000, ...(env ? { env } : {}) });
  return r.exitCode === 0 ? r.stdout.trim() : null;
}

/** owner/repo when every push goes to exactly one github.com address, else null. */
function pushSlug(repo: string): string | null {
  const urls = git(repo, ['remote', 'get-url', '--push', '--all', 'origin']);
  return urls.ok ? githubSlug(urls.out) : null;
}

/** owner/repo this clone reads from (#155). For questions only: a push asks `pushSlug`. */
function fetchSlug(repo: string): string | null {
  const url = git(repo, ['remote', 'get-url', 'origin']);
  return url.ok ? githubSlug(url.out) : null;
}

/** Exactly one github.com address, else null. */
function githubSlug(url: string): string | null {
  const m = url.match(/^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/);
  return m ? m[1] : null;
}

/** Is the place every push goes to private, by GitHub's own answer? */
function confirmRemote(repo: string, account?: string): { visibility: string | null; detail?: string } {
  const slug = pushSlug(repo);
  if (slug) {
    const visibility = githubVisibility(slug, account);
    return visibility === null ? { visibility, detail: `GitHub did not show ${slug} to ${account ? `the account ${account}` : 'the active gh account; with several accounts, set the right one with --account'}` } : { visibility };
  }
  return { visibility: null, detail: 'the remote is not one github.com repository' };
}

function configure(ctx: ProjectContext, input: { choice: string; repo?: string; name?: string; account?: string; statusFile?: string; reminders?: boolean }, opts: Opts = {}): Result {
  const home = opts.home ?? os.homedir();
  const fail = (detail: string): Result => ({ status: 'invalid', ok: false, detail });
  const backup: Setup['backup'] = { choice: input.choice as BackupChoice };
  if (!CHOICES.includes(input.choice)) return fail('--backup takes none, local, private-repo or existing');
  if (input.statusFile && input.choice !== 'existing') return fail('--status-file goes with --backup existing');
  if (input.statusFile) {
    backup.status_file = path.resolve(ctx.projectRoot, expandHome(input.statusFile, home));
    if (!fs.existsSync(backup.status_file)) return fail(`${backup.status_file} does not exist`);
  }
  if (input.choice === 'private-repo') {
    if (!input.repo || !input.name) return fail('private-repo needs --repo <local clone> and --name <folder in it>');
    if (!NAME_RE.test(input.name)) return fail('--name takes lowercase letters, digits and dashes');
    const repo = path.resolve(ctx.projectRoot, expandHome(input.repo, home));
    // An empty prefix means "at the root of its work tree".
    const prefix = fs.existsSync(repo) ? git(repo, ['rev-parse', '--show-prefix']) : { ok: false, out: '' };
    if (!prefix.ok || prefix.out !== '') return fail(`${repo} is not the root of a Git clone`);
    const project = fs.realpathSync(rootOf(ctx));
    if (isInside(fs.realpathSync(repo), project)) return fail('the backup must not live in the project itself');
    if (isInside(resolveMemoryDir(rootOf(ctx), home), repo)) return fail('the notes already live in that repository');
    const dir = git(repo, ['rev-parse', '--absolute-git-dir']);
    if (!dir.ok) return fail(`${repo} has no Git folder`);
    Object.assign(backup, { repo, name: input.name, status_file: path.join(dir.out, `gsd-backup-${input.name}.json`) }, input.account ? { account: input.account } : {});
  }
  let before: Setup | null = null;
  try { before = readSetup(ctx, home); } catch { /* damaged: replaced by this decision */ }
  const reminders = input.reminders ?? before?.reminders ?? true;
  if (before && before.reminders === reminders && JSON.stringify(before.backup) === JSON.stringify(backup)) return { status: 'unchanged', ok: true, detail: 'already set up this way' };
  const setup: Setup = { version: 1, decided: new Date(opts.now ?? Date.now()).toISOString().slice(0, 10), reminders, backup };
  const file = setupFile(ctx, home);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  platformWriteSync(file, `${JSON.stringify(setup, null, 2)}\n`);
  return { status: 'saved', ok: true, detail: file };
}

function recordStatus(file: string, ok: boolean, now: number): void {
  let status: Record<string, string> = {};
  try { status = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, string>; } catch { /* first run */ }
  status[ok ? 'last_success' : 'last_error'] = new Date(now).toISOString();
  platformWriteSync(file, `${JSON.stringify(status)}\n`);
}

function withLock(repo: string, run: () => Result): Result {
  const dir = git(repo, ['rev-parse', '--absolute-git-dir']);
  if (!dir.ok) return { status: 'no-repository', ok: false, detail: `${repo} is not a Git repository` };
  const lock = path.join(dir.out, 'gsd-backup.lock');
  try { if (Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS) fs.rmSync(lock, { force: true }); } catch { /* no lock */ }
  let fd: number;
  try { fd = fs.openSync(lock, 'wx'); } catch { return { status: 'busy', ok: false, detail: 'another backup is running' }; }
  try { return run(); } finally { fs.closeSync(fd); fs.rmSync(lock, { force: true }); }
}

function backupOnce(source: string, repo: string, name: string, account: string | undefined, confirm: NonNullable<Opts['confirm']>): Result {
  let scanned: ReturnType<typeof readScanned>;
  try { scanned = readScanned(source); } catch (err) {
    const missing = (err as NodeJS.ErrnoException).code === 'ENOENT';
    return missing ? { status: 'source-missing', ok: false, detail: `${source} does not exist; the backup was left as it was` }
      : { status: 'scan-failed', ok: false, detail: `not everything could be scanned (${(err as Error).message}); nothing was copied` };
  }
  if (scanned.files.size === 0) return { status: 'source-empty', ok: false, detail: 'there are no notes; the backup was left as it was' };
  if (scanned.suspicious.length > 0) return { status: 'possible-secret', ok: false, detail: 'a file may hold a credential; nothing was copied', files: scanned.suspicious };
  if (!git(repo, ['diff', '--cached', '--quiet']).ok) return { status: 'repository-busy', ok: false, detail: 'something is already staged in the backup repository' };

  writeMirror(scanned.files, path.join(repo, name));
  if (!git(repo, ['add', '-A', '-f', '--', name]).ok) return { status: 'commit-failed', ok: false, detail: 'git add failed' };
  if (!git(repo, ['diff', '--cached', '--quiet', '--', name]).ok && !git(repo, ['commit', '-q', '-m', `${name}: update notes`, '--', name]).ok) {
    git(repo, ['reset', '-q', '--', name]);
    return { status: 'commit-failed', ok: false, detail: 'git commit failed; is a name and email set for this repository?' };
  }
  const branch = git(repo, ['symbolic-ref', '--short', 'HEAD']);
  const head = git(repo, ['rev-parse', 'HEAD']);
  if (!branch.ok || !head.ok) return { status: 'commit-failed', ok: false, detail: 'the backup repository is not on a branch' };
  if (git(repo, ['rev-parse', `refs/remotes/origin/${branch.out}`]).out === head.out) return { status: 'unchanged', ok: true, detail: 'nothing new' };

  const remote = confirm(repo, account);
  if (remote.visibility !== 'private') return { status: 'not-pushed', ok: false, detail: `saved on this machine only: ${remote.detail ?? `GitHub says the remote is ${remote.visibility ?? 'unreachable'}`}` };
  if (!gitRemote(repo, ['push', '-q', 'origin', `HEAD:refs/heads/${branch.out}`], account).ok) return { status: 'push-failed', ok: false, detail: `saved on this machine only: the push failed${account ? '' : '. With several GitHub accounts, set the right one with --account'}` };
  return { status: 'pushed', ok: true, detail: head.out.slice(0, 10) };
}

function privateRepo(ctx: ProjectContext, home: string): { repo: string; name: string; account?: string; status_file?: string } | null {
  const b = readSetup(ctx, home)?.backup;
  return b?.choice === 'private-repo' && b.repo && b.name && NAME_RE.test(b.name) ? { ...b, repo: b.repo, name: b.name } : null;
}

const NOT_CONFIGURED: Result = { status: 'not-configured', ok: false, detail: 'no private repository was chosen for this project' };

function runBackup(ctx: ProjectContext, opts: Opts = {}): Result {
  const home = opts.home ?? os.homedir();
  const b = privateRepo(ctx, home);
  if (!b) return NOT_CONFIGURED;
  const source = resolveMemoryDir(rootOf(ctx), home);
  let result: Result;
  try { result = withLock(b.repo, () => backupOnce(source, b.repo, b.name, b.account, opts.confirm ?? confirmRemote)); } catch (err) {
    result = { status: 'failed', ok: false, detail: (err as Error).message };
  }
  if (b.status_file && result.status !== 'busy' && result.status !== 'no-repository') recordStatus(b.status_file, result.ok, opts.now ?? Date.now());
  return result;
}

function compare(a: Map<string, string>, b: Map<string, string>): string[] {
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();
}
const hashes = (dir: string): Map<string, string> => new Map(listFiles(dir).map((rel) => [rel, digest(fs.readFileSync(path.join(dir, rel)))]));

function emptyTarget(target: string): boolean {
  return !fs.existsSync(target) || (fs.statSync(target).isDirectory() && fs.readdirSync(target).length === 0);
}

/** Bring the pushed copy back into an empty folder and compare it with the live notes. Never writes over the notes. */
function restore(ctx: ProjectContext, to: string, opts: Opts = {}): Result {
  const home = opts.home ?? os.homedir();
  const b = privateRepo(ctx, home);
  if (!b) return NOT_CONFIGURED;
  const target = path.resolve(ctx.projectRoot, expandHome(to, home));
  if (!emptyTarget(target)) return { status: 'target-not-empty', ok: false, detail: `${target} is not empty` };
  const branch = git(b.repo, ['symbolic-ref', '--short', 'HEAD']);
  if (!branch.ok || !gitRemote(b.repo, ['fetch', '-q', 'origin', branch.out], b.account).ok) return { status: 'fetch-failed', ok: false, detail: 'the remote copy could not be read' };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-restore-'));
  try {
    const env = { GIT_INDEX_FILE: path.join(work, 'index') };
    if (!git(b.repo, ['read-tree', `FETCH_HEAD:${b.name}`], env).ok) return { status: 'nothing-to-restore', ok: false, detail: `the remote has no ${b.name} folder` };
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    if (!git(b.repo, ['checkout-index', '-a', `--prefix=${posixNormalize(target)}/`], env).ok) return { status: 'restore-failed', ok: false, detail: 'the files could not be written' };
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
  const live = resolveMemoryDir(rootOf(ctx), home);
  if (!fs.existsSync(live)) return { status: 'restored', ok: true, detail: `${target} (there are no live notes to compare with)` };
  const differences = compare(hashes(target), hashes(live));
  return differences.length === 0 ? { status: 'identical', ok: true, detail: `${hashes(target).size} files match the live notes` }
    : { status: 'differs', ok: false, detail: 'restored, but not equal to the live notes', files: differences };
}

/** An untouched copy on this machine, before anything is reorganised. */
function archive(ctx: ProjectContext, opts: Opts = {}): Result {
  const home = opts.home ?? os.homedir();
  const source = resolveMemoryDir(rootOf(ctx), home);
  if (!fs.existsSync(source) || listFiles(source).length === 0) return { status: 'source-empty', ok: false, detail: 'there are no notes to copy' };
  const slug = path.basename(path.dirname(setupFile(ctx, home)));
  const stamp = new Date(opts.now ?? Date.now()).toISOString().replace(/[:.]/g, '-');
  const target = path.join(path.dirname(path.dirname(path.dirname(setupFile(ctx, home)))), 'memory-archive', `${stamp}${slug}`);
  if (!emptyTarget(target)) return { status: 'target-not-empty', ok: false, detail: `${target} is not empty` };
  writeMirror(new Map(listFiles(source).map((rel) => [rel, fs.readFileSync(path.join(source, rel))])), target);
  const differences = compare(hashes(source), hashes(target));
  return differences.length === 0 ? { status: 'archived', ok: true, detail: target } : { status: 'differs', ok: false, detail: `${target} does not match the notes`, files: differences };
}

/** The command a scheduler runs. Shown to the user first; GSD never installs it. */
function scheduleCommand(ctx: ProjectContext): string {
  return [process.execPath, resolveGsdToolsPath(), '--cwd', rootOf(ctx), 'context', 'backup'].map(shellSingleQuote).join(' ');
}

export = { fetchSlug, scheduleCommand, gitRemote, confirmRemote, configure, readSetup, runBackup, restore, archive, setupFile, pushSlug };
