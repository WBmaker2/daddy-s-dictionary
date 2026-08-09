# Whole-Branch Corrective Review Report

## Scope

- Base review HEAD: `8e3ddfb`
- Corrective code/test commit: `b8da824`
- Final provenance code/test follow-ups: `0425985`, `c172c0b`, `c75c38b`, `62c2306`
- Final review P1/P2 follow-up code/test commit: `e618fe6`
- Repository: `/Users/kimhongnyeon/Dev/codex/daddy's-dictionary`
- Production textbook scope remains `unavailable`; no textbook terms or artifacts were added.
- The user plan/spec, `.playwright-mcp/`, Task 6 screenshots, and the pre-existing Task 1 report edit were not staged.

## Findings Closed

1. Runtime school-core merging now matches canonical IDs first and normalized canonical terms second. Existing base records retain their canonical word and ID while receiving school-core provenance metadata. Regression coverage proves IDs `1357`, `2570`, and `2731` occur once in the merged runtime result.
2. Alias source validation now requires `word` approval only for source IDs referenced by alias overrides. The content-only `school-core-authored-content-v1` source remains valid for meaning, pronunciation, and example content without becoming an alias word source.
3. Runtime textbook coverage requires `sourceClass: "textbook"`, verified license, matching hashes, `approvedFor` containing `word`, allowed permission evidence, and complete scope metadata. School levels are restricted to `elementary|middle`, grades to `3`-`9`, and publisher, textbook references, and positive revision year are required. Malformed scope metadata clears all entries and makes the index invalid.
4. The `teacher` E2E contract now intentionally expects the school-core canonical `teacher` card. The test no longer describes this result as the legacy alias `teacher -> teach` behavior.
5. Payload and school-core validators moved to `lib/dictionary-payload-validation.js`. `lib/dictionary-logic.js` is 410 lines and the new module is 114 lines. The new module is included in the service-worker required precache list and runtime module graph.
6. Runtime textbook coverage now requires a positive integer `canonicalId` that exists in the word map and normalize-matches the coverage term. Missing, malformed, or mismatched IDs fail closed without term fallback. Registered artifacts also require explicit `licenseStatus: "verified"`.
7. The 866-line example generator was split into a small CLI entrypoint plus catalog, helper, and builder modules. Every changed generator module is below 500 lines, and the regenerated `stats` and all 3,516 example items match the prior HEAD exactly.

## Verification

- `npm run test:data`: **332 passed, 0 failed**. The additional tests cover final-review provenance, allowed scope values, required publisher/textbook/revision metadata, malformed SHA-256, malformed canonical ID, and missing artifact license regressions.
- `npm run generate:data:aliases`: **passed**; `data/word-aliases.json` had no diff afterward.
- `npm run check:data:partial`: **passed**; base `3000/800/1200/1000`, school-core `90/90`, textbook `unavailable 0/0`.
- `npm run check:data:strict`: **passed** with the same counts and availability state.
- `npm run analyze:data`: **passed**; school-core searchable `90/90`, merged unique `3516`.
- `npm run build:pages`: **passed**.
- `npm run check:performance`: **passed**; data `2,780,424` bytes (`2.65 MiB`), precache `3,845,779` bytes (`3.67 MiB`).
- Targeted Playwright (school-core, legacy offline, search-first, canonical cards, provenance-unavailable flow; desktop/mobile): **12 passed**.
- Full `tests/e2e/search-flow.spec.mjs` desktop/mobile: **23 passed, 1 skipped, 0 failed**. The skip is the intentional desktop-only mobile viewport test.
- `npm run verify`: data, build, and performance stages passed; the repeat-E2E stage encountered the environment's macOS Mach port browser-startup permission failure. Direct targeted and full search-flow runs completed with no app assertion failures.

## Remaining State

- No push or deployment was performed.
- Code/test verification commit: `e618fe6`.
- Documentation and report hash are kept in a separate follow-up commit.
