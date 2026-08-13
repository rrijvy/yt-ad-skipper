---
phase: 01-build-skeleton-and-packaging-spine
plan: 03
subsystem: build-tooling
tags: [build-gate, manifest-validation, permissions, tdd]
dependency-graph:
  requires: ["01-02"]
  provides: ["verify-dist.mjs", "lint-permissions.mjs"]
  affects: ["01-05"]
tech-stack:
  added: []
  patterns:
    - "Pure gate functions (verify(distDir, opts) -> errors[], lintPermissions(distDir, perms) -> {errors, warnings}) tested against synthetic fixtures rather than a real build, keeping the suite fast and deterministic"
    - "Zero-npm-dependency scripts — only node:fs, node:path, node:url — to remove supply-chain surface from build-gate code (threat T-01-04)"
key-files:
  created:
    - scripts/verify-dist.mjs
    - scripts/lint-permissions.mjs
    - tests/build/verify-dist.test.ts
    - tests/build/lint-permissions.test.ts
    - tests/fixtures/dist-samples/valid-local/manifest.json
    - tests/fixtures/dist-samples/valid-store/manifest.json
    - tests/fixtures/dist-samples/invalid-key-in-store/manifest.json
    - tests/fixtures/dist-samples/invalid-missing-key/manifest.json
    - tests/fixtures/dist-samples/invalid-extra-permission/manifest.json
    - tests/fixtures/dist-samples/invalid-host-permission/manifest.json
    - tests/fixtures/dist-samples/invalid-missing-rule-file/manifest.json
    - tests/fixtures/bundle-samples/empty-stubs/some.js
    - tests/fixtures/bundle-samples/undeclared-namespace/some.js
    - tests/fixtures/bundle-samples/declared-and-used/some.js
  modified: []
decisions:
  - "Declared-but-unused chrome.* permission is a warning, never a hard error — this phase's own content/background/popup stubs are empty (export {};), so a stricter rule would fail this very phase's own build"
  - "runGate()'s stale-zip deletion on failure implemented in Task 1 rather than deferred, resolving RESEARCH.md Open Question 1 at three lines of cost"
metrics:
  duration: "2min"
  completed: 2026-08-14
status: complete
actuals:
  tokens: 2263
  tasks: 2
  commits: 4
---

# Phase 01 Plan 03: Build-Time Manifest and Permission Gate Summary

TDD-built pure-function gates enforcing DIST-02 (exact `permissions`/`host_permissions` set) and DIST-03 (`key` field divergence between local and store manifests) as automated invariants, plus a cross-check that flags any `chrome.*` namespace called in a bundle but not declared in the manifest's permissions.

## What Was Built

**`scripts/verify-dist.mjs`** — `verify(distDir, { expectKey })` reads `manifest.json` from `distDir` and returns an array of error strings covering:
- `key` field presence/absence mismatched against `expectKey`
- `permissions` array not exactly `['declarativeNetRequest', 'storage']`
- `host_permissions` array not exactly `['*://*.youtube.com/*']`
- any `declarative_net_request.rule_resources[].path` that does not exist on disk relative to `distDir`

`runGate()` is the CLI entrypoint: runs `verify()` against `dist/local` (expecting a `key`) and `dist/store` (expecting none), deletes any stale `release/*.zip` if errors are found, and exits non-zero on failure. Not yet wired into `npm run build` — that happens in Plan 01-05 per the threat register.

