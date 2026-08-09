# 초등·중등 교과서 기초 어휘 보장 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 초등 3~6학년과 중학교 1~3학년에서 필요한 기초 어휘를 별도 기준선으로 보장하고, 실제 교과서에서 확인된 범위는 출처·scope·hash와 함께 독립적으로 표시한다.

**Architecture:** 기존 교육과정 기본 3,000개와 canonical ID를 보존한다. 초·중등 필수 기준선은 `school-core-v1` 입력과 생성 payload로 관리하며, 생성된 core records는 별도 파일에 저장하되 기존 `buildMergedWords()`가 읽는 canonical namespace에 편입한다. 실제 교과서 단어는 기존 `textbook-words`와 `coverage-manifest`를 사용하되 기존 canonical과 신규 textbook term의 coverage를 canonical ID 기반으로 분리한다. 런타임은 기준선·교과서 데이터가 없어도 기본 검색을 유지하지만, strict release 검사는 필요한 파일과 provenance가 모두 맞지 않으면 실패한다.

**Tech Stack:** Framework-free HTML/CSS/ES modules, Node.js built-in test runner, Playwright, JSON data generators, Cloudflare Pages `dist-pages` output, service worker precache.

---

## Reference and Working Rules

- 승인된 설계는 [`docs/superpowers/specs/2026-08-09-elementary-middle-textbook-vocabulary-guarantee-design.md`](../specs/2026-08-09-elementary-middle-textbook-vocabulary-guarantee-design.md)이다. 설계와 다른 데이터 계층을 추가하려면 먼저 설계를 수정하고 다시 승인받는다.
- 기존 `data/words.json`의 canonical ID와 공식 통계 `3000/800/1200/1000`은 변경하지 않는다. 새 기준선 단어는 현재 전체 namespace의 최대 ID 다음에 append한다.
- `school-core-v1`의 100%는 내부에 고정한 필수 inventory의 100%다. 실제 전국 교과서 전체의 100%라고 표시하지 않는다.
- 실제 교과서 자료는 `licenseStatus: "verified"`, permission evidence, `artifactSha256`, `extractedInputSha256`, parser version, school scope가 모두 있어야 import한다. 조건이 없으면 production `textbook-words.json`은 `unavailable` 상태를 유지한다.
- 저작권 교과서 원문은 저장하지 않는다. 허가된 추출 결과와 provenance metadata만 저장한다.
- 구현은 `main`에서 직접 시작하지 않는다. `codex/elementary-middle-textbook-vocabulary` 계열 branch 또는 별도 worktree를 먼저 만든다.
- 기존에 존재하는 `.playwright-mcp/`, `task6-desktop.png`, `task6-mobile-390x844.png`는 작업 파일이 아니므로 절대 stage하지 않는다.
- 한 파일이 500줄을 넘지 않도록 신규 validation/generator/runtime 책임을 작은 모듈로 나눈다. 기존 큰 파일은 이번 기능에 필요한 연결부만 수정한다.
- 각 task는 failing test 또는 failing data contract부터 시작하고, focused test, 관련 regression test, 작은 커밋 순서로 진행한다.

## File Map

### New data and evidence

- `data/school-core-vocabulary.json`: 사람이 검토하는 `school-core-v1` 필수 inventory.
- `data/school-core-words.json`: inventory와 기존 dictionary를 병합해 만든 런타임 dictionary contribution.
- `docs/source-evidence/school-core-policy-v1.md`: 학교급·학년·학습 domain별 포함 근거와 검토 규칙.

### New generation and validation modules

- `scripts/school-core-vocabulary.mjs`: inventory schema, normalization, required-term lookup, school-level matching.
- `scripts/generate-school-core-words.mjs`: deterministic core payload generator, ID allocation, content enrichment, duplicate handling.
- `lib/coverage-index.js`: verified textbook coverage lookup by canonical ID and normalized term.
- `tests/school-core-vocabulary.test.mjs`: inventory contract and required smoke set tests.
- `tests/school-core-generation.test.mjs`: deterministic output, merge, ID, content, and collision tests.
- `tests/coverage-index.test.mjs`: coverage-to-card provenance lookup tests.
- `tests/fixtures/school-core-minimal.json`: small generator fixture for isolated tests.

### Existing files to extend

