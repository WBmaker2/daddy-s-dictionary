# School Vocabulary Coverage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make basic Korean school-level English vocabulary reliably searchable by adding verified word-family aliases, a licensed textbook-word import path, auditable coverage metadata, and a mobile-friendly UI that explains how a result was found.

**Architecture:** Keep `data/words.json` as the immutable canonical dictionary and append new canonical records without renumbering existing IDs. Store verified alternate forms in a separate alias index, store textbook additions separately, and validate both through source- and scope-aware manifests before the static PWA is built. Keep runtime loading resilient: canonical data is required, aliases and coverage metadata degrade with explicit status, and optional textbook additions do not make the base search unusable.

**Tech Stack:** Framework-free HTML/CSS/ES modules, Node.js built-in test runner, Playwright, service worker, Cloudflare Pages `dist-pages/` output, JSON data generated from auditable source metadata.

---

## Reference and Working Rules

- The approved design is [`docs/superpowers/specs/2026-08-07-school-vocabulary-coverage-design.md`](../../specs/2026-08-07-school-vocabulary-coverage-design.md). Do not implement a different data model without revising that design first.
- Preserve every existing canonical ID in `data/words.json`; new IDs are appended by the generator's explicit `allocationOrder`, never by sorting terms.
- Do not scrape or redistribute proprietary textbook pages. A source is importable only when its registry entry contains a public retrieval method, a stable artifact hash, license status `verified`, and permission evidence.
- Do not claim that every publisher's textbook vocabulary is covered. The UI and reports must distinguish verified coverage from unavailable or pending coverage.
- Keep new validation and UI functionality in new modules where possible. `app.js`, `styles.css`, `scripts/data-validation.mjs`, and the largest existing test files are already near or above the 500-line project limit.
- Every task is test-first: add or update a focused failing test, implement the smallest change, run the focused command, then run the relevant regression command.
- Every task ends with a small commit. Never stage `.playwright-mcp/`, `task6-desktop.png`, or `task6-mobile-390x844.png`; those are pre-existing local QA artifacts.

## Task 1: Freeze the Baseline and Vocabulary Fixtures

**Files:**

- Create `tests/fixtures/official-word-family-cases.json`.
- Create `tests/fixtures/dictionary-word-family-cases.json`.
- Create `tests/fixtures/word-alias-collisions.json`.
- Create the shared `data/source-registry.json` with the stable registry IDs referenced by alias overrides; later textbook work extends this same registry rather than introducing a second one.
- Create `scripts/analyze-word-coverage.mjs`.
- Create `tests/coverage-baseline.test.mjs`.
- Update `package.json` with an `analyze:data` script only.

- [ ] **Step 1: Define official and dictionary-verified fixture contracts**

  Add small fixtures with explicit `canonicalTerm`, `alias`, `relation`, `verificationClass`, `partOfSpeech`, `senseRef`, and `sourceRefs` fields. The official fixture must include the approved `be -> am/is/are/was/were/been/being` family and at least one irregular plural or inflection. The dictionary fixture must include `teach -> teacher` and `study -> student` as derivational cases so the source class cannot be confused with official curriculum evidence. The collision fixture must include two aliases that would incorrectly resolve to more than one canonical ID. Seed `data/source-registry.json` with the stable official and dictionary source IDs used by these fixtures, including their public links and source class, so alias generation has a real registry to resolve before the later textbook import task.

  Run:

  ```sh
  node --test tests/coverage-baseline.test.mjs
  ```

  Expected: the new test fails because the fixture files and loader do not exist yet.

- [ ] **Step 2: Add the read-only baseline analyzer**

  Implement `scripts/analyze-word-coverage.mjs` to read `data/words.json`, `data/supplemental-words.json`, `data/textbook-expressions.json`, and `data/example-sentences.json` without modifying them. Report the approved current counts: canonical `800/1200/1000`, supplemental `407`, textbook expressions `82`, merged unique `3489`, examples `3489/3489`, forms `4019`, entries with extra forms `415`, extra forms `530`, unmatched base dictionary entries `168`, and missing glosses `0`. Also report normalized duplicate keys and representative missing-family candidates such as `is`, `teacher`, and `student`.

  Run:

  ```sh
  npm run analyze:data
  ```

  Expected: a deterministic Korean/JSON summary with the current baseline values and no data-file writes.

