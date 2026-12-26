"use strict";
/**
 * Access Guards (#154) — finds access checks that were switched off or postponed: a commented-out guard, or a note saying
 * the check is still to be done. A scanner that reads comments as code would count the first one as protection.
 *
 * It proves only what it finds. An empty result does not mean that the routes are protected; the report says so.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const shell_command_projection_cjs_1 = require("./shell-command-projection.cjs");
const text_lines_cjs_1 = require("./text-lines.cjs");
const MAX_BYTES = 2 * 1024 * 1024;
const NOTE = 'Not proven: that every route has a check. That needs the test that visits every route without a session.';
const CODE_RE = /\.(?:[cm]?[jt]sx?|vue|svelte|py|go|rs|java|kt|kts|swift|cs|fs|rb|php|scala|dart|ex|exs)$/i;
const SKIP_RE = /(?:^|\/)(?:node_modules|vendor|third_party|dist|build|target|\.next|generated|\.planning)\//i;
const TEST_RE = /(?:\.|_|-)(?:test|spec|stories)\.|(?:^|\/)(?:tests?|__tests__|spec|fixtures?|e2e)\//i;
/** A comment's text, or null when the line is code. `#` counts only where it starts a comment, never in Rust or C#. */
function commentText(line, file) {
    const t = line.trim();
    const slash = t.match(/^(?:\/\/+|\/\*+|\*(?!\/)|<!--)\s?(.*)$/);
    if (slash)
        return slash[1];
    if (/\.(?:py|rb|ex|exs|php)$/i.test(file)) {
        const hash = t.match(/^#+\s?(.*)$/);
        if (hash)
            return hash[1];
    }
    return null;
}
/** Shapes of a guard as CODE: prose about a guard must not match, so each one needs its call, decorator or attribute form. */
const GUARD_RES = [
    /^@(?:UseGuards|PreAuthorize|Secured|RolesAllowed|Roles|Authorized|login_required|permission_required|permission_classes|requires_auth|jwt_required|auth_required)\b\s*(?:\(|$)/,
    /^\[(?:Authorize|RequiredScope)\b[^\]]*\]/,
    /^(?:[\w$]*\.)?(?:use|route_layer|layer|before|addHook|register)\s*\(.*\b\w*(?:auth|session|guard|jwt|permission)\w*/i,
    /^(?:const\s+[\w${},\s]+=\s*)?(?:await\s+)?(?:[\w$]+\.)*(?:require|assert|ensure|verify|check|validate)(?:Auth|Session|User|Role|Permission|Access|Token|Login|Admin)\w*\s*\(/,
    /^(?:[\w$]+(?:\.|::))*(?:require|assert|ensure|verify|check|validate)_(?:auth|session|user|role|permission|access|token|login|admin)\w*\s*[(!]/,
    // A guard passed as an argument, alone on its line: `// requireSession,`
    /^(?:[\w$]+\.)?(?:(?:require|ensure|verify|check|is)(?:Auth|Session|User|Role|Permission|Access|Token|Login|Admin|LoggedIn)\w*|(?:auth|session|jwt)(?:Middleware|Guard|Required))\s*,?$/,
    /^before_action\s+:\w*(?:auth|login|session|user|admin)/i,
    /^if\s*\(?\s*!\s*(?:await\s+)?[\w$.]*(?:session|sesion|auth|isAdmin|isLoggedIn|currentUser|hasPermission)\w*/i,
    /^\w+\s*(?::\s*\w+\s*)?=\s*Depends\(\s*\w*(?:auth|user|session|token)\w*/i,
];
/** Capitals only: "todo" is an everyday Spanish word, and `\b` sees one inside "método". */
const POSTPONED_RE = /(?<![\p{L}\p{N}_-])(?:TODO|FIXME|XXX|HACK|PENDIENTE)(?![\p{L}\p{N}_-]).{0,80}(?<![\p{L}\p{N}_])(?:[Aa]uth(?:enticat\w*|oriz\w*)?|[Ss]ession|[Ss]esi[oó]n|[Ll]ogin|[Pp]ermissions?|[Pp]ermisos?|[Aa]ccess control|[Pp]rotect\w*|[Pp]roteger|[Gg]uard)(?![\p{L}\p{N}_])/u;
function scanText(text, file) {
    const out = [];
    (0, text_lines_cjs_1.splitLines)(text).forEach((line, i) => {
        // A trailing comment holds a postponed check too; a guard switched off is always the whole line.
        const whole = commentText(line, file);
        const trailing = whole === null ? (line.match(/\s\/\/\s?(.*)$/)?.[1] ?? null) : null;
        const add = (kind) => { out.push({ file, line: i + 1, kind, text: line.trim().slice(0, 160) }); };
        if (whole !== null && GUARD_RES.some((re) => re.test(whole.trim())))
            add('commented-guard');
        else if (POSTPONED_RE.test(whole ?? trailing ?? ''))
            add('postponed-check');
    });
    return out;
}
/** The given files, or every tracked source file. Tests are left out: they disable guards on purpose. */
function findDisabledGuards(ctx, only) {
    let files = only;
    if (!files) {
        const r = (0, shell_command_projection_cjs_1.execGit)(['-c', 'core.quotePath=false', 'ls-files'], { cwd: ctx.projectRoot, timeout: 20_000 });
        if (r.exitCode !== 0)
            throw new Error('not a Git repository: name the files to scan');
        files = (0, text_lines_cjs_1.splitLines)(r.stdout).filter(Boolean);
    }
    const report = { scanned: 0, unreadable: [], findings: [], note: NOTE };
    for (const file of files) {
        if (!CODE_RE.test(file) || SKIP_RE.test(file) || TEST_RE.test(file))
            continue;
        const full = node_path_1.default.resolve(ctx.projectRoot, file);
        try {
            const st = node_fs_1.default.lstatSync(full);
            if (st.isSymbolicLink())
                continue;
            if (!st.isFile() || st.size > MAX_BYTES) {
                report.unreadable.push(file);
                continue;
            }
            report.findings.push(...scanText(node_fs_1.default.readFileSync(full, 'utf8'), file));
            report.scanned += 1;
        }
        catch {
            report.unreadable.push(file);
        }
    }
    return report;
}
module.exports = { findDisabledGuards, scanText };