- `scripts/base-data-validation.mjs`, `scripts/data-validation.mjs`, `scripts/example-data-validation.mjs`: school-core dataset loading, canonical namespace, stats, example coverage, and strict release validation.
- `scripts/generate-example-sentences.mjs`, `scripts/analyze-word-coverage.mjs`: generated examples and report inputs.
- `scripts/import-textbook-corpus.mjs`, `scripts/coverage-manifest.mjs`, `scripts/coverage-validation.mjs`, `scripts/source-registry-validation.mjs`: existing canonical collision coverage and source fail-closed rules, including the `textbook` source class.
- `lib/dictionary-logic.js`, `lib/dictionary-runtime-metadata.js`, `lib/coverage-summary.js`, `lib/coverage-index.js`: runtime loading, category matching, core status, registry-bound coverage lookup, and coverage summary.
- `app.js`, `index.html`, `styles/coverage.css`: core/textbook provenance badges, counts, status copy, and accessible UI.
- `tests/app-startup.test.mjs`, `tests/app-logic-runtime.test.mjs`, `tests/search-quality.test.mjs`, `tests/coverage-ui.test.mjs`, `tests/coverage-validation.test.mjs`, `tests/textbook-import.test.mjs`: focused regression coverage.
- `tests/e2e/search-flow.spec.mjs`, `tests/build-pages.test.mjs`, `tests/precache-coverage.test.mjs`, `tests/performance-budgets.test.mjs`: browser, build, offline, and payload contracts.
- `data/source-registry.json`, `data/example-sentences.json`, `tests/fixtures/canonical-id-snapshot.json`, `README.md`, `docs/reports/2026-08-07-school-vocabulary-baseline.md`: provenance, generated output, documentation, and release evidence.

## Task 0: Isolate the Implementation and Freeze the Baseline

**Files:**

- Modify: none initially.
- Read: `PROJECT_CONTEXT.md`, `README.md`, approved design, current git status.
- Test: existing full verification commands.

- [ ] **Step 1: Create an isolated branch or worktree**

Run one of the following before code changes:

```sh
git switch -c codex/elementary-middle-textbook-vocabulary
```

or create a separate worktree using the repository's existing worktree convention. Confirm that the untracked QA artifacts remain outside the staged work.

- [ ] **Step 2: Record the current data baseline**

Run:

```sh
npm run analyze:data
npm run check:data:strict
```

Expected: current canonical `3000`, elementary `800`, middle `1200`, high `1000`, existing textbook scope `unavailable`, and a clean strict data result.

- [ ] **Step 3: Run the current focused search regression**

Run:

```sh
node --test tests/coverage-baseline.test.mjs tests/search-quality.test.mjs tests/textbook-import.test.mjs
```

Expected: existing tests pass and `january` remains a documented missing candidate until Task 2.

- [ ] **Step 4: Commit the baseline note only if the branch workflow requires it**

Do not modify product files for this step. If a branch baseline commit is useful, commit only an approved implementation note; otherwise continue without a commit.

## Task 1: Define and Validate the `school-core-v1` Inventory

**Files:**

- Create: `data/school-core-vocabulary.json`
- Create: `docs/source-evidence/school-core-policy-v1.md`
- Create: `scripts/school-core-vocabulary.mjs`
- Create: `tests/school-core-vocabulary.test.mjs`
- Create: `tests/fixtures/school-core-minimal.json`
- Modify: `data/source-registry.json`
- Modify: `package.json`

- [ ] **Step 1: Write the failing inventory contract tests**

In `tests/school-core-vocabulary.test.mjs`, assert that the production payload has:

- `schemaVersion: 1` and `policyVersion: "school-core-v1"`.
- unique normalized `term` values and non-empty `schoolLevels`, `gradeRefs`, `domain`, `sourceRefs`, and `reason`.
- only `elementary` and `middle` school levels and grade references from `3` through `9`.
- only the approved domain enum: `calendar`, `classroom`, `family`, `daily-life`, `action`, `state`, `place`, `transport`, `number`, `color`, and `weather`.
- no required term that is only an uppercase spelling variant of another term.
- a complete calendar smoke set: all 12 months, all 7 weekdays, all 4 seasons, `month`, `weekday`, `date`, `day`, `week`, `year`, `today`, `tomorrow`, and `yesterday`.
- at least one required term in each elementary and middle target level, with per-level counts matching the committed `stats`.

