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
import { validateSchoolCoreWordsPayload } from "./school-core-vocabulary.mjs";

export { DEFAULT_EXPECTED_STATS, DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS };

function normalizeMode(mode = "strict") {
  if (mode === "strict" || mode === "partial") return mode;
  throw new Error(`Unknown validation mode: ${mode}`);
}
function validateExpectedStats(stats, expectedStats, errors, label) {
  if (!expectedStats || !isPlainObject(stats)) return;
  for (const [key, expected] of Object.entries(expectedStats)) if (stats[key] !== expected) errors.push(`${label} stats.${key} expected committed value ${expected}, got ${stats[key]}`);
}
function summarizeDataSet({ base, supplemental, textbookExpressions, schoolCore, exampleSentences, exampleCoverage = null, aliasValidation = null, coverageValidation = null }) {
  return {
    base: base?.stats ?? null,
    supplemental: supplemental?.stats ?? null,
    textbookExpressions: textbookExpressions?.stats ?? null,
    exampleSentences: exampleSentences?.stats ?? null,
    exampleCoverage,
    aliasCoverage: aliasValidation?.summary ?? null,
    coverage: coverageValidation?.summary ?? null,
    mergedTotal: (base?.stats?.total ?? 0) + (supplemental?.stats?.total ?? 0) + (textbookExpressions?.stats?.total ?? 0) + (schoolCore?.stats?.newRecords ?? 0)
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
  const validationRoot = options.rootDir ?? dataSet?.rootDir ?? process.cwd();
  const snapshotPath = path.join(validationRoot, "tests", "fixtures", "canonical-id-snapshot.json");
  let canonicalSnapshot = options.canonicalSnapshot ?? dataSet?.canonicalSnapshot ?? null;

  if (!base) errors.push("base dataset is required");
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
  if (schoolCore && sourceRegistry) {
    const existingWordIds = new Set([
      ...(base?.words ?? []),
      ...(supplemental?.words ?? []),
      ...(textbookExpressions?.words ?? [])
    ].map((word) => word?.id));
    errors.push(...validateSchoolCoreWordsPayload(schoolCore, { registry: sourceRegistry, rootDir: validationRoot, existingWordIds }));
  }
  if (mode === "strict" && canonicalSnapshot) errors.push(...validateCanonicalIdSnapshot(mergedWords, canonicalSnapshot));
  const knownWordCategoriesById = new Map(); const seenWordIds = new Set();
  for (const word of mergedWords) {
    if (!isPlainObject(word) || !isPositiveInteger(word.id)) continue;
    if (seenWordIds.has(word.id)) errors.push(`merged: duplicate word id ${word.id}`);
    else { seenWordIds.add(word.id); if (typeof word.category === "string") knownWordCategoriesById.set(word.id, word.category); }
  }
  validateWordEntries(mergedWords, "merged", errors, { allowedCategories: MERGED_CATEGORY_KEYS, requireExampleSentence: Boolean(exampleSentences), checkSearchKeywords: true });
  const exampleCoverage = buildExampleCoverage({ base, supplemental, textbookExpressions, exampleSentences });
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
  return { ok: errors.length === 0, errors, summary: summarizeDataSet({ base, supplemental, textbookExpressions, schoolCore, exampleSentences, exampleCoverage, aliasValidation, coverageValidation }), aliasValidation, coverageValidation };
}
