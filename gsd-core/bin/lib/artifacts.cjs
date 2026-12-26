"use strict";
/**
 * Canonical GSD artifact registry (ADR-457 build-at-publish: the hand-written
 * bin/lib/artifacts.cjs collapsed to a TypeScript source of truth). Behaviour
 * is preserved byte-for-behaviour from the prior hand-written .cjs; only types
 * are added.
 *
 * Enumerates the file names that gsd workflows officially produce at the
 * .planning/ root level. Used by gsd-health (W019) to flag unrecognized files
 * so stale or misnamed artifacts don't silently mislead agents or reviewers.
 *
 * Add entries here whenever a new workflow produces a .planning/ root file.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANONICAL_PATTERNS = exports.CANONICAL_EXACT = void 0;
exports.isCanonicalPlanningFile = isCanonicalPlanningFile;
const session_store_cjs_1 = require("./session-store.cjs");
// Exact-match canonical file names at .planning/ root.
//
// COMPLETENESS IS LOAD-BEARING. W019's remediation text says "Move … or delete if
// stale", so a root artifact missing from this list is the product advising a user to
// delete a file the product itself depends on (e2e-5 F1: 17 of the 23 real root
// artifacts were missing, TEST-STRATEGY.md among them — read back by
// verify-work's certification step and by transition's suite-health compare).
//
// `tests/artifacts.test.cjs` derives the truth mechanically: every `.planning/<NAME>.md`
// literal named anywhere in the shipped corpus (workflows, templates, references,
// commands, skills, agents, capabilities) must resolve here. A new writer that forgets
// this list fails at build time instead of months later in a user's health report.
exports.CANONICAL_EXACT = new Set([
    'PROJECT.md',
    'TESTING-STANDARDS.md',
    'ROADMAP.md',
    'STATE.md',
    'REQUIREMENTS.md',
    'MILESTONES.md',
    'BACKLOG.md',
    'LEARNINGS.md',
    'THREADS.md',
    'config.json',
    'CLAUDE.md',
    'RETROSPECTIVE.md',
    // Upstream workflows that write a root artifact.
    'WINDOWS.md', // progress / broken-windows ledger
    'INGEST-CONFLICTS.md', // ingest-docs
    'INBOX-TRIAGE.md', // inbox
    'METHODOLOGY.md', // discuss-phase-assumptions
    'MEMORY.md', // progress forensic-audit
    'DECISIONS-INDEX.md', // discuss-phase
    // Fork-owned surfaces — the strategy chain (Waves 0–5) and the context capability.
    // These names are the fork's; an upstream merge that resets this file drops them
    // and W019 starts advising users to delete their strategy documents.
    'PRODUCT-BRIEF.md', // discover-product
    'DOMAIN-MODEL.md', // model-domain
    'SECURITY-STRATEGY.md', // security-strategy
    'FRONTEND-ARCHITECTURE.md', // frontend-architecture
    'TEST-STRATEGY.md', // testing-strategy
    'INFRA-STRATEGY.md', // infrastructure-strategy
    'CICD-STRATEGY.md', // cicd-strategy
    'LEGACY-INVENTORY.md', // legacy-inventory
    'DESIGN-INVENTORY.md', // design ingestion
    'PROJECT-DISCUSSION-LOG.md', // strategy-chain discussion log
    'MASTER-CONTEXT.md', // context capability (capsule index)
    'STATE-ARCHIVE.md', // state.cts's cmdStatePrune writes this at the .planning/ root
    'milestone.lock', // #3311: milestone (phase + session) claim (src/milestone-lock.cts); persistent, unlike the transient STATE.md.lock/WAITING.json
    'state.json', // #3227: machine-readable state contract published at step boundaries (src/state-contract.cts)
    'skill-manifest.json', // init.cts cmdSkillManifest --write (project-scoped planning root, #3964)
    'PATTERNS.md', // #4282: graduated cross-phase patterns (workflows/graduation.md, `patterns` target) -- distinct from the per-phase NN-PATTERNS.md (templates/README.md)
]);
// Pattern-match canonical file names (regex tests on the basename)
// Each pattern includes the name of the workflow that produces it as a comment.
exports.CANONICAL_PATTERNS = [
    /^v\d+\.\d+(?:\.\d+)?-MILESTONE-AUDIT\.md$/i, // gsd-complete-milestone (pre-archive)
    /^v\d+\.\d+(?:\.\d+)?-.*\.md$/i, // other version-stamped planning docs
];
/**
 * Return true if `filename` (basename only, no path) matches a canonical
 * .planning/ root artifact — either an exact name or a known pattern.
 *
 * @param filename - Basename of the file (e.g. "STATE.md")
 */
function isCanonicalPlanningFile(filename) {
    if (exports.CANONICAL_EXACT.has(filename))
        return true;
    // #6797 (ADR-4962): every per-session handoff name the store's grammar recognizes (the store owns that grammar).
    if ((0, session_store_cjs_1.classifyHandoffName)(filename) !== null)
        return true;
    for (const pattern of exports.CANONICAL_PATTERNS) {
        if (pattern.test(filename))
            return true;
    }
    return false;
}