- [ ] **Step 3: Turn the approved baseline into regression tests**

  In `tests/coverage-baseline.test.mjs`, assert the current counts, immutable positive IDs, no normalized cross-file duplicates, complete example coverage, and the three representative search gaps. Keep the test independent of generated alias/textbook files so it continues to detect whether a later import actually changes the baseline.

  Run:

  ```sh
  node --test tests/coverage-baseline.test.mjs
  ```

  Expected: all baseline assertions pass after the analyzer and fixtures are present.

- [ ] **Step 4: Commit the baseline contract**

  ```sh
  git add package.json data/source-registry.json scripts/analyze-word-coverage.mjs tests/coverage-baseline.test.mjs tests/fixtures
  git commit -m "test: define school vocabulary coverage baseline"
  ```

  Expected: one commit containing only the baseline analyzer, fixtures, and focused tests.

## Task 2: Generate a Verified Word-Family Alias Dataset

**Files:**

- Create `data/word-family-overrides.json` as the reviewable production input for verified alias decisions.
- Create `scripts/word-family-rules.mjs`.
- Create `scripts/generate-word-aliases.mjs`.
- Create `data/word-aliases.json` as generated output.
- Create `tests/word-alias-generation.test.mjs`.
- Extend `tests/search-quality.test.mjs` only with imports or small assertions; do not grow the file into another large implementation module.
- Update `package.json` with `generate:data:aliases`.

- [ ] **Step 1: Write the alias schema and required-family tests**

  Add tests that load the production override input and assert the unified relation enum `inflection | derivation | explicit-form | related-form`, verification enum `official | dictionary-verified | product-policy`, positive canonical IDs resolved from existing data, non-empty source references, and exactly one canonical target per normalized alias. Assert that `is`, `are`, `was`, `were`, `been`, `being`, `has`, `had`, `having`, `writes`, `wrote`, `written`, `writing`, `books`, `feet`, `taller`, `tallest`, `teacher`, and `student` are represented by the expected canonical terms after generation.

  Run:

  ```sh
  node --test tests/word-alias-generation.test.mjs
  ```

  Expected: failure because the production override file, rules module, and generated payload do not exist.

- [ ] **Step 2: Add explicit, auditable family overrides**

  Populate `data/word-family-overrides.json` with the minimum high-value school families from the approved design and fixture set. The required initial families are `be -> am/is/are/was/were/been/being`, `have -> has/had/having`, `write -> writes/wrote/written/writing`, `book -> books`, `foot -> feet`, `tall -> taller/tallest`, `teach -> teacher`, and `study -> student`. Each record must identify the canonical term, alternate form, relation, verification class, part of speech, sense reference, source registry ID, and allocation order. Use official KICE/MOE evidence for official cases and mark dictionary-only derivations as `dictionary-verified`; do not upgrade a dictionary fact to official curriculum evidence.

  The override file is the source of truth for human-reviewed decisions. It must not contain duplicate normalized aliases, conflicting canonical terms, invented source IDs, or an alias that is already a different canonical term unless the collision fixture explicitly proves the policy rejects it.

- [ ] **Step 3: Implement deterministic alias generation**

  Implement `scripts/word-family-rules.mjs` with shared normalization, schema validation, collision detection, canonical lookup, and stable sort helpers. Implement `scripts/generate-word-aliases.mjs` to read `words.json` and the override input, resolve canonical IDs, preserve existing IDs, emit compact deterministic JSON, and fail closed on collisions or missing source metadata. Do not inject aliases into `words.json` or into a canonical record's `searchKeywords` array.

  Run:

  ```sh
  npm run generate:data:aliases
  node --test tests/word-alias-generation.test.mjs
  ```

  Expected: generated `data/word-aliases.json` is stable across two consecutive runs, the required aliases resolve to one canonical card, and the schema tests pass.

