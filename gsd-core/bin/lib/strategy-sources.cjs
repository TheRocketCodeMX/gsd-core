"use strict";
/**
 * Strategy Sources (#150) — where a repository's decisions already are, with or without PROJECT.md.
 *
 * Two answers, both read-only: the GSD strategy files present, and the decision logs, specs and rules files the team
 * already keeps. A log that exists is the source: it is read and linked where it is, never copied or reformatted.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const shell_command_projection_cjs_1 = require("./shell-command-projection.cjs");
const text_lines_cjs_1 = require("./text-lines.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #150 CommonJS `export =` module
const planningWorkspace = require("./planning-workspace.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #150 CommonJS `export =` module
const contextBackup = require("./context-backup.cjs");
/** Strategy step → artifact tag and the file it writes beside PROJECT.md ('adr' = the newest decision record). */
const STEP_ARTIFACTS = {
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
function newestAdr(planningDir) {
    const dir = node_path_1.default.join(planningDir, 'adr');
    let files;
    try {
        files = node_fs_1.default.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
    }
    catch {
        return null;
    }
    return files.length > 0 ? node_path_1.default.join(dir, files[files.length - 1]) : null;
}
/** The strategy files on disk, in chain order. Existence decides: no plan row is needed. */
function presentStrategies(planningDir) {
    const out = [];
    for (const [step, { artifact, rel }] of Object.entries(STEP_ARTIFACTS)) {
        const file = rel === 'adr' ? newestAdr(planningDir) : node_path_1.default.join(planningDir, rel);
        if (file && node_fs_1.default.existsSync(file))
            out.push({ step, artifact, path: file });
    }
    return out;
}
/** Tracked files plus new ones that are not ignored. Not a Git repository → null, and nothing is guessed. */
function repositoryFiles(root) {
    const r = (0, shell_command_projection_cjs_1.execGit)(['-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, timeout: 20_000 });
    return r.exitCode === 0 ? (0, text_lines_cjs_1.splitLines)(r.stdout).filter(Boolean) : null;
}
function findSources(ctx) {
    const planning = planningWorkspace.planningDir(ctx, null);
    const all = repositoryFiles(ctx.projectRoot) ?? [];
    const files = all.slice(0, MAX_FILES).filter((f) => !VENDORED_RE.test(f) && !TOOLING_RE.test(f) && !TRANSLATION_RE.test(f) && !f.startsWith('.planning/'));
    const logs = new Map();
    const documents = [];
    const rules = [];
    for (const file of files) {
        if (!/\.(?:md|adoc|rst)$/i.test(file))
            continue;
        const dir = node_path_1.default.posix.dirname(file);
        if (RULES_RE.test(file))
            rules.push(file);
        else if (LOG_DIR_RE.test(dir)) {
            if (!/^(?:readme|index|template|_template|0000-template)\./i.test(node_path_1.default.posix.basename(file)))
                logs.set(dir, [...(logs.get(dir) ?? []), file]);
        }
        else if (DOCUMENT_RE.test(file) || SPEC_RE.test(file))
            documents.push(file);
    }
    const decisionLogs = [...logs.entries()]
        .map(([dir, list]) => ({ dir, count: list.length, newest: [...list].sort()[list.length - 1] }))
        .sort((a, b) => b.count - a.count || (a.dir < b.dir ? -1 : 1));
    return {
        standalone: !node_fs_1.default.existsSync(node_path_1.default.join(planning, 'PROJECT.md')),
        has_code: files.some((f) => CODE_RE.test(f)),
        strategies: presentStrategies(planning),
        decision_logs: decisionLogs.slice(0, MAX_LISTED),
        documents: documents.sort().slice(0, MAX_LISTED),
        rules: rules.sort().slice(0, MAX_LISTED),
        truncated: all.length > MAX_FILES || decisionLogs.length > MAX_LISTED || documents.length > MAX_LISTED || rules.length > MAX_LISTED,
    };
}
/** GitHub is asked only when `.planning/` could be committed. An answer nobody could get is "unknown", never "private". */
function planningExposure(ctx, confirm = contextBackup.confirmRemote) {
    const ignored = (0, shell_command_projection_cjs_1.execGit)(['check-ignore', '-q', '.planning/x'], { cwd: ctx.projectRoot }).exitCode === 0;
    if (ignored)
        return { warn: false, ignored, visibility: 'not-asked' };
    const visibility = confirm(ctx.projectRoot).visibility ?? 'unknown';
    return { warn: visibility === 'public', ignored, visibility };
}
/** The paths a planner should open, one per line, and nothing when there are none. */
function renderBrief(s, root) {
    const rel = (p) => node_path_1.default.relative(root, p).split(node_path_1.default.sep).join('/');
    return [
        ...s.strategies.map((f) => `- ${rel(f.path)} (${f.artifact})`),
        ...s.decision_logs.map((l) => `- ${l.dir}/ (${l.count} decision records; open the ones whose title matches this task)`),
        ...s.documents.map((d) => `- ${d}`),
    ].join('\n');
}
module.exports = { STEP_ARTIFACTS, findSources, planningExposure, newestAdr, presentStrategies, renderBrief };
