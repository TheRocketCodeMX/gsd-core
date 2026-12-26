"use strict";
/**
 * Context Health (#142) — read-only decay check for an agent's memory and handoff notes.
 *
 * A script can find structure, expiry and safety problems. It cannot tell whether a fact is true or whether two
 * notes contradict each other; the report says so, and `/gsd:context check` hands that part to a reader.
 *
 * Contract: never writes; never prints a matched secret (file and line only); bounded in files and bytes.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const frontmatter_fence_cjs_1 = require("./frontmatter-fence.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #142 CommonJS `export =` module
const planningWorkspace = require("./planning-workspace.cjs");
const MAX_NOTES = 500;
const MAX_NOTE_BYTES = 1024 * 1024;
const NOTE_BYTES = 8 * 1024;
/** Claude Code loads the first 200 lines or 25 KB of the index (code.claude.com/docs/en/memory, checked 2026-12-24). */
const INDEX_LINES = 200;
const INDEX_BYTES = 25 * 1024;
const STATE_MAX_AGE_DAYS = 60;
const DAY_MS = 24 * 3600 * 1000;
const NOT_JUDGED = 'Not judged: whether the facts are still true, and whether notes contradict each other.';
const SECRET_RE = /\bsk-[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}|\bhf_[A-Za-z0-9]{20,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{30,}|\bxox[abprs]-[A-Za-z0-9-]{10,}|-{5}BEGIN [A-Z ]*PRIVATE KEY|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}|\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^@\s/]{4,}@/;
const PERSONAL_RE = /\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b|\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/i;
const PATH_RE = /(?<![\w:/.~-])((?:~|\/(?:home|Users|tmp|var\/tmp|opt|srv))\/[\w@.+/-]*[\w-])(?![\w@.+/-]*[*{<$[])/g;
const STATE_NAME_RE = /(?:^|[-_])(?:state|status|now|handoff|current|pending)(?:[-_.]|$)/i;
/** Claude Code's project folder name: the absolute path with every non-alphanumeric character as a dash. */
function defaultMemoryDir(projectRoot, home) {
    const base = process.env['CLAUDE_CONFIG_DIR'] || node_path_1.default.join(home, '.claude');
    return node_path_1.default.join(base, 'projects', projectRoot.replace(/[^A-Za-z0-9]/g, '-'), 'memory');
}
function expandHome(p, home) {
    return p.replace(/^~(?=[\\/]|$)/, home);
}
/** `autoMemoryDirectory` from the project's settings, then the user's; else the default folder. */
function resolveMemoryDir(projectRoot, home) {
    const files = [
        node_path_1.default.join(projectRoot, '.claude', 'settings.local.json'), // allow-adhoc-config-merge: Claude Code's own settings and precedence, not GSD configuration (#142)
        node_path_1.default.join(projectRoot, '.claude', 'settings.json'), // allow-adhoc-config-merge: Claude Code's own settings and precedence, not GSD configuration (#142)
        node_path_1.default.join(process.env['CLAUDE_CONFIG_DIR'] || node_path_1.default.join(home, '.claude'), 'settings.json'),
    ];
    for (const file of files) {
        try {
            const value = JSON.parse(readBounded(file)).autoMemoryDirectory;
            if (typeof value === 'string' && /^(?:~[\\/]|[\\/]|[A-Za-z]:[\\/])/.test(value))
                return expandHome(value, home);
        }
        catch { /* absent or unreadable: next layer */ }
    }
    return defaultMemoryDir(projectRoot, home);
} // allow-adhoc-config-merge: Claude Code's own settings and precedence, not GSD configuration (#142)
/** A regular file's text, at most MAX_NOTE_BYTES. A FIFO, device or symlink to one never blocks. */
function readBounded(file) {
    const fd = node_fs_1.default.openSync(file, node_fs_1.default.constants.O_RDONLY | (node_fs_1.default.constants.O_NONBLOCK || 0));
    try {
        const st = node_fs_1.default.fstatSync(fd);
        if (!st.isFile())
            throw new Error('not a regular file');
        const buf = Buffer.alloc(Math.min(st.size, MAX_NOTE_BYTES));
        const read = node_fs_1.default.readSync(fd, buf, 0, buf.length, 0);
        return buf.toString('utf8', 0, read).replace(/\r\n/g, '\n');
    }
    finally {
        node_fs_1.default.closeSync(fd);
    }
}
function splitFrontmatter(text) {
    const fence = (0, frontmatter_fence_cjs_1.locateFrontmatterFence)(text);
    if (!fence?.closed)
        return { head: '', body: text, offset: 0 };
    const newline = text.indexOf('\n', fence.closingFenceEnd);
    const end = newline === -1 ? text.length : newline + 1;
    return { head: text.slice(0, end), body: text.slice(end), offset: text.slice(0, end).split('\n').length - 1 };
}
function newestDate(text, now) {
    const days = [...text.matchAll(/\b(20\d\d-\d\d-\d\d)\b/g)].map((m) => Date.parse(m[1])).filter((t) => Number.isFinite(t) && t <= now + DAY_MS);
    return days.length > 0 ? Math.max(...days) : null;
}
function checkMemory(dir, opts) {
    const findings = [];
    const add = (grade, kind, file, line, detail) => { findings.push({ grade, kind, file, line, detail }); };
    const names = node_fs_1.default.readdirSync(dir).filter((n) => n.endsWith('.md')).sort();
    const notes = names.filter((n) => n !== 'MEMORY.md').slice(0, MAX_NOTES);
    const texts = new Map();
    for (const name of notes) {
        try {
            texts.set(name, readBounded(node_path_1.default.join(dir, name)));
        }
        catch {
            add('worth-a-look', 'unreadable', name, null, 'could not be read, so it was not checked');
        }
    }
    const ids = new Set(notes.map((n) => n.slice(0, -3)));
    for (const text of texts.values()) {
        const m = splitFrontmatter(text).head.match(/^name: *["']?([^"'\n]+?)["']? *$/m);
        if (m)
            ids.add(m[1]);
    }
    let index = null;
    try {
        index = readBounded(node_path_1.default.join(dir, 'MEMORY.md'));
    }
    catch { /* reported below */ }
    if (index === null) {
        if (notes.length > 0)
            add('fix-now', 'no-index', 'MEMORY.md', null, 'there is no index, so a new session does not know these notes exist');
    }
    else {
        if (index.split('\n').length > INDEX_LINES || Buffer.byteLength(index) > INDEX_BYTES)
            add('fix-now', 'index-too-long', 'MEMORY.md', null, `only the first ${INDEX_LINES} lines or ${INDEX_BYTES / 1024} KB are loaded`);
        index.split('\n').forEach((l, i) => {
            for (const m of l.matchAll(/\]\(([^)\s]+\.md)\)/g))
                if (!/^[a-z]+:/i.test(m[1]) && !node_fs_1.default.existsSync(node_path_1.default.join(dir, m[1])))
                    add('fix-now', 'index-points-to-nothing', 'MEMORY.md', i + 1, `${m[1]} does not exist`);
        });
        for (const name of notes)
            if (!index.includes(name))
                add('fix-now', 'not-in-index', name, null, 'a new session will not find it');
    }
    for (const [name, text] of texts) {
        const { body, offset } = splitFrontmatter(text);
        if (Buffer.byteLength(text) > NOTE_BYTES)
            add('worth-a-look', 'too-long', name, null, `${Math.round(Buffer.byteLength(text) / 1024)} KB; split it by topic`);
        const seen = new Set();
        const once = (key) => (seen.has(key) ? false : Boolean(seen.add(key)));
        text.split('\n').forEach((l, i) => {
            if (SECRET_RE.test(l))
                add('fix-now', 'possible-secret', name, i + 1, 'looks like a credential; keep its name and location only');
        });
        body.split('\n').forEach((l, i) => {
            const line = offset + i + 1;
            for (const m of l.matchAll(/\[\[([^\]|#]+)/g))
                if (!ids.has(m[1].trim()) && once(`link ${m[1]}`))
                    add('worth-a-look', 'broken-link', name, line, `[[${m[1].trim()}]] has no note yet`);
            if (PERSONAL_RE.test(l) && once('personal'))
                add('worth-a-look', 'personal-or-internal-data', name, line, 'an address; decide whether it may leave this machine');
            for (const m of l.matchAll(PATH_RE)) {
                const p = m[1];
                if (/^\/(?:var\/)?tmp\//.test(p)) {
                    if (once('tmp'))
                        add('worth-a-look', 'temporary-path', name, line, 'points into a temporary folder, which a restart empties');
                }
                else if (!node_fs_1.default.existsSync(expandHome(p, opts.home)) && once(`path ${p}`))
                    add('worth-a-look', 'missing-path', name, line, `${p} does not exist on this machine`);
            }
        });
        if (STATE_NAME_RE.test(name)) {
            const newest = newestDate(body, opts.now);
            if (newest === null)
                add('worth-a-look', 'undated-state', name, null, 'describes current state but has no date');
            else if (opts.now - newest > STATE_MAX_AGE_DAYS * DAY_MS)
                add('worth-a-look', 'old-state', name, null, `describes current state; its newest date is ${new Date(newest).toISOString().slice(0, 10)}`);
        }
    }
    return { notes: notes.length, findings };
}
function checkBackup(ctx, home, now, chosen) {
    const value = (key) => {
        const r = planningWorkspace.readScopedConfigValue(ctx, ['context_lifecycle', key]);
        return r.present ? r.value : undefined;
    };
    const file = value('backup_status_file') ?? chosen; // #143: else the one the setup recorded
    if (typeof file !== 'string' || file.trim() === '')
        return [];
    const hours = value('backup_max_age_hours');
    const maxAge = (typeof hours === 'number' && hours > 0 ? hours : 24) * 3600 * 1000;
    let status = {};
    try {
        status = JSON.parse(readBounded(node_path_1.default.resolve(ctx.projectRoot, expandHome(file.trim(), home))));
    }
    catch { /* no usable status */ }
    const time = (v) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
    const good = time(status?.last_success);
    const bad = time(status?.last_error);
    const make = (kind, detail) => [{ grade: 'fix-now', kind, file: 'backup', line: null, detail }];
    if (bad !== null && (good === null || bad > good))
        return make('backup-failed', `the last backup failed at ${new Date(bad).toISOString()}`);
    if (good === null)
        return make('backup-missing', 'no successful backup is recorded');
    if (now - good > maxAge)
        return make('backup-overdue', `the last good backup is from ${new Date(good).toISOString()}`);
    return [];
}
function contextHealth(ctx, opts = {}) {
    const home = opts.home ?? node_os_1.default.homedir();
    const now = opts.now ?? Date.now();
    const dir = opts.memoryDir ? node_path_1.default.resolve(ctx.projectRoot, expandHome(opts.memoryDir, home)) : resolveMemoryDir(ctx.repoRoot || ctx.projectRoot, home); // Claude Code shares one folder across a repo's worktrees
    const findings = checkBackup(ctx, home, now, opts.backupStatusFile);
    let notes = 0;
    let status = null;
    try {
        const memory = checkMemory(dir, { home, now });
        notes = memory.notes;
        findings.push(...memory.findings);
        if (notes === 0 && findings.length === 0)
            status = 'no-notes';
    }
    catch (err) {
        // An absent folder is "nothing here yet"; one that cannot be read is never reported as healthy.
        if (err.code === 'ENOENT') {
            if (findings.length === 0)
                status = 'no-notes';
        }
        else
            status = 'unreadable';
    }
    findings.sort((a, b) => Number(a.grade !== 'fix-now') - Number(b.grade !== 'fix-now'));
    return {
        status: status ?? (findings.some((f) => f.grade === 'fix-now') ? 'fix-now' : findings.length > 0 ? 'worth-a-look' : 'ok'),
        memory_dir: dir, notes, findings, not_judged: NOT_JUDGED,
    };
}
/** At most ten lines of findings, the serious ones first, then what was left out and what a script cannot judge. */
function renderHealth(report, limit = 10) {
    if (report.status === 'no-notes')
        return `No memory notes found in ${report.memory_dir}.`;
    if (report.status === 'unreadable')
        return `The memory folder ${report.memory_dir} could not be read, so nothing was checked.`;
    const lines = report.findings.slice(0, limit).map((f) => `${f.grade === 'fix-now' ? 'FIX NOW     ' : 'worth a look'}  ${f.file}${f.line === null ? '' : `:${f.line}`} - ${f.detail}`);
    if (report.findings.length > limit)
        lines.push(`... and ${report.findings.length - limit} more (use --json for all)`);
    return [`${report.notes} notes, ${report.findings.length === 0 ? 'no problems found' : `${report.findings.length} finding(s)`}.`, ...lines, report.not_judged].join('\n');
}
module.exports = { contextHealth, renderHealth, resolveMemoryDir, defaultMemoryDir, expandHome, SECRET_RE };
