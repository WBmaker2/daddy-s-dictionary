import fs from "node:fs";
import path from "node:path";
import { validateExampleQuality } from "./example-quality.mjs";
import { validateCoverageData } from "./coverage-validation.mjs";
import { validateCanonicalIdSnapshot, validateWordFamilyData } from "./word-family-validation.mjs";
import {
  DATA_DIR, DATASET_CONFIG, DEFAULT_EXPECTED_STATS, DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS, MERGED_CATEGORY_KEYS,
  buildMergedWords, countWordsByCategory, isPlainObject, isPositiveInteger, loadJson, validateBaseDerivedStats,
  validateDictionaryPayload, validateStats, validateWordEntries
} from "./base-data-validation.mjs";
import { buildExampleCoverage, normalizeExampleCoverageThresholds, validateExampleCoverage, validateExamplePayload } from "./example-data-validation.mjs";
import { buildRequiredSchoolCoreLookup, normalizeSchoolCoreTerm, validateSchoolCorePayload, validateSchoolCoreWordsPayload } from "./school-core-vocabulary.mjs";
import { validateLearningExtensionPayload } from "./learning-extension-validation.mjs";
import { validateSubjectReadingPayload } from "./subject-reading-validation.mjs";
import { validateWordRelationsPayload } from "./word-relations-validation.mjs";

export { DEFAULT_EXPECTED_STATS, DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS };

function normalizeMode(mode = "strict") {
  if (mode === "strict" || mode === "partial") return mode;
  throw new Error(`Unknown validation mode: ${mode}`);
}
function validateExpectedStats(stats, expectedStats, errors, label) {
  if (!expectedStats || !isPlainObject(stats)) return;
  for (const [key, expected] of Object.entries(expectedStats)) if (stats[key] !== expected) errors.push(`${label} stats.${key} expected committed value ${expected}, got ${stats[key]}`);
}
function buildSchoolCoreCoverage({ inventory, schoolCore, exampleCoverage, mergedWords }) {
  const required = buildRequiredSchoolCoreLookup(inventory);
  const outputByTerm = new Map();
  for (const word of schoolCore?.words ?? []) outputByTerm.set(normalizeSchoolCoreTerm(word?.word), word);
  const searchable = [...required.keys()].filter((term) => {
    const word = outputByTerm.get(term);
    if (!word) return false;
    const searchTerms = new Set((word.searchKeywords?.english ?? []).map(normalizeSchoolCoreTerm));
    return searchTerms.has(term) && (word.forms ?? []).every((form) => searchTerms.has(normalizeSchoolCoreTerm(form)));
  });
  const requiredByLevel = Object.fromEntries(["elementary", "middle"].map((level) => [level, [...required.values()].filter((entry) => entry.schoolLevels.includes(level)).length]));
  const searchableByLevel = Object.fromEntries(["elementary", "middle"].map((level) => [level, searchable.filter((term) => required.get(term)?.schoolLevels.includes(level)).length]));
  const total = required.size;
  const covered = searchable.length;
  return {
    requiredTotal: total,
    searchableTotal: covered,
    elementary: { required: requiredByLevel.elementary, searchable: searchableByLevel.elementary },
    middle: { required: requiredByLevel.middle, searchable: searchableByLevel.middle },
    termCoverageRatio: total ? covered / total : 0,
    status: total > 0 && covered === total && (exampleCoverage?.schoolCore?.ratio ?? 0) === 1 ? "ready" : "incomplete",
    exampleCoverage: exampleCoverage?.schoolCore ?? { covered: 0, total: schoolCore?.words?.length ?? 0, ratio: 0 },
    mergedTotal: mergedWords.length
  };
}

function buildTextbookScopeCoverage({ coverageManifest, coverageValidation }) {
  const scopes = coverageManifest?.scopes ?? [];
  const unavailable = scopes.find((scope) => scope.status === "unavailable");
  return {
    status: coverageValidation?.summary?.status ?? (unavailable ? "unavailable" : "available"),
    artifactCount: scopes.reduce((sum, scope) => sum + (scope.coveredArtifacts ?? 0), 0),
    expectedArtifactCount: scopes.reduce((sum, scope) => sum + (scope.expectedArtifacts ?? 0), 0),
    termCount: scopes.reduce((sum, scope) => sum + (scope.coveredTermCount ?? 0), 0),
    expectedTermCount: scopes.reduce((sum, scope) => sum + (scope.expectedTermCount ?? 0), 0),
    termCoverageRatio: scopes.length ? scopes.reduce((sum, scope) => sum + (scope.termCoverageRatio ?? 0), 0) / scopes.length : 0,
    unavailableReason: unavailable?.note ?? null
  };
}