- [ ] **Step 4: Add search-quality regression cases**

  Add pure search assertions for exact canonical terms, exact explicit forms, exact verified aliases from every required family (`be`, `have`, `write`, `book`, `foot`, `tall`, `teach`, and `study`), Korean glosses, prefix results, contains results, and collision rejection. The expected ranking order is canonical exact, existing form exact, verified alias exact, Korean exact, prefix, then contains. Assert that an alias result returns the canonical term and match metadata rather than a duplicate result card.

  Run:

  ```sh
  node --test tests/search-quality.test.mjs tests/word-alias-generation.test.mjs
  ```

  Expected: all focused search and generator tests pass.

- [ ] **Step 5: Commit the generated alias layer**

  ```sh
  git add data/word-family-overrides.json data/word-aliases.json scripts/word-family-rules.mjs scripts/generate-word-aliases.mjs tests/word-alias-generation.test.mjs tests/search-quality.test.mjs package.json
  git commit -m "feat: add verified school word-family aliases"
  ```

  Expected: generated output and its deterministic input pipeline are committed together.

## Task 3: Integrate Alias Search and Runtime Status Safely

**Files:**

- Create `lib/alias-index.js`.
- Create `lib/search-match-details.js`.
- Create `lib/dictionary-runtime-metadata.js` if the metadata contract would otherwise enlarge `lib/dictionary-logic.js` or `app.js` beyond the project limit.
- Update `lib/dictionary-logic.js`, `lib/app-startup.js`, and `app.js` with small integration changes only.
- Update `tests/app-startup.test.mjs`, `tests/search-quality.test.mjs`, and create `tests/alias-index.test.mjs` plus `tests/dictionary-runtime-metadata.test.mjs` where needed.

- [ ] **Step 1: Specify the runtime return contract in tests**

  Add tests for `loadDictionaryData()` returning `{ dictionary, metadata }`, with `metadata.aliasStatus`, `aliasCount`, `coverageStatus`, `textbookStatus`, and `coverageMetadata`. Test successful alias loading, a 404 or invalid alias payload, and canonical-data failure separately. A failed alias file must leave canonical search available and set `aliasStatus: "unavailable"`; a failed required canonical file must still enter the existing recovery flow.

  Run:

  ```sh
  node --test tests/app-startup.test.mjs tests/dictionary-runtime-metadata.test.mjs
  ```

  Expected: new contract tests fail before implementation and continue to protect the required/optional boundary.

- [ ] **Step 2: Implement the normalized alias index**

  Implement `lib/alias-index.js` with a `Map<normalizedAlias, canonicalId>` plus lookup metadata. Reuse the same normalization in generation and runtime. Handle the three collision classes separately: if an alias normalizes to an existing canonical term, exclude that alias and let canonical search win; if the same alias maps to the same canonical ID with identical metadata, collapse the duplicate; if one alias maps to multiple canonical IDs, reject the alias payload as invalid instead of choosing a winner. Keep the exclusion/error reason available to validation and the data warning, never mutate canonical records, and support approved exact alias lookup without scanning every card.

- [ ] **Step 3: Extend ranked search with match details**

  Update `lib/dictionary-logic.js` so `searchWords()` returns the existing item list plus parallel `matchDetails` records shaped as `{ canonicalId, matchedTerm, source, relation, score }`. Preserve existing public callers and pagination behavior. An alias match must return one canonical item with `source: "alias"`; canonical and existing form matches must remain distinguishable.

  Run:

  ```sh
  node --test tests/search-quality.test.mjs tests/alias-index.test.mjs tests/app-logic.test.mjs
  ```

  Expected: exact searches for `is`, `teacher`, and `student` return the expected canonical cards while the existing `asset`, `유산`, prefix, pagination, and clear-search tests remain green.