Run:

```sh
node --test tests/school-core-vocabulary.test.mjs
```

Expected: FAIL because the production inventory and validator do not exist.

- [ ] **Step 2: Add the product-policy source evidence record**

Add a repository-record source in `data/source-registry.json` with registry ID `school-core-policy-v1`, `sourceClass: "product-policy"`, `approvedFor: ["word"]`, verified license status, and permission evidence pointing to `docs/source-evidence/school-core-policy-v1.md`. The evidence document must explain the school-level scope, required domains, why named calendar terms are included, and that this source is not evidence of appearance in every textbook.

- [ ] **Step 3: Add the reviewed inventory**

Create `data/school-core-vocabulary.json` with fixed, reviewable entries. The first inventory must cover the calendar smoke set plus the high-value elementary/middle domains from the approved design. Each entry must include the reason for inclusion; terms are not added by an unbounded frequency heuristic.

Use `january` as an explicit required entry and include all month names as one indivisible set so a single-month omission fails validation. Keep words and multi-word expressions separate; expressions remain in `textbook-expressions.json` or a later expression inventory.

- [ ] **Step 4: Implement shared inventory validation**

Implement `scripts/school-core-vocabulary.mjs` with these exported boundaries:

```js
normalizeSchoolCoreTerm(value)
validateSchoolCorePayload(payload, { registry })
buildRequiredSchoolCoreLookup(payload)
getSchoolCoreLevels(entry)
```

The validator must reject duplicate normalized terms, unsupported levels/grades/domains, missing source references, unknown registry IDs, non-verified source records, and a stats mismatch. It must not silently normalize a malformed entry into a valid one.

- [ ] **Step 5: Run focused tests and the source registry tests**

Run:

```sh
node --test tests/school-core-vocabulary.test.mjs tests/word-family-validation.test.mjs tests/coverage-validation.test.mjs
```

Expected: PASS, with `january` and the complete calendar smoke set present in the validated inventory.

- [ ] **Step 6: Add the data command and commit the contract**

Add a focused command such as `check:data:school-core` to `package.json`, then commit:

```sh
git add data/school-core-vocabulary.json docs/source-evidence/school-core-policy-v1.md data/source-registry.json scripts/school-core-vocabulary.mjs tests/school-core-vocabulary.test.mjs tests/fixtures/school-core-minimal.json package.json
git commit -m "feat: define elementary middle school core vocabulary"
```

## Task 2: Generate the Core Dictionary Contribution and Preserve IDs

**Files:**

- Create: `scripts/generate-school-core-words.mjs`
- Create: `data/school-core-words.json`
- Create: `tests/school-core-generation.test.mjs`
- Modify: `scripts/generate-example-sentences.mjs`
- Modify: `scripts/import-textbook-corpus.mjs`
- Modify: `scripts/analyze-word-coverage.mjs`
- Modify: `tests/fixtures/canonical-id-snapshot.json`
- Modify: `package.json`

- [ ] **Step 1: Write failing generator tests**

In `tests/school-core-generation.test.mjs`, use `tests/fixtures/school-core-minimal.json` to assert that generation:

- preserves every existing canonical ID and term;
- appends new IDs after the maximum ID across base, supplemental, expressions, textbook words, and existing school-core output;
- merges an inventory term already present in canonical data without creating a duplicate card;
- emits `january` as one searchable canonical entry when it is absent from the current datasets;
- records `sourceTier: "school-core"`, `evidenceClass: ["school-core-policy"]`, `schoolCoreLevels`, `gradeRefs`, `domain`, and `sourceRefs`;
- rejects duplicate normalized terms, an unknown source, missing Korean gloss, missing pronunciation, missing example, or a conflicting allocation order;
- produces byte-stable output across two consecutive runs.

Run:

```sh
node --test tests/school-core-generation.test.mjs
```

Expected: FAIL because the generator and output payload do not exist.

- [ ] **Step 2: Define the output payload contract**

Use the existing runtime dictionary shape for each generated word: positive `id`, `word`, `forms`, `speakText`, `category`, `categoryLabel`, `categoryDescription`, `partOfSpeech`, `pronunciationIpa`, `koreanGlosses`, `koreanDefinitions`, `englishHints`, `matchedDictionaryForms`, `searchKeywords`, `schoolCoreLevels`, `gradeRefs`, `domain`, `sourceTier`, `evidenceClass`, `sourceRefs`, and non-empty `contentSourceRefs` arrays for `meaning`, `pronunciation`, and `example`. Each content source must be approved for that content type in `data/source-registry.json`; the normal initial content source is `krdict-reader`.