function summarizeDataSet({ base, supplemental, textbookExpressions, schoolCore, schoolCoreInventory, learningExtension, subjectReading, wordRelations, exampleSentences, coverageManifest, exampleCoverage = null, aliasValidation = null, coverageValidation = null, mergedWords = [] }) {
  return {
    base: base?.stats ?? null,
    supplemental: supplemental?.stats ?? null,
    textbookExpressions: textbookExpressions?.stats ?? null,
    exampleSentences: exampleSentences?.stats ?? null,
    exampleCoverage,
    schoolCoreCoverage: buildSchoolCoreCoverage({ inventory: schoolCoreInventory, schoolCore, exampleCoverage, mergedWords }),
    textbookScopeCoverage: buildTextbookScopeCoverage({ coverageManifest, coverageValidation }),
    aliasCoverage: aliasValidation?.summary ?? null,
    coverage: coverageValidation?.summary ?? null,
    learningExtension: learningExtension?.stats ?? null,
    subjectReading: subjectReading?.stats ?? null,
    wordRelations: wordRelations?.stats ?? null,
    mergedTotal: (base?.stats?.total ?? 0) + (supplemental?.stats?.total ?? 0) + (textbookExpressions?.stats?.total ?? 0) + (schoolCore?.stats?.newRecords ?? 0),
    learningExtensionTotal: learningExtension?.stats?.total ?? 0,
    subjectReadingTotal: subjectReading?.stats?.total ?? 0,
    wordRelationsTotal: wordRelations?.stats?.total ?? 0
  };
}

export function loadRepositoryData({ rootDir = process.cwd(), mode = "strict" } = {}) {
  const normalizedMode = normalizeMode(mode);
  const result = { mode: normalizedMode };
  for (const [key, config] of Object.entries(DATASET_CONFIG)) {
    const filePath = path.join(rootDir, DATA_DIR, config.filename);
    if (!fs.existsSync(filePath)) {
      if (config.required || normalizedMode === "strict") throw new Error(`Missing required data file: ${filePath}`);
      result[key] = null;
    } else result[key] = loadJson(filePath);
  }
  const schoolCoreInventoryPath = path.join(rootDir, DATA_DIR, "school-core-vocabulary.json");
  if (!fs.existsSync(schoolCoreInventoryPath)) throw new Error(`Missing required data file: ${schoolCoreInventoryPath}`);
  if (fs.existsSync(schoolCoreInventoryPath)) result.schoolCoreInventory = loadJson(schoolCoreInventoryPath);
  const snapshotPath = path.join(rootDir, "tests", "fixtures", "canonical-id-snapshot.json");
  if (normalizedMode === "strict" && !fs.existsSync(snapshotPath)) throw new Error(`Missing required canonical ID snapshot: ${snapshotPath}`);
  if (fs.existsSync(snapshotPath)) result.canonicalSnapshot = loadJson(snapshotPath);
  result.rootDir = rootDir;
  return result;
}