- [ ] **Step 4: Wire release data and fallback statuses**

  Add `./data/word-aliases.json` to the runtime data manifest and keep release/cache version pinning consistent. Implement the policy from the design: alias payload is release-required but runtime-degradable, textbook additions are optional, and coverage metadata is unavailable rather than fabricated when its manifest fails. Preserve the current warning copy for generic optional-data failures and add a precise status only when the new UI needs to distinguish alias or coverage failure.

- [ ] **Step 5: Commit runtime alias search**

  ```sh
  git add lib/alias-index.js lib/search-match-details.js lib/dictionary-runtime-metadata.js lib/dictionary-logic.js lib/app-startup.js app.js tests/app-startup.test.mjs tests/search-quality.test.mjs tests/alias-index.test.mjs tests/dictionary-runtime-metadata.test.mjs
  git commit -m "feat: integrate verified aliases into dictionary search"
  ```

  Expected: one commit with no UI-only changes and with canonical fallback behavior covered by tests.

## Task 4: Add Textbook Import, Source Registry, and Coverage Manifest

**Files:**

- Update the shared `data/source-registry.json` with textbook artifact entries.
- Create `data/textbook-words.json`.
- Create `data/coverage-manifest.json`.
- Create `tests/fixtures/verified-textbook-artifact.json` with a tiny synthetic, non-copyrighted term list and explicit `artifactId`, `scopeId`, `term`, `gloss`, `partOfSpeech`, `allocationOrder`, and `contentSourceRefs` fields. Each imported term must include `contentSourceRefs.meaning`, `contentSourceRefs.pronunciation`, and `contentSourceRefs.example`.
- Create `tests/fixtures/verified-source-registry.json` with a matching public fixture URL, concrete SHA-256 values computed from the checked-in artifact bytes and committed with the fixture, `licenseStatus: "verified"`, and permission evidence.
- Create `tests/fixtures/unverified-textbook-artifact.json` for the fail-closed path.
- Create `scripts/import-textbook-corpus.mjs`.
- Create `scripts/coverage-manifest.mjs`.
- Create `scripts/source-registry-validation.mjs`.
- Create `tests/textbook-import.test.mjs` and `tests/coverage-manifest.test.mjs`.
- Update `package.json` with `import:data:textbook`.

- [ ] **Step 1: Add source and artifact contracts before importing words**

  Define source-registry records with `registryId`, title, publisher/owner, URL, retrieval method, retrieved date, license status, permission evidence, and stable artifact metadata. Define artifact records with `artifactId`, `scopeId`, `registryId`, `artifactType`, `artifactSha256`, `extractedInputSha256`, `parserVersion`, `retrievedAt`, and source link. Use the checked-in `tests/fixtures/verified-textbook-artifact.json` and `tests/fixtures/verified-source-registry.json` as the successful import contract; compute the exact hashes once while creating the fixture, commit those concrete values, and have tests recompute them to detect drift. The documented CLI command must work directly against the committed fixture with no preparation step. Keep unknown or pending historical sources out of new verified coverage claims.

  Run:

  ```sh
  node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs
  ```

  Expected: contract tests fail until the registry, manifest, and validator modules are implemented.

- [ ] **Step 2: Implement fail-closed source validation**

  Implement `scripts/source-registry-validation.mjs` so import rejects missing URLs, missing hashes, `licenseStatus` other than `verified`, or absent permission evidence. Validate that every imported term points to an existing registry and artifact, and that hashes are recomputed from the exact input bytes. Do not infer permission from a search result, a retailer page, or a textbook title alone. The unverified fixture must prove that the rejection happens before any output file is written.

