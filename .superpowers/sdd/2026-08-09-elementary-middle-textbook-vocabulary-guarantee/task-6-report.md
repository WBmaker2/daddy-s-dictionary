# Task 6 Report: Build, Offline, Mobile, and Browser Verification

## Current Verification

This section supersedes earlier intermediate review snapshots. The final review correction is code/test commit `e618fe6`; report hash documentation is committed separately.

- `npm run test:data` - PASS, 332/332 tests. The additional tests cover textbook provenance, allowed school levels and grades, required publisher/textbook/revision metadata, malformed SHA-256, malformed canonical ID, and missing artifact license fail-closed behavior.
- `npm run generate:data:aliases` - PASS; `data/word-aliases.json` has no diff.
- `npm run check:data:partial` - PASS; school-core `90/90`, textbook scope `unavailable 0/0`.
- `npm run check:data:strict` - PASS; school-core `90/90`, textbook scope `unavailable 0/0`.
- `npm run analyze:data` - PASS; school-core searchable coverage `90/90`, merged unique `3516`.
- `node --test tests/coverage-index.test.mjs tests/precache-coverage.test.mjs tests/build-pages.test.mjs tests/performance-budgets.test.mjs` - PASS, 55/55.
- `npm run build:pages` - PASS.
- `npm run check:performance` - PASS. Data payload `2,780,424` bytes (2.65 MiB / 6 MiB); service-worker precache `3,845,779` bytes (3.67 MiB / 8 MiB).
- Targeted desktop/mobile Playwright search flow - PASS, 12/12, including offline `january`, canonical ID case variants, school filters, focus/search-first flow, and unavailable textbook coverage.
- Full `tests/e2e/search-flow.spec.mjs` on desktop/mobile - PASS, 23 passed, 1 skipped, 0 failed. The skip is the intentional desktop-only mobile viewport test.
- `npm run verify` passed its data, build, and performance stages. Its repeat-E2E stage encountered the environment's macOS Mach port browser-startup permission failure; direct targeted and full search-flow runs above completed successfully, with no app assertion failures.

## Task 6 Scope

- Added `school-core-words.json` and `source-registry.json` to the service-worker required precache contract.
- Kept `textbook-words.json` optional while production textbook scope remains unavailable.
- Preserved recursive build copying and release-version pinning for data JSON files.
- Added browser contracts for case-insensitive `january` search, elementary/middle school-core filtering, school-core badge visibility without a textbook badge, focus outline, offline search, and narrow-layout overflow.
- Added service-worker activation coverage for deleting old release caches; required and optional install behavior remains covered by existing routing tests.

## Final Review Correction

- Runtime coverage now requires `sourceClass: "textbook"`, verified license, matching hashes, `approvedFor` containing `word`, allowed permission evidence (`public-url` or `repository-record`) with a non-empty ref, and non-empty scope `schoolLevels`/`gradeRefs` string arrays before creating an index entry.
- Missing or malformed provenance metadata fails closed with `valid: false`; production textbook coverage remains `unavailable` with zero artifacts and terms.
- Regression coverage is in `tests/coverage-index.test.mjs` and the implementation is in `lib/coverage-index.js`.
- Scope metadata now requires `schoolLevels` from `elementary|middle`, `gradeRefs` from `3`-`9`, a non-empty `publisher`, non-empty `textbookRefs`, and a positive integer `revisionYear`.
- `scripts/generate-example-sentences.mjs` is now a 58-line CLI entrypoint. Catalog, parsing helpers, and sentence builders are separate modules of 79, 115, and 188 lines. Regeneration preserved all 3,516 example items and stats exactly.

## Final P1 Follow-up

- A verified coverage record now requires a positive integer `canonicalId`; missing, string, zero, negative, and non-integer values never fall back to term lookup.
- The canonical ID must exist in the runtime word map and its canonical word must normalize-match the coverage term. Any violation invalidates the entire index and clears entries.
- Registered artifacts now require `licenseStatus: "verified"` explicitly. Missing or non-verified artifact licenses fail closed alongside the existing source class, source license, approval, permission evidence, and hash checks.
- Code/test commit: `62c2306`.

## Reports and Commits

- Original Task 6 implementation: `430187e`.
- Task 6 test/review corrections: `19c6474`, `033f546`.
- Whole-branch corrective code/test commit: `b8da824`.
- Final provenance code/test commits: `0425985`, `c172c0b`, `c75c38b`, `62c2306`.
- Final review P1/P2 code/test commit: `e618fe6`.
- Whole-branch corrective report: `.superpowers/sdd/2026-08-09-elementary-middle-textbook-vocabulary-guarantee/whole-branch-corrective-report.md`.
- Whole-branch corrective report SHA-256: `35a19527f75c62b9136c92a0b3e73df4fd027d593bc0f34d6199cdbb13af65e2`.

## Scope Guard

No UI source, production data, data generator/importer, coverage manifest generator, source-registry validator, service-worker implementation, user plan/spec, `.playwright-mcp/`, screenshots, or Task 1 report was staged by this correction.
