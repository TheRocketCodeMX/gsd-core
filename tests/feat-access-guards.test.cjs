'use strict';
// #154: an access check that was commented out or postponed is found, and prose or tests never count as one.

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cleanup } = require('./helpers.cjs');
const { stubProjectContext } = require('./helpers/project-context-stub.cjs');

const ROOT = path.join(__dirname, '..');
const { findDisabledGuards, scanText } = require(path.join(ROOT, 'gsd-core', 'bin', 'lib', 'access-guards.cjs'));
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const kinds = (text, file) => scanText(text, file).map((f) => f.kind);

describe('#154 disabled access guards', () => {
  test('a commented-out guard is found in every common shape', () => {
    for (const [line, file] of [
      ['  // @UseGuards(JwtAuthGuard)', 'a.ts'], ['// @PreAuthorize("hasRole(1)")', 'A.java'], ['  // [Authorize(Roles = "Admin")]', 'A.cs'],
      ['// app.use(requireAuth)', 'a.js'], ['// .route_layer(middleware::from_fn(require_session))', 'r.rs'], ['  // router.use("/api", sessionMiddleware)', 'a.ts'],
      ['# @login_required', 'v.py'], ['# before_action :authenticate_user!', 'c.rb'], ['    # user = Depends(get_current_user)', 'r.py'],
      ['  // await requireSession(req)', 'a.ts'], ['// const user = await assertPermission("x")', 'a.ts'], ['// if (!session) return res.status(401)', 'a.ts'],
      ['/* @UseGuards(AuthGuard) */', 'a.ts'], ['  // requireSession,', 'a.js'], ['  // authMiddleware', 'a.js'],
    ]) assert.deepEqual(kinds(line, file), ['commented-guard'], line);
  });

  test('a postponed check is found, alone or after code', () => {
    for (const line of ['// TODO: Validate session and extract user', '  handler(req) // FIXME add auth here', '// PENDIENTE: revisar permisos', '// TODO(ana): protect this route']) assert.deepEqual(kinds(line, 'a.ts'), ['postponed-check'], line);
  });

  test('live guards, prose, everyday Spanish and unrelated notes are not findings', () => {
    for (const [line, file] of [
      ['@UseGuards(JwtAuthGuard)', 'a.ts'], ['app.use(requireAuth)', 'a.js'], ['// The session is checked by the router above.', 'a.ts'],
      ['// Todo lo demás exige la cookie de sesión', 'a.ts'], ['// Ya seleccionó el método, proceder con el login', 'a.ts'], ['// TODO: abrir modal para cambiar el color', 'a.ts'],
      ['# Requires a session, see docs', 'a.py'], ['#[derive(Debug)] // auth', 'a.rs'], ['const url = "https://x/TODO/session"', 'a.ts'], ['// requireSession explains why in the README', 'a.ts'], ['// session', 'a.ts'],
    ]) assert.deepEqual(kinds(line, file), [], line);
  });

  test('lines are right with Windows endings; tests, vendored code and links are skipped; an unreadable file is reported', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-guards-'));
    t.after(() => cleanup(root));
    const put = (n, body) => { fs.mkdirSync(path.dirname(path.join(root, n)), { recursive: true }); fs.writeFileSync(path.join(root, n), body); };
    put('src/a.ts', 'x\r\n// @UseGuards(A)\r\n');
    put('src/a.spec.ts', '// @UseGuards(A)\n');
    put('node_modules/p/i.js', '// app.use(requireAuth)\n');
    const r = findDisabledGuards(stubProjectContext(root), ['src/a.ts', 'src/a.spec.ts', 'node_modules/p/i.js', 'src/gone.ts', 'README.md']);
    assert.deepEqual([r.scanned, r.unreadable, r.findings.map((f) => `${f.file}:${f.line}`)], [1, ['src/gone.ts'], ['src/a.ts:2']]);
    assert.match(r.note, /Not proven/);
    assert.throws(() => findDisabledGuards(stubProjectContext(root)), /not a Git repository/);
  });
});

describe('#154 the rules reach whoever decides, plans and reviews', () => {
  const R = (n) => read('gsd-core', 'references', n);

  test('the reviewer reads every strategy that applies, and the access rules with or without one', () => {
    const doc = R('code-review-contract-conformance.md');
    for (const s of ['SECURITY-STRATEGY', 'TEST-STRATEGY', 'INFRA-STRATEGY', 'CICD-STRATEGY']) assert.ok(doc.includes(s), s);
    assert.match(doc, /with or without a strategy/);
    assert.match(doc, /gsd_run project guards/);
    assert.match(doc, /do not demand obedience to a stale decision/);
  });

  test('the security strategy decides the public list and the every-route test, and the auditor checks every route', () => {
    assert.match(read('gsd-core', 'workflows', 'security-strategy.md'), /public routes with a reason each/);
    assert.match(read('gsd-core', 'templates', 'security-strategy.md'), /Every-route test/);
    assert.match(read('agents', 'gsd-security-auditor.md'), /check \*\*every\*\* route the phase added/);
  });

  test('a finding says who can reach it, and nothing is tried on a running system', () => {
    const doc = R('access-rules.md');
    for (const re of [/who can reach it/, /under which switch/, /\*\*unknown\*\*, never "safe"/, /Never try it against a running system/]) assert.match(doc, re);
  });

  test('backups count after a restore, and each application has its own database user', () => {
    assert.match(R('infrastructure-strategy.md'), /Backups that were restored at least once/);
    assert.match(read('gsd-core', 'templates', 'infra-strategy.md'), /last restore test/);
    assert.match(R('data-environments.md'), /One user per application/);
  });
});