- [ ] **Step 3: Implement append-only textbook import**

  Implement `scripts/import-textbook-corpus.mjs` to accept `--source`, `--registry`, and `--output` paths, normalize terms, require `contentSourceRefs.meaning`, `contentSourceRefs.pronunciation`, and `contentSourceRefs.example`, deduplicate against canonical/base/supplemental/alias namespaces, allocate new positive IDs after the current maximum using explicit `allocationOrder`, and write the requested output. The importer must be deterministic, preserve source references, and reject a collision rather than silently overwriting a canonical word. The checked-in verified fixture must import successfully to a temporary output path; the unverified fixture must fail without changing repository data.

  Run:

  ```sh
  npm run import:data:textbook -- --help
  npm run import:data:textbook -- --source tests/fixtures/verified-textbook-artifact.json --registry tests/fixtures/verified-source-registry.json --output /tmp/textbook-words.fixture.json
  ```

  Expected: `--help` describes the three required paths; the verified fixture produces stable append-only records in `/tmp`, the unverified fixture is rejected, and no real copyrighted textbook artifact is added to the repository merely to make this command pass.

- [ ] **Step 4: Generate and validate coverage denominators**

  Implement `scripts/coverage-manifest.mjs` to emit `data/coverage-manifest.json` with scopes containing `artifacts[]`, `termInventory[]`, `expectedArtifacts`, `coveredArtifacts`, `coverageRatio`, `expectedTermCount`, `coveredTermCount`, and `termCoverageRatio`. The term inventory is the expected denominator, keyed by `scopeId + normalizedTerm`; artifact coverage is keyed by `scopeId + artifactId`. Recompute all counts and ratios from arrays in the validator rather than trusting stored numbers. Record `0` or `unavailable` explicitly for scopes with no approved artifact; never display a fabricated 100%.

  Run:

  ```sh
  node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs
  npm run check:data:strict
  ```

  Expected: missing terms, duplicate inventory entries, stale hashes, and false 100% coverage fixtures fail; the valid manifest passes.

- [ ] **Step 5: Commit the auditable textbook pipeline**

  ```sh
  git add data/source-registry.json data/textbook-words.json data/coverage-manifest.json scripts/import-textbook-corpus.mjs scripts/coverage-manifest.mjs scripts/source-registry-validation.mjs tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs package.json
  git commit -m "feat: add auditable textbook coverage imports"
  ```

  Expected: the committed data contains only approved or explicitly unavailable coverage states, with no proprietary raw textbook pages.

## Task 5: Compose Data Validation and Publish the Baseline Report

**Files:**

- Create `scripts/word-family-validation.mjs`.
- Create `scripts/coverage-validation.mjs`.
- Create `tests/word-family-validation.test.mjs` and `tests/coverage-validation.test.mjs`.
- Update `scripts/data-validation.mjs` only to compose the new validators and expected statistics; do not append large validation implementations to this already-large file.
- Update `scripts/check-data.mjs` and `tests/check-data-cli.test.mjs` as needed.
- Create `reports/school-vocabulary-baseline.json`.
- Create `docs/reports/2026-08-07-school-vocabulary-baseline.md`.

- [ ] **Step 1: Write validator tests for all release invariants**

  Cover canonical ID immutability, alias schema and collisions, source registry integrity, artifact/input hashes, term-inventory omissions, duplicate normalized terms, textbook category shape, expected stats, and the distinction between `official`, `dictionary-verified`, and `product-policy`. Add a fixture proving a manifest cannot claim full term coverage when `termInventory[]` contains an uncovered term.

  Run:

  ```sh
  node --test tests/word-family-validation.test.mjs tests/coverage-validation.test.mjs
  ```

  Expected: the new tests fail before the composed validators exist.

- [ ] **Step 2: Implement split validators and compose them**

  Put alias-specific checks in `scripts/word-family-validation.mjs` and manifest/source checks in `scripts/coverage-validation.mjs`. Make `scripts/data-validation.mjs` load the new files and merge their errors and summary fields with the existing dataset checks. Update strict mode so release data requires valid aliases and a valid coverage manifest, while partial mode still supports intentionally missing optional data for local recovery tests.