Keep the existing `category` enum for compatibility. Use `schoolCoreLevels` and `sourceTier` for the new filter and badge behavior; do not relabel a product-policy term as `textbook` unless a verified artifact later adds textbook evidence.

- [ ] **Step 3: Implement deterministic enrichment and ID allocation**

Implement `scripts/generate-school-core-words.mjs` to:

1. load the current dictionary files and validated inventory;
2. normalize and index existing canonical terms and forms;
3. merge evidence into an existing term without duplicating it;
4. enrich new terms using the approved dictionary content source and existing example-generation rules;
5. fail closed when a required content field or its `contentSourceRefs` cannot be sourced and registry-approved;
6. allocate IDs using explicit inventory order after the current maximum;
7. sort generated records by allocation order and emit deterministic JSON.

The generator must not alter `data/words.json` or renumber existing records. `school-core-words.json` is a canonical dictionary contribution, not an independent ID namespace: `buildMergedWords()`, alias validation, textbook import lookup, example validation, and the canonical snapshot all include it after the existing datasets. Add it to the textbook import namespace so a future textbook import cannot allocate a colliding ID or silently duplicate a core term.

- [ ] **Step 4: Extend example generation**

Update `scripts/generate-example-sentences.mjs` to include `data/school-core-words.json`. Add safe, age-appropriate example templates for calendar terms and classroom terms; use dictionary-provided examples when available. Every generated core ID must have exactly one non-empty example item.

Run:

```sh
npm run generate:data:school-core
npm run generate:data:example-sentences
node --test tests/school-core-generation.test.mjs tests/example-quality.test.mjs
```

Expected: PASS, with `january` present, complete examples, stable IDs, and no duplicate normalized canonical term.

The `generate:data:school-core` script must be added explicitly to `package.json` and must be reproducible from a clean checkout without an undocumented preparation command.

- [ ] **Step 5: Extend the analyzer and canonical snapshot**

Add school-core input and output to `scripts/analyze-word-coverage.mjs`, including required count, elementary/middle level counts, domain counts, missing required terms, and duplicate terms. Include the new generated records in `tests/fixtures/canonical-id-snapshot.json` by appending only new records; assert that every prior snapshot record remains byte-for-byte unchanged. The snapshot is for the complete merged canonical namespace, while the official base count remains a separate statistic.

- [ ] **Step 6: Commit the generated core layer**

Run the generator twice and compare the output hashes. Then commit:

```sh
git add data/school-core-words.json data/school-core-vocabulary.json data/example-sentences.json scripts/generate-school-core-words.mjs scripts/generate-example-sentences.mjs scripts/import-textbook-corpus.mjs scripts/analyze-word-coverage.mjs tests/school-core-generation.test.mjs tests/fixtures/canonical-id-snapshot.json package.json
git commit -m "feat: generate searchable school core vocabulary"
```

## Task 3: Integrate Core Metadata into Runtime Search and UI

**Files:**

- Modify: `lib/dictionary-logic.js`
- Modify: `lib/dictionary-runtime-metadata.js`
- Modify: `lib/coverage-summary.js`
- Create: `lib/coverage-index.js`
- Modify: `app.js`
- Modify: `index.html`
- Modify: `styles/coverage.css`
- Modify: `tests/app-startup.test.mjs`
- Modify: `tests/app-logic-runtime.test.mjs`
- Modify: `tests/search-quality.test.mjs`
- Modify: `tests/coverage-ui.test.mjs`
- Modify: `tests/app-dom-contract.test.mjs`
- Create: `tests/coverage-index.test.mjs`

- [ ] **Step 1: Write failing runtime contract tests**

Add tests for `loadDictionaryData()` and search that assert:

