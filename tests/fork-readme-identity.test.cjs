'use strict';
// allow-test-rule: source-text-is-the-product #134 the README text is what a reader and npm show; no runtime reads it.
// #134: the bulk rebrand once rewrote upstream's name in the README, so the fork described itself as its own fork.

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cleanup } = require('./helpers.cjs');
const { runGit, runHook } = require('./helpers/process-seam.cjs');

const ROOT = path.join(__dirname, '..');
const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
// Built from parts: the rebrand script would rewrite a literal upstream coordinate in this file too.
const UPSTREAM = ['open', 'gsd'].join('-') + '/gsd-core';

describe('#134 the README says what this fork is', () => {
  test('it links to the upstream project, not to itself, as the original', () => {
    assert.ok(README.includes(`[GSD Core](https://github.com/${UPSTREAM})`), 'the original is linked by name');
    assert.doesNotMatch(README, /fork of[^\n]*TheRocketCodeMX\/gsd-core/i);
  });

  test('every /gsd- command it names exists', () => {
    const names = [...new Set([...README.matchAll(/`?\/gsd-([a-z-]+)/g)].map((m) => m[1]))].filter((n) => n !== 'core');
    assert.ok(names.length >= 15, `expected the command list, found ${names.length}`);
    const missing = names.filter((n) => !fs.existsSync(path.join(ROOT, 'commands', 'gsd', `${n}.md`)));
    assert.deepEqual(missing, []);
  });

  test('its local links and the banner exist', () => {
    const links = [...README.matchAll(/(?:\]\(|src=")((?!https?:)[^)#"]+)/g)].map((m) => m[1]);
    assert.ok(links.includes('assets/rocket-code-gsd-banner.svg'));
    assert.deepEqual(links.filter((l) => !fs.existsSync(path.join(ROOT, l))), []);
  });

  test('the rebrand script leaves it alone and still rebrands other files', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-readme-'));
    t.after(() => cleanup(dir));
    runGit(['init', '-q', dir], { cwd: dir });
    const text = `see https://github.com/${UPSTREAM}\n`;
    const sub = 'docs';
    const [guide, other] = [`${sub}/MAINTAINING-FORK.md`, `${sub}/other.md`];
    const files = ['README.md', guide, other];
    fs.mkdirSync(path.join(dir, sub));
    for (const f of files) fs.writeFileSync(path.join(dir, f), text);
    const r = runHook(path.join(ROOT, 'scripts', 'sync-upstream.sh'), files, { interpreter: 'bash', cwd: dir });
    const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
    assert.equal(read('README.md'), text, r.stderr);
    assert.equal(read(guide), text);
    assert.equal(read(other), 'see https://github.com/TheRocketCodeMX/gsd-core\n');
  });
});
