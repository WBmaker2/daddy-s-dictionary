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
- Hash: pending until commit is created.