- `schoolCoreWords` is loaded as an optional runtime file and contributes terms without changing the official base count metadata;
- `metadata.schoolCoreStatus` is `ready` and `metadata.schoolCoreCounts` contains elementary/middle counts when the payload is valid;
- a missing or malformed school-core file reports an optional error, preserves canonical search, and sets `schoolCoreStatus: "unavailable"`;
- `january`, `January`, and `JANUARY` resolve to one canonical item;
- category `elementary` and category `middle` both include a shared core term when its `schoolCoreLevels` contains both levels;
- an elementary-only core term does not appear in the middle filter;
- the result carries source metadata needed for the `초등 기초 보강` or `중등 기초 보강` badge;
- a textbook evidence attachment changes only the provenance badge/status and never creates a duplicate card.
- a verified manifest coverage record for an existing canonical ID is found by the coverage index, while an unavailable or partial record cannot produce a `교과서 확인` badge.
- a manifest artifact whose hash or registry license does not match is rejected by the runtime coverage index and leaves `coverageStatus: "unavailable"`.

Run:

```sh
node --test tests/app-startup.test.mjs tests/app-logic-runtime.test.mjs tests/search-quality.test.mjs tests/coverage-ui.test.mjs
```

Expected: FAIL because the runtime manifest and core metadata path do not exist.

- [ ] **Step 2: Add the runtime file manifest and metadata defaults**

Add `schoolCoreWords: { path: "./data/school-core-words.json", optional: true }` and `sourceRegistry: { path: "./data/source-registry.json", optional: true }` to the app manifest and loader contract. Extend `createDictionaryRuntimeMetadata()` with `schoolCoreStatus`, `schoolCoreCount`, `schoolCoreElementaryCount`, and `schoolCoreMiddleCount` defaults. Keep textbook and coverage statuses independent. The source registry is loaded for lightweight runtime binding checks, not displayed as a word dataset.

Wire the loader explicitly: `loadDictionaryData()` loads `coverageManifest` and `sourceRegistry` together, calls `buildCoverageIndex({ manifest: coveragePayload, registry: sourceRegistry, words: mergedWords })`, stores the returned index as `metadata.coverageIndex`, and sets `coverageStatus: "ready"` only when the index validates. `app.js` passes `metadata.coverageIndex` to result rendering, and `renderList()` asks the index for each word's verified textbook evidence. Any index error is reported as an optional data error and leaves `coverageStatus: "unavailable"`.

- [ ] **Step 3: Implement level-aware category matching**

Extract a small category matcher if needed rather than growing `lib/dictionary-logic.js` with policy logic. The matcher must use the existing `word.category` first, then `schoolCoreLevels` for core terms. It must preserve exact canonical, alias, prefix, contains, pagination, and empty-query ranking behavior.

- [ ] **Step 4: Build the verified coverage index**

Implement `lib/coverage-index.js` with `buildCoverageIndex({ manifest, registry, words })` and `findCoverageForWord(index, word)` boundaries. Use a normalized lookup for manifest records keyed by `canonicalId` and `scopeId + normalizedTerm`. Accept `coverageManifest` and `sourceRegistry` as inputs and reject the index when a referenced source/artifact is missing, unverified, or has a mismatched artifact/extracted hash. Only records in scopes with `status: "verified"` and matching registered artifacts may produce textbook provenance. The index must expose the matched scope metadata without mutating dictionary words, so a canonical `january` card can gain a `교과서 확인` badge when evidence exists and remain `초등 기초 보강` when it does not. If either payload is unavailable, runtime coverage remains `unavailable`.

Run:

```sh
node --test tests/coverage-index.test.mjs tests/coverage-validation.test.mjs
```

Expected: PASS for verified records and PASS for the negative cases that suppress badges for unavailable, partial, unknown, or stale coverage.

- [ ] **Step 5: Render provenance badges and honest status copy**

Update `app.js` rendering to show:

- `초등 기초 보강` when the result has elementary core evidence;
- `중등 기초 보강` when the result has middle core evidence;
- `교과서 확인` only when a verified textbook scope is attached;
- school level/grade/scope details only when evidence exists.

Add a compact core coverage line to the existing coverage metadata panel instead of expanding the statistics row unnecessarily. Keep `확인 불가` for unavailable textbook coverage and do not use the core count as a textbook count.

- [ ] **Step 6: Add accessible visual styling and update history**

Use existing badge tokens and `styles/coverage.css` for the new provenance styles. Ensure badge text wraps at mobile widths, remains readable with keyboard focus, and does not create horizontal overflow. Add a dated update-history entry for the core vocabulary baseline. Do not add a new animation for passive badges; retain `gi-pulse` only on important user-action buttons.