- [ ] **Step 3: Generate a deterministic baseline report**

  Extend `scripts/analyze-word-coverage.mjs` to write the JSON machine report and a short Markdown report containing current totals, alias coverage added, textbook scope status, unavailable-source caveats, and the next importable scope. Ensure the report explains that coverage is based only on registered artifacts and does not assert all-publisher completeness.

  Run:

  ```sh
  npm run analyze:data
  node --test tests/word-family-validation.test.mjs tests/coverage-validation.test.mjs tests/check-data-cli.test.mjs
  npm run check:data:strict
  ```

  Expected: the report is reproducible, strict validation passes on the repository data, and partial-mode tests retain their existing behavior.

- [ ] **Step 4: Commit the data quality gate**

  ```sh
  git add scripts/word-family-validation.mjs scripts/coverage-validation.mjs scripts/data-validation.mjs scripts/check-data.mjs tests/word-family-validation.test.mjs tests/coverage-validation.test.mjs tests/check-data-cli.test.mjs reports/school-vocabulary-baseline.json docs/reports/2026-08-07-school-vocabulary-baseline.md
  git commit -m "test: enforce auditable vocabulary coverage"
  ```

  Expected: data-generation changes cannot bypass alias, source, or coverage validation.

## Task 6: Surface Coverage Status and Improve the Search UI

**Files:**

- Create `lib/coverage-summary.js` and `styles/coverage.css`.
- Update `index.html`, `app.js`, `lib/dom-contract.js`, and `scripts/build-pages.mjs`.
- Update `sw.js` to precache the new stylesheet and new release data files according to required/optional policy.
- Create `tests/coverage-ui.test.mjs`.
- Update `tests/app-dom-contract.test.mjs` only with focused selector assertions.
- Update `tests/e2e/search-flow.spec.mjs` with alias, textbook filter, warning, focus, and mobile assertions.

- [ ] **Step 1: Add failing DOM and runtime status tests**

  Add tests for the `textbook` category option, textbook stat/badge, coverage summary fields, alias match note, `확인 불가` fallback, the `2026.08.07` update-history entry, and the required selectors for `발음 듣기` and `말하기 점검`. Include a test that the status remains understandable when textbook data is unavailable.

  Run:

  ```sh
  node --test tests/coverage-ui.test.mjs tests/app-dom-contract.test.mjs
  ```

  Expected: the new UI contract tests fail before markup and runtime rendering are added.

- [ ] **Step 2: Add coverage metadata to the page without changing search-first flow**

  Update `index.html` and `lib/dom-contract.js` with the single `textbook` filter and info-panel coverage values. Use one combined textbook category, not separate grade-level filters and not a combined middle-plus-textbook filter. Render alias results as one canonical card with a compact note such as `검색한 형태: teacher · 대표형: teach`; do not duplicate cards for alternate forms.

- [ ] **Step 3: Render resilient metadata and history entries**

  Use `lib/coverage-summary.js` to map runtime metadata to stable Korean labels. Show verified counts when available, `확인 불가` when the manifest cannot be loaded, and a clear optional-data warning when textbook additions fail. Add the dated `2026.08.07` update-history item describing school vocabulary aliases and coverage metadata. Keep existing load failure and optional-data recovery behavior intact.

- [ ] **Step 4: Add restrained educational action emphasis and mobile CSS**

  Put new alias/status styles in `styles/coverage.css` rather than growing the 947-line `styles.css`. Add a restrained `gi-pulse` aura/blink to the important `발음 듣기` and `말하기 점검` actions, ensure `prefers-reduced-motion: reduce` disables animation, and keep focus outlines visible. Add the new stylesheet to `scripts/build-pages.mjs` copying/version-pinning and to `sw.js` precache lists. Check the 360, 375, 390, and 540px layouts for no horizontal overflow and readable status text.

