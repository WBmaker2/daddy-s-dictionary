# Task 5 Report: Strict Data Contracts and Separate Coverage Reports

## Summary

- Strict validation now requires and validates both `school-core-vocabulary.json` and `school-core-words.json`.
- Generated school-core records are checked against normalized inventory terms, elementary/middle levels, grades 3-9, approved domains, source tier/policy evidence, searchable metadata, IDs, duplicates, stats, and registry-approved meaning/pronunciation/example content refs.
- The merged canonical graph preserves base stats `3000/800/1200/1000` and existing IDs, includes school-core in alias/snapshot/example validation, and enforces one non-empty example for every school-core record.
- Reports now expose independent `schoolCoreCoverage` and `textbookScopeCoverage` fields. Current school-core is `90/90` searchable and textbook scope is `unavailable` with `0` artifacts and `0` terms.
- Textbook coverage remains fail-closed for false 100% claims, unknown/stale references, invalid hashes, missing artifacts, and product-policy sources used as textbook provenance.
- README and the dated baseline report use the current counts and do not claim nationwide textbook completeness.

## Changed Files

- `scripts/base-data-validation.mjs`
- `scripts/data-validation.mjs`
- `scripts/example-data-validation.mjs`
- `scripts/school-core-vocabulary.mjs`
- `scripts/coverage-validation.mjs`
- `scripts/analyze-word-coverage.mjs`
- `tests/check-data-release.test.mjs`
- `tests/check-data.test.mjs`
- `tests/coverage-baseline.test.mjs`
- `tests/coverage-validation.test.mjs`
- `tests/word-family-validation.test.mjs`
- `README.md`
- `docs/reports/2026-08-07-school-vocabulary-baseline.md`
- `reports/school-vocabulary-baseline.json`

## Verification

- `node --test tests/coverage-baseline.test.mjs tests/check-data.test.mjs tests/check-data-cli.test.mjs tests/check-data-release.test.mjs` - PASS, 32 tests.
- `npm run check:data:partial` - PASS.
- `npm run check:data:strict` - PASS.
- `npm run analyze:data` - PASS. Current merged total `3516`; school-core `90/90`; textbook `unavailable`, `0/0` artifacts and `0/0` terms.
- Focused connected tests (`coverage-validation`, school-core inventory/generation, example quality, word-family validation, and Task 5 tests) - PASS, 66 tests.
- Full `node --test` - 281 passed, 7 pre-existing/unrelated failures in Task 6 service-worker precache expectations and alias-generation fixtures; no Task 5 focused failure.

## Commit

- Commit: `test: enforce school core vocabulary coverage`
- Hash: `23e5844`

## Review Fixes

- Analyzer searchable coverage now intersects required inventory terms by normalized canonical word; extra generated terms cannot compensate for missing `january`.
- School-core inventory and generated output are required in both strict and partial loading/validation modes. Partial mode still permits optional supporting/textbook data to be unavailable when the core baseline is complete.
- Required inventory terms must equal generated core `word`; forms alone no longer satisfy coverage. Existing base canonical word/forms/category and IDs remain preserved in the merged validation graph.
- The duplicate graph now includes school-core cross-dataset and internal collisions. Production remains `90/90`, with base stats unchanged.
- Generated existing core records receive registry-approved content refs when missing, and the output uses required canonical words for `student`, `tired`, and `hungry`.

## Review Verification

- Exact brief verification: focused command PASS, 36 tests; `npm run check:data:partial` PASS; `npm run check:data:strict` PASS; `npm run analyze:data` PASS.
- Connected regression suite: PASS, 70 tests.
- Review fix commit: `30cb26e`

## Follow-up Review Fix

- Partial validation now fails closed when `source-registry.json` is unavailable, because school-core provenance cannot be verified without it.
- Regression coverage removes the source registry from a temporary partial fixture and asserts validation failure with the school-core provenance error.
- Focused validation tests: PASS, 25 tests.
- `npm run check:data:partial`: PASS.
- `npm run check:data:strict`: PASS.
- `npm run analyze:data`: PASS. School-core remains `90/90`; textbook scope remains `unavailable`, `0/0` artifacts and `0/0` terms.
- Code fix commit: `74f6af5`.

## Final Review Fix

