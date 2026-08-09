import {
  DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS,
  MERGED_CATEGORY_KEYS,
  getWordEntryId,
  isPlainObject,
  isPositiveInteger,
  validateStats
} from "./base-data-validation.mjs";

function buildExampleLookup(exampleSentences) {
  const lookup = new Map();
  for (const item of exampleSentences?.items ?? []) {
    if (isPositiveInteger(item?.id) && typeof item.exampleSentence === "string" && item.exampleSentence.trim()) lookup.set(item.id, true);
  }
  return lookup;
}
function coverageFor(words, lookup) {
  const entries = Array.isArray(words) ? words : [];
  const covered = entries.reduce((count, word) => count + (isPositiveInteger(word?.id) && lookup.has(word.id) ? 1 : 0), 0);
  return { covered, total: entries.length, ratio: entries.length ? covered / entries.length : 0 };
}
export function buildExampleCoverage({ base, supplemental, textbookExpressions, schoolCore, exampleSentences }) {
  const lookup = buildExampleLookup(exampleSentences);
  return {
    base: coverageFor(base?.words, lookup),
    supplemental: coverageFor(supplemental?.words, lookup),
    textbookExpressions: coverageFor(textbookExpressions?.words, lookup),
    schoolCore: coverageFor(schoolCore?.words, lookup)
  };
}
export function normalizeExampleCoverageThresholds(overrides = {}) {
  const thresholds = { ...DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS };
  if (!isPlainObject(overrides)) return thresholds;
  for (const [key, value] of Object.entries(overrides)) if (typeof value === "number") thresholds[key] = Math.max(0, Math.min(1, value));
  return thresholds;
}
export function validateExampleCoverage(exampleCoverage, thresholds, errors) {
  for (const [key, threshold] of Object.entries(thresholds)) {
    const coverage = exampleCoverage[key];
    if (!coverage || (coverage.total > 0 ? coverage.ratio + 1e-12 >= threshold : threshold === 0)) continue;
    errors.push(`${key} example coverage ratio ${(coverage.ratio * 100).toFixed(1)}% is below threshold ${(threshold * 100).toFixed(1)}%`);
  }
}
export function validateExamplePayload(examplePayload, knownWordCategoriesById, errors) {
  if (!isPlainObject(examplePayload)) { errors.push("example-sentences payload must be an object"); return; }
  if (!isPlainObject(examplePayload.stats)) errors.push("example-sentences stats must be an object");
  if (!Array.isArray(examplePayload.items)) { errors.push("example-sentences items must be an array"); return; }
  const seenIds = new Set();
  const categoryCounts = {};
  for (const [index, item] of examplePayload.items.entries()) {
    const entryId = getWordEntryId(item, index);
    if (!isPlainObject(item)) { errors.push(`example-sentences: item ${entryId} must be an object`); continue; }
    if (!isPositiveInteger(item.id)) { errors.push(`example-sentences: item ${entryId} id must be a positive integer`); continue; }
    if (seenIds.has(item.id)) errors.push(`example-sentences: duplicate example id ${item.id}`); else seenIds.add(item.id);
    if (typeof item.exampleSentence !== "string" || !item.exampleSentence.trim()) errors.push(`example-sentences: item ${item.id} exampleSentence must be a non-empty string`);
    const category = knownWordCategoriesById.get(item.id);
    if (!category) { errors.push(`example-sentences: item ${item.id} does not reference any known word id`); continue; }
    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
  }
  validateStats(examplePayload.stats, errors, "example-sentences", categoryCounts, MERGED_CATEGORY_KEYS);
}
