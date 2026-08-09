# Task 6 Report: Build, Offline, Mobile, and Browser Verification

## Summary

- Added `school-core-words.json` and `source-registry.json` to the service-worker required precache contract.
- Kept `textbook-words.json` optional while production textbook scope remains unavailable.
- Preserved build traversal: `scripts/build-pages.mjs` already recursively copies and version-pins every data JSON file, so no build-script change was needed.
- Added browser contracts for case-insensitive `january` search, elementary/middle school-core filtering, school-core badge visibility without a textbook badge, focus outline, and narrow-layout overflow.
- Strengthened the case-insensitive search contract to compare `data-word-id` across `january`, `January`, and `JANUARY`.
- Extended the legacy/offline browser flow to search cached `january` data and verify its Korean meaning and school-core badge after offline reload.
- Added an activation regression for deleting old release caches; existing service-worker routing tests already cover optional install continuation and required install failure.
- Updated the existing result-count fixture from `1,597` to the observed `1,613` after the approved school-core additions.

## Changed Files

- `sw.js`
- `tests/build-pages.test.mjs`
- `tests/precache-coverage.test.mjs`
- `tests/e2e/search-flow.spec.mjs`

No UI source, data generator/importer, coverage manifest generator, source-registry validator, or production textbook data was changed.

## Verification

- `node --test tests/build-pages.test.mjs tests/precache-coverage.test.mjs tests/performance-budgets.test.mjs` - PASS after review fixes, including activation cache deletion.
- `npm run build:pages` - PASS.
- `npm run check:performance` - PASS. Data payload `2,780,424` bytes (2.65 MiB / 6 MiB); service-worker precache `3,842,938` bytes (3.66 MiB / 8 MiB).
- `npx playwright test tests/e2e/search-flow.spec.mjs --grep "school-core|legacy cache-first" --project=desktop --project=mobile` - PASS, 6 tests (desktop 3, mobile 3). This includes offline reload, `january`, Korean meaning `1월`, and the elementary school-core badge.
- `npx playwright test tests/e2e/search-flow.spec.mjs --grep "keeps the search-first|mobile first screen compact" --project=desktop --project=mobile` - PASS, 3 tests; 1 desktop mobile-only skip. Focus outline and mobile widths `360/390/540` passed.
- `npx playwright test tests/e2e/search-flow.spec.mjs --project=desktop --project=mobile` - 24 tests: 21 passed, 2 failed, 1 skipped. The two failures are the pre-existing alias-flow expectation `teacher -> teach` in `tests/e2e/search-flow.spec.mjs:79`; the changed badge assertions and all Task 6 school-core/offline tests pass.
- `npm run verify` remains subject to the existing alias-generation fixture failures (`tests/word-alias-generation.test.mjs`, `sources[3].approvedFor must include word`); these are residual risk outside the Task 6 change. Task 6 targeted E2E is passing and is not being marked complete on a failed targeted run.

## Commit

- Code/test commit: `033f546` (`test: scope school core badge assertions`)
- Earlier Task 6 implementation commit: `430187e` (`test: pin school core assets in pages and offline flow`)
- Report hash commit: recorded separately after this correction is added.

## Whole-Branch Corrective Review

- Corrective code/test commit: `b8da824`.
- Focused corrective report: `.superpowers/sdd/2026-08-09-elementary-middle-textbook-vocabulary-guarantee/whole-branch-corrective-report.md`.
- Report SHA-256: `10b92b1eb4ed08fcc1db4ddba069aa19c231924bbb3e9aa215e038ca237b0985`.
- The prior `teacher -> teach` E2E expectation was corrected to the intended school-core canonical `teacher` result; full search-flow is now `23 passed, 1 skipped, 0 failed` across desktop/mobile.