- `scripts/word-family-validation.mjs` now reports null and non-object source-registry entries as structured errors without allowing `TypeError` to escape in partial or strict validation paths.
- Added a direct regression test covering both null and non-object registry entries.
- Restored `scripts/generate-school-core-words.mjs` to the Task 5 기준 commit `1cd6e99`; generated data and validation checks remain unchanged.
- Final focused tests: PASS, 51 tests.
- Null registry direct fixture: PASS; no `TypeError` or property-access exception.
- `npm run check:data:partial`: PASS.
- `npm run check:data:strict`: PASS.
- `npm run analyze:data`: PASS. School-core remains `90/90`; textbook scope remains `unavailable`, `0/0` artifacts and `0/0` terms.
- Fix commit: `cb131ff`.

## Coverage Registry Source Follow-up

- `scripts/coverage-validation.mjs` now filters null/non-object source and artifact entries before indexing them and records malformed registry sources as structured validation errors.
- `validateCoverageData` avoids re-entering the shared manifest validator with a malformed source registry, preventing raw `TypeError` messages in partial and strict paths.
- Added a regression test covering both `null` and string source entries through the full coverage validation call.
- `generate-school-core-words.mjs` remains identical to the Task 5 기준 commit `1cd6e99`.
- Focused coverage and word-family tests: PASS, 17 tests.
- `npm run check:data:partial`: PASS.
- `npm run check:data:strict`: PASS.
- `npm run analyze:data`: PASS. School-core remains `90/90`; textbook scope remains `unavailable`, `0/0` artifacts and `0/0` terms.
- Fix commit: `46dc77a`.

## Final Registry Shape Fix

- `validateCoverageData` now fails closed with structured `source registry: required` or `sources must be an array` errors when the registry shape is missing or invalid, while preserving manifest and coverage error collection.
- `validateWordFamilyData` and its payload-source comparison path now guard missing, non-object, non-array, null, and string registry entries without leaking `TypeError` exceptions.
- Added `assert.doesNotThrow` regressions for coverage registry `null`, coverage `sources: "bad"`, and word-family registry `sources: "bad"` or `null`.
- `generate-school-core-words.mjs` remains identical to Task 5 기준 commit `1cd6e99`.
- Verification: focused coverage/word-family tests 20 passed; `npm run check:data:partial`, `npm run check:data:strict`, and `npm run analyze:data` passed. School-core remains `90/90`; textbook scope remains `unavailable`, `0/0` artifacts and `0/0` terms.
- Fix commit: `4997b03`.

## Coverage Registry Collection Shape Fix

- `validateTextbook`, coverage artifact lookup, and manifest source/artifact lookup now only call `filter`/`map` when the corresponding registry collection is an array.
- Added a direct `validateCoverageData({ registry: { sources: "bad", artifacts: "bad" } })` regression with `assert.doesNotThrow`, `ok: false`, and structured errors.
- `word-family-validation.mjs` defensive handling and `generate-school-core-words.mjs` baseline identity remain unchanged.
- Verification: focused coverage/word-family tests 21 passed; `npm run check:data:partial`, `npm run check:data:strict`, and `npm run analyze:data` passed. School-core remains `90/90`; textbook scope remains `unavailable`, `0/0` artifacts and `0/0` terms.
- Code fix commit: `0f3ce35`.

## Coverage Registry Artifact Shape Fix

- `validateCoverageData`와 `validateWordFamilyData`가 registry `artifacts` 배열과 각 항목의 object shape를 먼저 검증하도록 보강했습니다.
- malformed `sources` 또는 `artifacts`가 있으면 shared `validateRegistry`와 후속 manifest artifact lookup을 호출하지 않아 내부 `TypeError`가 errors에 누출되지 않습니다.
- `null`, 문자열, 숫자 artifact 항목에 대해 `assert.doesNotThrow`, `ok: false`, `artifacts[INDEX] must be an object`, 내부 TypeError 부재를 확인하는 회귀 테스트를 추가했습니다.
- `scripts/generate-school-core-words.mjs`는 Task 5 기준 커밋 `1cd6e99`와 동일합니다.
- Verification: focused coverage/word-family tests 23 passed; `npm run check:data:partial`, `npm run check:data:strict`, `npm run analyze:data` passed. School-core remains `90/90`; textbook scope remains `unavailable`, `0/0` artifacts and `0/0` terms; baseline stats remain `3000/800/1200/1000`.
- Code fix commit: `3931264`.