- [ ] **Step 5: Add browser-level behavior checks**

  Extend the Playwright flow to search `is`, `teacher`, and `student`, verify canonical labels and match notes, select `textbook`, open update history, verify keyboard focus, and check desktop/mobile overflow. Keep offline and optional-data route tests, adding alias/manifest failure routes only where they test the explicit fallback policy.

  Run:

  ```sh
  node --test tests/coverage-ui.test.mjs tests/app-dom-contract.test.mjs
  npm run test:e2e
  ```

  Expected: unit/DOM tests and all configured desktop/mobile Playwright projects pass.

- [ ] **Step 6: Commit the coverage UI**

  ```sh
  git add index.html app.js lib/dom-contract.js lib/coverage-summary.js styles/coverage.css scripts/build-pages.mjs sw.js tests/coverage-ui.test.mjs tests/app-dom-contract.test.mjs tests/e2e/search-flow.spec.mjs
  git commit -m "feat: explain school vocabulary coverage in the UI"
  ```

  Expected: UI, runtime status, build copying, offline precache, and browser coverage land together.

## Task 7: Enforce Payload, Search, and Offline Performance Budgets

**Files:**

- Create `scripts/check-performance-budgets.mjs`.
- Create `tests/performance-budgets.test.mjs` and `tests/precache-coverage.test.mjs`.
- Create `tests/e2e/search-performance.spec.mjs` for the repeatable browser timing harness.
- Update `package.json` with `check:performance` and include it in `verify`.
- Update `tests/build-pages.test.mjs` only with a small new-stylesheet fixture assertion if necessary; keep new budget logic in the new test file.
- Update `tests/service-worker-routing.test.mjs` only if an existing contract must reference the new data path; otherwise use the new focused test.

- [ ] **Step 1: Add failing budget tests**

  Test built raw UTF-8 bytes for `dist-pages/data/` are at most 6MB and service-worker data precache responses are at most 8MB. In `tests/e2e/search-performance.spec.mjs`, define the exact browser harness: clear prior marks, fill `is`, require the app to emit `performance.mark("dictionary-search-start")` before ranked search and `performance.mark("dictionary-results-rendered")` after result DOM insertion and the next animation frame, then calculate the difference between the latest matching marks. Run the spec with `npx playwright test tests/e2e/search-performance.spec.mjs --project=chromium --repeat-each=5` and assert the maximum is at most 200ms. Treat missing marks as a test failure, not a zero-duration pass.

  Run:

  ```sh
  node --test tests/performance-budgets.test.mjs tests/precache-coverage.test.mjs
  ```

  Expected: failure until the budget command, marks, and precache data set are wired.

- [ ] **Step 2: Implement the budget checker and search marks**

  Implement `scripts/check-performance-budgets.mjs` against the built output, use raw bytes rather than pretty-source sizes, and print the measured values. Add the exact `dictionary-search-start` and `dictionary-results-rendered` marks in the search/render path, with the second mark scheduled after result DOM insertion and one `requestAnimationFrame`. Ensure the alias map is built once at load time and reused for all queries. Keep the five-repeat latency assertion in the Playwright spec, not in a Node-only test that cannot observe browser rendering.

- [ ] **Step 3: Protect the service-worker asset contract**

  Assert required assets include canonical data, alias data, coverage metadata, and the new stylesheet; optional textbook additions remain optional. Assert build-time version query parameters exist for every copied runtime asset and that no stale unversioned path is left in `sw.js`.

  Run:

  ```sh
  npm run build:pages
  npm run check:performance
  node --test tests/performance-budgets.test.mjs tests/precache-coverage.test.mjs tests/build-pages.test.mjs
  npx playwright test tests/e2e/search-performance.spec.mjs --project=chromium --repeat-each=5
  ```

  Expected: the built payload and precache set stay within budget and all copied assets resolve.

- [ ] **Step 4: Commit the performance gate**

  ```sh
  git add scripts/check-performance-budgets.mjs tests/performance-budgets.test.mjs tests/precache-coverage.test.mjs tests/e2e/search-performance.spec.mjs tests/build-pages.test.mjs tests/service-worker-routing.test.mjs package.json
  git commit -m "test: enforce dictionary payload and offline budgets"
  ```

  Expected: future vocabulary growth fails loudly before deployment if it exceeds the approved size or search-time budgets.