- [ ] **Step 7: Run focused runtime and DOM tests**

Run:

```sh
node --test tests/app-startup.test.mjs tests/app-logic-runtime.test.mjs tests/search-quality.test.mjs tests/coverage-ui.test.mjs tests/app-dom-contract.test.mjs
```

Expected: PASS, including the `january` search and elementary/middle filter behavior.

- [ ] **Step 8: Commit the runtime integration**

```sh
git add app.js index.html styles/coverage.css lib/dictionary-logic.js lib/dictionary-runtime-metadata.js lib/coverage-summary.js lib/coverage-index.js tests/app-startup.test.mjs tests/app-logic-runtime.test.mjs tests/search-quality.test.mjs tests/coverage-ui.test.mjs tests/app-dom-contract.test.mjs tests/coverage-index.test.mjs
git commit -m "feat: expose school core vocabulary provenance"
```

## Task 4: Complete the Verified Textbook Import and Coverage Boundary

**Files:**

- Modify: `scripts/import-textbook-corpus.mjs`
- Modify: `scripts/coverage-manifest.mjs`
- Modify: `scripts/coverage-validation.mjs`
- Modify: `scripts/source-registry-validation.mjs`
- Modify: `data/source-registry.json` only when an approved production textbook source is available
- Modify: `tests/textbook-import.test.mjs`
- Modify: `tests/coverage-manifest.test.mjs`
- Modify: `tests/coverage-validation.test.mjs`
- Modify: `tests/fixtures/verified-textbook-artifact.json`
- Modify: `tests/fixtures/verified-source-registry.json`
- Keep production: `data/textbook-words.json`, `data/coverage-manifest.json` unavailable until approved artifact evidence exists.

- [ ] **Step 1: Add failing tests for canonical matches and new textbook terms**

Extend the fixture tests so a verified artifact contains both:

- a term that already exists in canonical or school-core data, such as `january`;
- a new term that does not exist in any current namespace.

Assert that the importer returns a coverage record for the existing term, creates a textbook word only for the new term, and never creates duplicate canonical cards. Keep the existing unverified artifact test and assert that no output file is written on failure.

Run:

```sh
node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs tests/coverage-validation.test.mjs
```

Expected: FAIL because the current importer rejects all canonical collisions instead of producing coverage-only records.

- [ ] **Step 2: Extend the import namespace and collision classification**

Update `loadExistingTerms()` to include school-core terms and return a normalized lookup with canonical IDs and evidence metadata. Partition validated input into `newTextbookTerms` and `matchedExistingTerms`. New terms keep the current append-only ID behavior; matched terms produce coverage records only.

- [ ] **Step 3: Preserve fail-closed provenance checks**

Extend the existing `SOURCE_CLASSES` contract in `scripts/source-registry-validation.mjs` with `textbook`, and add a fixture test proving that a verified textbook source is accepted while an unknown class is rejected. Require every artifact to match the registered `artifactSha256` and `extractedInputSha256`. Require `word`, `meaning`, `pronunciation`, and `example` source references to point to registry sources approved for that content. Reject unknown scope, duplicate allocation order, duplicate normalized term, unverified license, missing permission evidence, or stale hash. Do not add a real `textbook` source to production `data/source-registry.json` without the user's approved public/licensed artifact evidence.

- [ ] **Step 4: Generate coverage records for existing terms**

Add a required CLI argument `--coverage-output <path>` and a deterministic coverage-input payload containing `canonicalId`, `normalizedTerm`, `scopeId`, `artifactId`, `sourceId`, and `status: "verified"`. The import command writes new words to `--output` and writes the coverage input to `--coverage-output`; it never silently discards canonical matches. Feed the coverage input into `scripts/coverage-manifest.mjs --input <coverage-input> --output <manifest-output>`. The manifest validator must count existing canonical coverage and newly imported textbook terms exactly once per scope.

- [ ] **Step 5: Verify the synthetic import end-to-end**

Run:

```sh
npm run import:data:textbook -- --source tests/fixtures/verified-textbook-artifact.json --registry tests/fixtures/verified-source-registry.json --output /tmp/verified-textbook-words.json --coverage-output /tmp/verified-textbook-coverage-input.json
node scripts/coverage-manifest.mjs --input /tmp/verified-textbook-coverage-input.json --output /tmp/verified-coverage-manifest.json
node --test tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs tests/coverage-validation.test.mjs
```

