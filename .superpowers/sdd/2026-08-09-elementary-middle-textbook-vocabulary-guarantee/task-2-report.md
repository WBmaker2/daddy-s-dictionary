# Task 2 Report

## Status

PASS. The approved `school-core-v1` inventory is now a deterministic searchable dictionary contribution. Existing canonical IDs and terms remain unchanged; 27 previously absent terms were allocated IDs 3490 through 3516. Runtime loader and UI files were not modified.

## Commits

- `7c06a7e` feat: generate searchable school core vocabulary

## Verification

- `node --test tests/school-core-generation.test.mjs tests/school-core-vocabulary.test.mjs tests/textbook-import.test.mjs tests/example-quality.test.mjs`: 28 passed.
- `node --test tests/check-data.test.mjs tests/coverage-baseline.test.mjs tests/example-quality.test.mjs tests/school-core-generation.test.mjs tests/textbook-import.test.mjs`: 39 passed.
- `npm run check:data:partial`: passed.
- `npm run check:data:strict`: passed.
- `npm run generate:data:school-core`: passed.
- `npm run generate:data:example-sentences`: passed.
- `npm run analyze:data`: passed.
- Consecutive `school-core-words.json` SHA-256 checks matched: `2547e8ca8af7417c702f6b31c8c11445e45c81ba2bdbb60a18673b76202679fa`.

## Generated Counts

- School-core inventory: 90 total; elementary 90; middle 90.
- New canonical records: 27, IDs 3490-3516.
- Complete merged canonical namespace: 3516 unique terms.
- Example sentences: 3516 total, one non-empty example per canonical ID.
- Official base: 3000 total, elementary 800, middle 1200, high 1000.
- Production textbook payload: 0 terms; status remains unavailable.

## Concerns

- The school-core policy is a product-policy source for required-term allocation; repository-authored meaning, pronunciation, and example fallback content is bound to the registry-approved `school-core-authored-content-v1` source. No textbook evidence was invented.
- Existing dictionary aliases that now overlap a school-core canonical term are treated as runtime collisions and excluded from the alias index; canonical search remains authoritative.
- Unrelated pre-existing worktree files remain untouched and unstaged, including the Task 1 report, plans/specs, and Task 6 screenshots.

## Review Fixes

- Status: PASS. Task 2 review findings are fixed without changing runtime/UI or textbook production scope.
- ID allocation now includes existing `school-core-words.json` IDs in the allocation ceiling and preserves the existing `3000/800/1200/1000` base statistics.
- Strict validation now checks the school-core output payload, required content source refs, and registry-approved refs; authored fallback fields use `school-core-authored-content-v1` rather than `krdict-reader`.
- Coverage analysis now derives `missingRequiredTerms` and elementary/middle missing-term lists from the required inventory and merged canonical words. The regression fixture confirms a removed `january` is reported.
- Added regression coverage for an existing school-core ID above the canonical max and for strict rejection of an unknown school-core content source ref.
- Fix commit: `f608bda` (`fix: close Task 2 vocabulary data review findings`).
- Tests: `node --test tests/school-core-generation.test.mjs tests/school-core-vocabulary.test.mjs tests/check-data-release.test.mjs tests/coverage-baseline.test.mjs tests/example-quality.test.mjs tests/textbook-import.test.mjs tests/check-data.test.mjs` -> 56 passed; `npm run check:data:partial` -> passed; `npm run check:data:strict` -> passed; analyzer -> no missing required terms; consecutive generator SHA-256 -> matched.

## Follow-up Review Fix

- Status: PASS. Existing canonical overlaps now preserve their existing `contentSourceRefs`; only newly created fallback records receive `school-core-authored-content-v1`.
- Production output check: 63 existing overlaps have 0 authored fallback content refs; 27 new records have 27 authored content refs.
- Fix commit: `58a262a` (`fix: preserve canonical vocabulary provenance`).
- Tests: focused Task 2/data suite -> 57 passed; `npm run check:data:partial` -> passed; `npm run check:data:strict` -> passed; analyzer elementary/middle missing required terms -> `[]`/`[]`; consecutive generator SHA-256 -> matched.