export function validateDataSet(dataSet, options = {}) {
  const mode = normalizeMode(dataSet?.mode ?? "strict");
  const expectedStats = options.expectedStats ?? {};
  const thresholds = normalizeExampleCoverageThresholds(options.exampleCoverageThresholds ?? {});
  const errors = [];
  const base = dataSet?.base ?? null;
  const supplemental = dataSet?.supplemental ?? null;
  const textbookExpressions = dataSet?.textbookExpressions ?? null;
  const exampleSentences = dataSet?.exampleSentences ?? null;
  const wordAliases = dataSet?.wordAliases ?? null;
  const coverageManifest = dataSet?.coverageManifest ?? null;
  const sourceRegistry = dataSet?.sourceRegistry ?? null;
  const textbookWords = dataSet?.textbookWords ?? null;
  const schoolCore = dataSet?.schoolCore ?? null;
  const learningExtension = dataSet?.learningExtension ?? null;
  const subjectReading = dataSet?.subjectReading ?? null;
  const wordRelations = dataSet?.wordRelations ?? null;
  const schoolCoreInventory = dataSet?.schoolCoreInventory ?? null;
  const validationRoot = options.rootDir ?? dataSet?.rootDir ?? process.cwd();
  const snapshotPath = path.join(validationRoot, "tests", "fixtures", "canonical-id-snapshot.json");
  let canonicalSnapshot = options.canonicalSnapshot ?? dataSet?.canonicalSnapshot ?? null;

  if (!base) errors.push("base dataset is required");
  if (!schoolCore) errors.push("school-core dataset is required in all validation modes");
  if (!schoolCoreInventory) errors.push("school-core inventory is required in all validation modes");
  if (!subjectReading) errors.push("subject-reading dataset is required in all validation modes");
  if (!wordRelations) errors.push("word-relations dataset is required in all validation modes");
  if (mode === "strict") {
    if (!supplemental) errors.push("supplemental dataset is required in strict mode");
    if (!textbookExpressions) errors.push("textbook-expressions dataset is required in strict mode");
    if (!exampleSentences) errors.push("example-sentences dataset is required in strict mode");
    if (!wordAliases) errors.push("word-aliases payload is required in strict mode");
    if (!coverageManifest) errors.push("coverage-manifest payload is required in strict mode");
    if (!sourceRegistry) errors.push("source-registry payload is required in strict mode");
    if (!textbookWords) errors.push("textbook-words payload is required in strict mode");
    if (!fs.existsSync(snapshotPath)) errors.push(`canonical ID snapshot is required in strict mode: ${snapshotPath}`);
    else if (!canonicalSnapshot) {
      try { canonicalSnapshot = loadJson(snapshotPath); } catch (error) { errors.push(`canonical ID snapshot could not be loaded: ${snapshotPath} (${error.message})`); }
    }
  }
  if (!sourceRegistry && mode === "partial") errors.push("source-registry payload is required to validate school-core provenance in partial mode");
  if (base) {
    validateDictionaryPayload(base, "base", errors); validateWordEntries(base.words, "base", errors, { allowedCategories: DATASET_CONFIG.base.allowedCategories });
    validateStats(base.stats, errors, "base", countWordsByCategory(base.words ?? []), DATASET_CONFIG.base.allowedCategories); validateBaseDerivedStats(base.stats, base.words, errors); validateExpectedStats(base.stats, expectedStats.base, errors, "base");
  }
  if (supplemental) {
    validateDictionaryPayload(supplemental, "supplemental", errors); validateWordEntries(supplemental.words, "supplemental", errors, { allowedCategories: DATASET_CONFIG.supplemental.allowedCategories });
    validateStats(supplemental.stats, errors, "supplemental", countWordsByCategory(supplemental.words ?? []), DATASET_CONFIG.supplemental.allowedCategories); validateExpectedStats(supplemental.stats, expectedStats.supplemental, errors, "supplemental");
  }
  if (textbookExpressions) {
    validateDictionaryPayload(textbookExpressions, "textbook-expressions", errors); validateWordEntries(textbookExpressions.words, "textbook-expressions", errors, { allowedCategories: DATASET_CONFIG.textbookExpressions.allowedCategories });
    validateStats(textbookExpressions.stats, errors, "textbook-expressions", countWordsByCategory(textbookExpressions.words ?? []), DATASET_CONFIG.textbookExpressions.allowedCategories); validateExpectedStats(textbookExpressions.stats, expectedStats.textbookExpressions, errors, "textbook-expressions");
  }
  const mergedWords = buildMergedWords({ base, supplemental, textbookExpressions, schoolCore, exampleSentences });
  if (schoolCoreInventory && sourceRegistry) errors.push(...(validateSchoolCorePayload(schoolCoreInventory, { registry: sourceRegistry }).errors));
  if (schoolCore && sourceRegistry) {
    const existingWordIds = new Set([
      ...(base?.words ?? []),
      ...(supplemental?.words ?? []),
      ...(textbookExpressions?.words ?? [])
    ].map((word) => word?.id));
    errors.push(...validateSchoolCoreWordsPayload(schoolCore, { registry: sourceRegistry, rootDir: validationRoot, existingWordIds }));
    const required = buildRequiredSchoolCoreLookup(schoolCoreInventory);
    const outputByTerm = new Map();
    for (const word of schoolCore.words ?? []) {
      const term = normalizeSchoolCoreTerm(word?.word);
      if (outputByTerm.has(term)) errors.push(`school-core output duplicate normalized term ${term}`);
      outputByTerm.set(term, word);
      const inventoryEntry = required.get(term);
      if (!inventoryEntry) errors.push(`school-core output term ${term} is not required by inventory`);
      else {
        for (const field of ["schoolLevels", "gradeRefs"]) {
          const outputField = field === "schoolLevels" ? "schoolCoreLevels" : field;
          if (JSON.stringify(word[outputField] ?? []) !== JSON.stringify(inventoryEntry[field] ?? [])) errors.push(`school-core output ${term} ${outputField} does not match inventory`);
        }
        if (word.domain !== inventoryEntry.domain) errors.push(`school-core output ${term} domain does not match inventory`);
      }
    }
    for (const [term] of required) if (!outputByTerm.has(term)) errors.push(`school-core required term ${term} is missing from output`);
    const expectedLevels = { elementary: 0, middle: 0 };
    for (const entry of required.values()) for (const level of entry.schoolLevels) expectedLevels[level]++;
    const actualLevels = { elementary: 0, middle: 0 };
    for (const word of schoolCore.words ?? []) for (const level of new Set(word.schoolCoreLevels ?? [])) if (Object.hasOwn(actualLevels, level)) actualLevels[level]++;
    if (schoolCore.stats?.total !== required.size) errors.push(`school-core stats.total expected inventory ${required.size}, got ${schoolCore.stats?.total}`);
    for (const level of ["elementary", "middle"]) if (schoolCore.stats?.[level] !== expectedLevels[level] || actualLevels[level] !== expectedLevels[level]) errors.push(`school-core stats.${level} expected inventory ${expectedLevels[level]}, got ${schoolCore.stats?.[level]}`);
  }
  if (learningExtension) {
    const extensionValidation = validateLearningExtensionPayload(learningExtension, {
      registry: sourceRegistry,
      existingWords: mergedWords,
      rootDir: validationRoot
    });
    errors.push(...extensionValidation.errors);
    validateExpectedStats(learningExtension.stats, expectedStats.learningExtension, errors, "learning-extension");
  }
  if (subjectReading) {
    const subjectValidation = validateSubjectReadingPayload(subjectReading, {
      registry: sourceRegistry,
      existingWords: [...mergedWords, ...(learningExtension?.words ?? [])],
      rootDir: validationRoot
    });
    errors.push(...subjectValidation.errors);
    validateExpectedStats(subjectReading.stats, expectedStats.subjectReading, errors, "subject-reading");
  }
  if (wordRelations) {
    const relationValidation = validateWordRelationsPayload(wordRelations, {
      registry: sourceRegistry,
      existingWords: [...mergedWords, ...(learningExtension?.words ?? []), ...(subjectReading?.words ?? [])],
      rootDir: validationRoot,
      allowUnknownMemberIds: mode === "partial" && [supplemental, textbookExpressions, learningExtension, subjectReading].some((payload) => !payload)
    });
    errors.push(...relationValidation.errors);
    validateExpectedStats(wordRelations.stats, expectedStats.wordRelations, errors, "word-relations");
  }
  if (mode === "strict" && canonicalSnapshot) errors.push(...validateCanonicalIdSnapshot(mergedWords, canonicalSnapshot));
  const knownWordCategoriesById = new Map(); const seenWordIds = new Set();
  for (const word of mergedWords) {
    if (!isPlainObject(word) || !isPositiveInteger(word.id)) continue;
    if (seenWordIds.has(word.id)) errors.push(`merged: duplicate word id ${word.id}`);
    else { seenWordIds.add(word.id); if (typeof word.category === "string") knownWordCategoriesById.set(word.id, word.category); }
  }
  validateWordEntries(mergedWords, "merged", errors, { allowedCategories: MERGED_CATEGORY_KEYS, requireExampleSentence: Boolean(exampleSentences), checkSearchKeywords: true });
  const exampleCoverage = buildExampleCoverage({ base, supplemental, textbookExpressions, schoolCore, exampleSentences });
  if (exampleSentences) { validateExamplePayload(exampleSentences, knownWordCategoriesById, errors); validateExpectedStats(exampleSentences.stats, expectedStats.exampleSentences, errors, "example-sentences"); }
  if (mode === "strict") {
    validateExampleCoverage(exampleCoverage, thresholds, errors);
    if (exampleSentences) errors.push(...validateExampleQuality({ items: exampleSentences.items, words: mergedWords, maxTemplateRatio: 0.2 }).errors);
  }
  let aliasValidation = null; let coverageValidation = null;
  if (wordAliases && coverageManifest && sourceRegistry && textbookWords || mode === "strict") {
    aliasValidation = validateWordFamilyData({ words: mergedWords, payload: wordAliases, registry: sourceRegistry, canonicalSnapshot: null });
    coverageValidation = validateCoverageData({ rootDir: validationRoot, manifest: coverageManifest, registry: sourceRegistry, textbook: textbookWords, words: mergedWords });
    errors.push(...aliasValidation.errors, ...coverageValidation.errors);
    if (expectedStats.textbookWords && textbookWords) validateExpectedStats(textbookWords.stats, expectedStats.textbookWords, errors, "textbook-words");
  }
  return { ok: errors.length === 0, errors, summary: summarizeDataSet({ base, supplemental, textbookExpressions, schoolCore, schoolCoreInventory, learningExtension, subjectReading, wordRelations, exampleSentences, exampleCoverage, aliasValidation, coverageValidation, mergedWords, coverageManifest }), aliasValidation, coverageValidation };
}