Expected: the fixture import succeeds with one new term and one coverage-only canonical match, writes the explicit coverage output, and produces a manifest with the expected scope ratios; unverified and hash-mismatch imports fail before mutation.

- [ ] **Step 6: Commit the import boundary**

```sh
git add scripts/import-textbook-corpus.mjs scripts/coverage-manifest.mjs scripts/coverage-validation.mjs scripts/source-registry-validation.mjs tests/textbook-import.test.mjs tests/coverage-manifest.test.mjs tests/coverage-validation.test.mjs tests/fixtures/verified-textbook-artifact.json tests/fixtures/verified-source-registry.json
git commit -m "fix: verify textbook coverage without duplicate terms"
```

Do not add a real textbook artifact to production in this task unless the user supplies or approves the required public/licensed source evidence. A successful synthetic fixture is importer proof, not production textbook coverage.

## Task 5: Enforce Strict Data Contracts and Update Reports

**Files:**

- Modify: `scripts/base-data-validation.mjs`
- Modify: `scripts/data-validation.mjs`
- Modify: `scripts/example-data-validation.mjs`
- Modify: `scripts/analyze-word-coverage.mjs`
- Modify: `tests/coverage-baseline.test.mjs`
- Modify: `tests/check-data.test.mjs`
- Modify: `tests/check-data-cli.test.mjs`
- Modify: `tests/check-data-release.test.mjs`
- Modify: `docs/reports/2026-08-07-school-vocabulary-baseline.md`
- Modify: `README.md`

- [ ] **Step 1: Add failing strict-validation assertions**

Assert that strict validation fails when:

- the school-core file is missing or malformed;
- a required inventory term is absent from generated searchable data;
- school-level or domain metadata is missing;
- generated core stats differ from the inventory;
- a core entry lacks a source or content field;
- a textbook manifest claims 100% with zero approved artifacts;
- a coverage record points to a missing artifact, wrong hash, or unknown canonical ID.
- a complete `school-core-v1` inventory is reported as 100% while the separate textbook scope remains `unavailable`; the validator must not turn the former into a claim about the latter.

Assert that partial mode still permits the current unavailable textbook state while preserving the core baseline checks.

- [ ] **Step 2: Add the school-core dataset to the validation graph**

Register the file in `DATASET_CONFIG`, expected stats, strict loading, `buildMergedWords()`, `buildExampleCoverage()`, `knownWordCategoriesById`, and canonical snapshot validation. Update `scripts/example-data-validation.mjs` so core records receive complete example coverage without being silently excluded. Update `scripts/import-textbook-corpus.mjs` and alias validation to use the same merged canonical namespace. Keep official base stats separate from school-core stats so the existing `3000/800/1200/1000` regression does not become a moving count.

- [ ] **Step 3: Add required-term and evidence validators**

Validate the generated output against the inventory by normalized term. For every required term, require one of:

- a canonical word with matching `schoolCoreLevels` and `sourceTier`;
- a verified alias that resolves to that canonical word.

Require every generated core word and every imported textbook word to have non-empty `contentSourceRefs.meaning`, `contentSourceRefs.pronunciation`, and `contentSourceRefs.example`; each referenced registry source must be approved for the corresponding content type. Reject a product-policy term that is incorrectly labeled `textbook-verified` without a manifest coverage record.

Expose two separate report fields, `schoolCoreCoverage` and `textbookScopeCoverage`. Add a regression assertion that `schoolCoreCoverage.termCoverageRatio === 1` can coexist with `textbookScopeCoverage.status === "unavailable"` and never changes the textbook UI count from `확인 불가`.

- [ ] **Step 4: Extend the analyzer and report**

Update `scripts/analyze-word-coverage.mjs` to report:

- school-core total, elementary count, middle count, and domain counts;
- required inventory total and searchable coverage;
- missing required terms and normalized duplicates;
- textbook scope status, artifact count, term coverage, and unavailable reasons;
- the distinction between `school-core-policy` and `textbook-verified` evidence.

Update the dated report and README with the actual generated counts after the inventory is finalized. Do not write a claim of nationwide textbook completeness unless every declared production scope passes.

- [ ] **Step 5: Run the complete data verification**

Run:

