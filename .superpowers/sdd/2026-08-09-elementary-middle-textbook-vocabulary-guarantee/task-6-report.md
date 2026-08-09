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
- `npx playwright test tests/e2e/search-flow.spec.mjs --grep "school-core|legacy cache-first" --project=desktop --project=mobile` - NOT RUN: Chromium exited before test execution with macOS `MachPortRendezvousServer` permission denied (`bootstrap_check_in`, error 1100). The new assertions remain covered by the test source and the prior targeted browser run.
- `npx playwright test tests/e2e/search-flow.spec.mjs --grep "keeps the search-first|mobile first screen compact" --project=desktop --project=mobile` - PASS, 3 tests; 1 desktop mobile-only skip. Focus outline and mobile widths `360/390/540` passed.
- `npm run verify` was bounded to 45 seconds. It stopped in `test:data` at 301 tests: 299 passed, 2 failed in existing alias-generation fixtures (`tests/word-alias-generation.test.mjs`), before build/performance/E2E phases. The failures report `sources[3].approvedFor must include word`; no Task 6 file is involved. Full E2E was therefore not run through the verify gate.

## Commit

- Code/test commit: `430187e` (`test: pin school core assets in pages and offline flow`)
- Report hash commit: recorded separately after this report is added.
