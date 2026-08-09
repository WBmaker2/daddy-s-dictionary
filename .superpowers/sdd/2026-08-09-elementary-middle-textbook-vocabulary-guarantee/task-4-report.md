# Task 4 Report: Verified Textbook Import Boundary

## Summary

- Implemented verified textbook import classification: existing canonical/school-core terms are coverage-only, while new terms receive append-only textbook IDs.
- Required `--coverage-output` and emit deterministic registry-bound coverage input with verified status, canonical IDs, scope/artifact/source IDs, term inventory, and both SHA-256 values.
- Manifest generation now counts only explicit `status: "verified"` coverage records and preserves the production unavailable manifest.
- Synthetic fixtures contain existing `january` plus new `lantern`; production textbook data and source registry remain unchanged.

## Changed Files

- `scripts/import-textbook-corpus.mjs`
- `scripts/coverage-manifest.mjs`
- `scripts/coverage-validation.mjs`
- `scripts/source-registry-validation.mjs`
- `tests/textbook-import.test.mjs`
- `tests/coverage-manifest.test.mjs`
- `tests/fixtures/verified-textbook-artifact.json`
- `tests/fixtures/verified-source-registry.json`

## Tests

- `npm run import:data:textbook -- --source tests/fixtures/verified-textbook-artifact.json --registry tests/fixtures/verified-source-registry.json --output /tmp/verified-textbook-words.json --coverage-output /tmp/verified-textbook-coverage-input.json` PASS: 1 new term, 1 coverage-only term.
- `node scripts/coverage-manifest.mjs --input /tmp/verified-textbook-coverage-input.json --output /tmp/verified-coverage-manifest.json` PASS: artifact ratio `1`, term ratio `0.5`.
- `node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs tests/coverage-validation.test.mjs` PASS.
- `node --test tests/coverage-index.test.mjs` PASS.
- `node --check scripts/import-textbook-corpus.mjs scripts/coverage-manifest.mjs scripts/coverage-validation.mjs scripts/source-registry-validation.mjs` PASS.

## Commit

- Commit: `b0d43ea` (`fix: verify textbook coverage without duplicate terms`)

## Review Fixes

- `buildCoverageInput()` now emits one verified coverage record for every artifact term. Existing `january` resolves to canonical ID `3490`; new `lantern` receives the append-only canonical ID `3517` without creating a duplicate card. The generated manifest reports `termCoverageRatio: 1`.
- Import output writing now stages both files and rolls back/restores existing targets when the second replacement fails. The regression test confirms old contents remain and no `.tmp` or `.bak` artifacts remain. This is process-error rollback, not a claim of crash-level cross-filesystem atomicity.
- Verified coverage validation now requires positive canonical IDs, matching `registryId`/`sourceId`, concrete artifact and extracted-input SHA-256 values, and registry-bound source/artifact metadata. Coverage validation proves both existing and new canonical IDs resolve to matching normalized terms.

## Review Fix Tests

- `npm run import:data:textbook -- --source tests/fixtures/verified-textbook-artifact.json --registry tests/fixtures/verified-source-registry.json --output /tmp/verified-textbook-words.json --coverage-output /tmp/verified-textbook-coverage-input.json` PASS: 1 new textbook term and 2 verified coverage terms.
- `node scripts/coverage-manifest.mjs --input /tmp/verified-textbook-coverage-input.json --output /tmp/verified-coverage-manifest.json` PASS: `termCoverageRatio` is `1`.
- `node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs tests/coverage-validation.test.mjs` PASS: 34 tests.
- `node --test tests/coverage-index.test.mjs` PASS: 14 tests.
- Syntax checks, `git diff --check`, and production unavailable data diff checks PASS.

## Review Fix Commit

- Commit: `852727a` (`fix: complete textbook coverage transaction boundary`)

## Final Scoped P1 Fix

- `buildCoverageInput()` now treats the final `buildImportedPayload()` payload as authoritative for new-term IDs. Input term fields cannot override IDs, and every artifact term must resolve to exactly one positive integer payload or matched canonical ID whose mapped word normalizes to the coverage term.
- Missing IDs, duplicate payload normalized terms or IDs, mismatched payload words, and missing mappings fail before output mutation.
- Existing `january` coverage and new `lantern` coverage remain present with `termCoverageRatio: 1`; no duplicate `january` textbook card is created.

## Final P1 Tests

- `npm run import:data:textbook -- --source tests/fixtures/verified-textbook-artifact.json --registry tests/fixtures/verified-source-registry.json --output /tmp/verified-textbook-words.json --coverage-output /tmp/verified-textbook-coverage-input.json` PASS: 1 new textbook term and 2 verified coverage terms.
- `node scripts/coverage-manifest.mjs --input /tmp/verified-textbook-coverage-input.json --output /tmp/verified-coverage-manifest.json` PASS: `termCoverageRatio` is `1`.
- `node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs tests/coverage-validation.test.mjs` PASS: 35 tests.
- `node --test tests/coverage-index.test.mjs` PASS: 14 tests.
- Syntax checks, `git diff --check`, production unavailable data checks, and line-count checks PASS.

## Final P1 Commit

- Commit: `5d84abc` (`fix: bind textbook coverage IDs to final payload`)