```sh
node --test tests/coverage-baseline.test.mjs tests/check-data.test.mjs tests/check-data-cli.test.mjs tests/check-data-release.test.mjs
npm run check:data:partial
npm run check:data:strict
npm run analyze:data
```

Expected: both partial and strict modes pass with the current production textbook scope still explicitly `unavailable`, while the school-core required inventory is 100% searchable.

- [ ] **Step 6: Commit data contracts and documentation**

```sh
git add scripts/base-data-validation.mjs scripts/data-validation.mjs scripts/example-data-validation.mjs scripts/analyze-word-coverage.mjs tests/coverage-baseline.test.mjs tests/check-data.test.mjs tests/check-data-cli.test.mjs tests/check-data-release.test.mjs docs/reports/2026-08-07-school-vocabulary-baseline.md README.md
git commit -m "test: enforce school core vocabulary coverage"
```

## Task 6: Build, Offline, Mobile, and Browser Verification

**Files:**

- Modify: `scripts/build-pages.mjs` only if the new data file is not already copied by the data-directory traversal.
- Modify: `sw.js` to declare `school-core-words.json` and the runtime-bound `source-registry.json` in the correct required/optional precache list and version them with the release.
- Modify: `tests/build-pages.test.mjs`
- Modify: `tests/precache-coverage.test.mjs`
- Modify: `tests/performance-budgets.test.mjs`
- Modify: `tests/e2e/search-flow.spec.mjs`
- Modify: `tests/e2e/search-performance.spec.mjs` only for stable new search fixtures.

- [ ] **Step 1: Add build and precache regression tests**

Assert that `school-core-words.json` and the runtime `source-registry.json` are copied, version-pinned, included in the runtime data manifest, declared in `sw.js`, and available after an offline reload. Keep textbook words optional in the service worker until production coverage is verified.

Run:

```sh
node --test tests/build-pages.test.mjs tests/precache-coverage.test.mjs
```

Expected: FAIL until the manifest and build contracts include the new core payload.

- [ ] **Step 2: Add browser flow coverage**

Add E2E cases that:

- search `january` and assert one result with the expected Korean meaning and `초등 기초 보강` badge;
- search `January` and `JANUARY` and assert the same canonical ID;
- select the elementary filter and find `january`;
- select the middle filter and find a shared school-core term;
- confirm a core-only term does not show `교과서 확인` while the textbook scope is unavailable;
- keep keyboard focus on the search input and verify a visible focus outline;
- verify no horizontal overflow at 360px, 390px, and 540px after opening info and update-history panels.

- [ ] **Step 3: Run local browser and performance verification**

Run:

```sh
npm run build:pages
npm run check:performance
npx playwright test tests/e2e/search-flow.spec.mjs --repeat-each=3
npm run test:e2e
```

Expected: `january` flow passes on desktop and mobile, no overflow appears, the focus ring is visible, and data/precache budgets remain under 6 MiB/8 MiB.

- [ ] **Step 4: Run the full release gate**

Run:

```sh
npm run verify
```

Expected: all Node tests, strict data validation, Pages build, performance budgets, and Playwright tests pass. Record exact counts and skipped-test reasons in the release report; do not treat a local pass as deployment proof.

- [ ] **Step 5: Commit QA and release contracts**

```sh
git add tests/build-pages.test.mjs tests/precache-coverage.test.mjs tests/performance-budgets.test.mjs tests/e2e/search-flow.spec.mjs tests/e2e/search-performance.spec.mjs
git commit -m "test: verify school vocabulary browser and offline flows"
```

## Completion and Handoff Criteria

Implementation is ready for a separate release request only when all of the following are true:

1. `school-core-v1` is versioned, source-documented, and 100% searchable.
2. `january` and the complete calendar smoke set are searchable in the correct school-level filters.
3. Existing official base IDs and `3000/800/1200/1000` stats are unchanged.
4. Core-policy evidence and textbook-verified evidence are visibly distinct.
5. Textbook import handles both new terms and coverage-only canonical matches without duplicate cards.
6. Unverified or hash-mismatched sources fail closed and never mutate production data.
7. Strict validation, build, performance, offline, focus, mobile, and browser checks pass.
8. The report and README state the exact verified scope and continue to say `확인 불가` where no approved textbook artifact exists.

This plan does not authorize committing, pushing, or deploying. Those are separate actions after implementation and release evidence are reviewed.
