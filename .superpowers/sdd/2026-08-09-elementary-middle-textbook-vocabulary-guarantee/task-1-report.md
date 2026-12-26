# Task 1 Implementation Report

## Status

`DONE_WITH_CONCERNS`

## Scope delivered

- Added the reviewed `school-core-v1` inventory in `data/school-core-vocabulary.json`.
- Added the repository-record policy evidence document in `docs/source-evidence/school-core-policy-v1.md`.
- Registered `school-core-policy-v1` as a verified `product-policy` word source.
- Added shared normalization, validation, lookup, and school-level boundaries in `scripts/school-core-vocabulary.mjs`.
- Added production contract tests and a minimal isolated fixture.
- Added `npm run check:data:school-core`.
- Did not create `data/school-core-words.json` or alter runtime dictionary generation.
- Preserved existing base data, canonical IDs, and the production textbook `unavailable` state.

The inventory contains 90 required entries. It includes the complete 12-month, 7-weekday, 4-season, and date-term calendar smoke set, plus reviewed entries in all 11 approved domains. Every entry has a reason, school-level references for elementary and middle, grades 3 through 9, and a verified word source reference.

## Commit

- `170c594` - `feat: define elementary middle school core vocabulary`

## Verification

- `npm run --silent check:data:school-core` - PASS; 90 required terms.
- `node --test tests/school-core-vocabulary.test.mjs tests/word-family-validation.test.mjs tests/coverage-validation.test.mjs` - PASS; 17 tests.
- `git diff --cached --check` - PASS before commit.

## Concerns and boundaries

- The policy source proves inclusion in the internal school-core baseline only; it does not prove appearance in every textbook. Actual textbook coverage remains separately unavailable until approved artifacts are supplied.
- The runtime contribution and dictionary generation are intentionally deferred to Task 2.
- Existing unrelated untracked files (`.playwright-mcp/`, the task plan/spec, and screenshots) were not staged or modified.

## Fix Report: Important Review Findings

### Changes

- `validateSchoolCorePayload()` now requires `school-core-policy-v1` in the payload and registry, with exact `sourceClass: "product-policy"` and `permissionEvidence.type: "repository-record"`.
- The validator now rejects a payload with zero required elementary or middle terms even when its stats are changed to match.
- Added direct production registry assertions, wrong-class/wrong-evidence mutation tests, minimum-level tests, and a valid two-level minimal fixture.

### Fix verification

- `npm run --silent check:data:school-core` - PASS; 90 required terms.
- `node --test tests/school-core-vocabulary.test.mjs tests/word-family-validation.test.mjs tests/coverage-validation.test.mjs` - PASS; 20 tests.

### Fix commit

The review fix is committed separately after the original Task 1 commit.

- `170c594` - `feat: define elementary middle school core vocabulary`
- `6b89d9b` - `fix: enforce school core policy invariants`