**`scripts/lint-permissions.mjs`** — `lintPermissions(distDir, manifestPermissions)` walks all `.js` files under `distDir`, regex-scans for `chrome.<namespace>.` call sites, and cross-references them against a `PERMISSION_TO_NAMESPACE` map (currently `storage` → `chrome.storage`, `declarativeNetRequest` → `chrome.declarativeNetRequest`). Returns `{ errors, warnings }`:
- **error**: a bundle calls a `chrome.*` namespace with no manifest permission declaring it
- **warning**: a manifest permission is declared but no call site exists yet (expected for this phase's empty stubs — never a build failure)

`runGate()` runs `lintPermissions()` against both `dist/local` and `dist/store`, logging warnings and failing only on errors.

Both scripts import only Node built-ins (`node:fs`, `node:path`, `node:url`) — zero runtime npm dependencies, per threat T-01-04's disposition.

## Test Coverage

- `tests/build/verify-dist.test.ts` — 7 tests, one per behavior in the plan: valid local, valid store, key-present-when-not-expected, key-missing-when-expected, extra permission, wrong host_permissions, missing rule_resources file.
- `tests/build/lint-permissions.test.ts` — 3 tests: empty-stubs bundle produces no errors and at least one warning per declared permission; an undeclared `chrome.tabs` call site produces an error mentioning `chrome.tabs`; a declared-and-used `chrome.storage` call site produces no errors.
- All 7 fixture manifests under `tests/fixtures/dist-samples/` and all 3 fixture bundles under `tests/fixtures/bundle-samples/` are minimal, hand-authored JSON/JS fragments — not real CRXJS build output — keeping the suite fast and independent of a real build.

`npx vitest run tests/build/verify-dist.test.ts tests/build/lint-permissions.test.ts` — 10/10 passing.

## TDD Gate Compliance

Both tasks followed RED → GREEN:
- `test(01-03): add failing test for verify-dist manifest gate` (df7ef75) — confirmed failing via module-not-found before `scripts/verify-dist.mjs` existed
- `feat(01-03): implement verify-dist manifest gate` (0062cdc) — confirmed all 7 tests passing
- `test(01-03): add failing test for lint-permissions gate` (781908c) — confirmed failing via module-not-found before `scripts/lint-permissions.mjs` existed
- `feat(01-03): implement lint-permissions gate` (fd88e0d) — confirmed all 3 tests passing, and both suites together still pass (10/10)

No REFACTOR commit was needed — both implementations matched the plan's specified code with no cleanup required after GREEN.

## Deviations from Plan

None — plan executed exactly as written. Fixture contents, implementation code, and test behaviors all match the plan's `<action>` blocks verbatim.

## Threat Model Notes

- **T-01-01** (Elevation of Privilege — permission over-grant): mitigated by `verify()`'s exact-match check on `permissions`, unit-tested here (Task 1). Not yet wired into `npm run build`'s exit code — deferred to Plan 01-05 per the plan's threat register.
- **T-01-02** (Spoofing — `key` field divergence): mitigated by `verify()`'s independent `key` re-check on `dist/store/manifest.json`, unit-tested here (Task 1).
- **T-01-04** (Tampering — supply-chain risk in the gate scripts themselves): accepted disposition confirmed — both scripts import only `node:fs`, `node:path`, `node:url`, zero npm runtime dependencies.

No new threat surface was introduced beyond what the plan's threat register already covered — omitting a Threat Flags section.

## Self-Check: PASSED

Files verified present on disk:
- FOUND: scripts/verify-dist.mjs
- FOUND: scripts/lint-permissions.mjs
- FOUND: tests/build/verify-dist.test.ts
- FOUND: tests/build/lint-permissions.test.ts
- FOUND: tests/fixtures/dist-samples/valid-local/manifest.json
- FOUND: tests/fixtures/dist-samples/valid-store/manifest.json
- FOUND: tests/fixtures/dist-samples/invalid-key-in-store/manifest.json
- FOUND: tests/fixtures/dist-samples/invalid-missing-key/manifest.json
- FOUND: tests/fixtures/dist-samples/invalid-extra-permission/manifest.json
- FOUND: tests/fixtures/dist-samples/invalid-host-permission/manifest.json
- FOUND: tests/fixtures/dist-samples/invalid-missing-rule-file/manifest.json
- FOUND: tests/fixtures/bundle-samples/empty-stubs/some.js
- FOUND: tests/fixtures/bundle-samples/undeclared-namespace/some.js
- FOUND: tests/fixtures/bundle-samples/declared-and-used/some.js

Commits verified in `git log --oneline --all`:
- FOUND: df7ef75 (test(01-03): add failing test for verify-dist manifest gate)
- FOUND: 0062cdc (feat(01-03): implement verify-dist manifest gate)
- FOUND: 781908c (test(01-03): add failing test for lint-permissions gate)
- FOUND: fd88e0d (feat(01-03): implement lint-permissions gate)