## Task 8: Run the Full Release Gate and Browser Smoke Check

**Files:**

- Update `README.md` with the new data-generation, validation, coverage-status, and performance commands.
- Update the final dated entry in the existing update-history documentation if the repository keeps a parallel release note outside `index.html`.
- Do not add generated `dist-pages/` output to Git unless the repository's existing release workflow explicitly requires it.

- [ ] **Step 1: Run static checks and full tests**

  ```sh
  git diff --check
  node --check app.js
  node --check sw.js
  npm run test:data
  npm run check:data:strict
  npm run check:performance
  npm run build:pages
  npm run test:e2e
  npm run verify
  ```

  Expected: all commands pass; the final build contains the alias, textbook, manifest, source registry, new stylesheet, and versioned runtime modules.

- [ ] **Step 2: Perform the required visual browser smoke**

  Serve `dist-pages/` locally using the repository's existing Playwright/static-server setup. On desktop and mobile widths, manually inspect the initial search flow, visible keyboard focus, alias search result note, textbook filter, update-history placement, `gi-pulse` action emphasis, and horizontal overflow. Verify `is`, `teacher`, and `student` visually rather than relying only on unit tests.

  Expected: the first screen remains search-first, focus rings are not clipped, mobile text does not overflow, and unavailable coverage is explained without blocking canonical search.

- [ ] **Step 3: Review the complete diff and repository state**

  ```sh
  git status --short --branch
  git diff --stat HEAD~8..HEAD
  git diff --check HEAD~8..HEAD
  ```

  Expected: only intended implementation commits are present; pre-existing QA artifacts remain untracked and are not included.

- [ ] **Step 4: Commit documentation and prepare release**

  ```sh
  git add README.md docs/reports/2026-08-07-school-vocabulary-baseline.md
  git commit -m "docs: document school vocabulary coverage release gate"
  ```

  Expected: documentation is committed separately from functional implementation.

- [ ] **Step 5: Push and deploy only after all release evidence is green**

  Push the current branch through the repository's configured GitHub/Cloudflare Pages workflow. Do not claim deployment from a local build or a successful commit alone. After the workflow completes, open the actual Pages URL and verify HTTP 200 plus the three alias searches, textbook filter, focus behavior, mobile layout, and update history. Report the exact deployed URL and the verification result separately from build/test results.

  Expected: the release report contains commit SHA, workflow/run evidence, deployed URL, and live browser evidence; if any gate fails, stop without claiming deployment.

## Final Acceptance Checklist

- [ ] `is`, `are`, `was`, `were`, `been`, `being`, `teacher`, and `student` each resolve to the intended canonical card.
- [ ] `has`, `had`, `having`, `writes`, `wrote`, `written`, `writing`, `books`, `feet`, `taller`, and `tallest` each resolve to the intended canonical card.
- [ ] Alias results show the searched form and representative form without duplicate cards.
- [ ] Official and dictionary-verified evidence remain visibly and structurally distinct.
- [ ] Existing canonical IDs and current search/pagination behavior remain stable.
- [ ] Textbook additions are imported only from verified sources and are exposed through one `textbook` filter.
- [ ] Coverage ratios are recomputed from artifact and term-inventory arrays; missing coverage is never represented as a false 100%.
- [ ] Alias, textbook, and manifest load failures degrade according to the approved runtime policy.
- [ ] `업데이트 내역` includes the `2026.08.07` improvement entry.
- [ ] Important education actions have `gi-pulse` emphasis with reduced-motion support and visible keyboard focus.
- [ ] Data bytes, precache bytes, alias-search latency, and mobile overflow pass their budgets.
- [ ] Full tests, build, browser smoke, push, and live deployment verification are separately evidenced.
