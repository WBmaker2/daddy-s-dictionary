import fs from "node:fs";
import { normalizeEnglish, normalizeKorean } from "../lib/dictionary-logic.js";

export const DATA_DIR = "data";
export const DATASET_CONFIG = {
  base: { filename: "words.json", label: "base", required: true, allowedCategories: new Set(["elementary", "middle", "high"]) },
  supplemental: { filename: "supplemental-words.json", label: "supplemental", required: false, allowedCategories: new Set(["supplemental"]) },
  textbookExpressions: { filename: "textbook-expressions.json", label: "textbook-expressions", required: false, allowedCategories: new Set(["elementary-expressions", "middle-expressions"]) },
  exampleSentences: { filename: "example-sentences.json", label: "example-sentences", required: false },
  wordAliases: { filename: "word-aliases.json", label: "word-aliases", required: false },
  coverageManifest: { filename: "coverage-manifest.json", label: "coverage-manifest", required: false },
  sourceRegistry: { filename: "source-registry.json", label: "source-registry", required: false },
  textbookWords: { filename: "textbook-words.json", label: "textbook-words", required: false },
  schoolCore: { filename: "school-core-words.json", label: "school-core", required: true },
  learningExtension: { filename: "learning-extension-words.json", label: "learning-extension", required: true },
  subjectReading: { filename: "subject-reading-words.json", label: "subject-reading", required: true },
  wordRelations: { filename: "word-relations.json", label: "word-relations", required: true, allowedCategories: new Set() }
};
export const MERGED_CATEGORY_KEYS = new Set([
  ...DATASET_CONFIG.base.allowedCategories,
  ...DATASET_CONFIG.supplemental.allowedCategories,
  ...DATASET_CONFIG.textbookExpressions.allowedCategories
]);
export const REQUIRED_BASE_DERIVED_STAT_KEYS = ["dictUnmatched", "missingGlosses"];
export const DEFAULT_EXPECTED_STATS = {
  base: { total: 3000, elementary: 800, middle: 1200, high: 1000 },
  supplemental: { total: 407, supplemental: 407 },
  textbookExpressions: { total: 82, "elementary-expressions": 50, "middle-expressions": 32 },
  exampleSentences: { total: 3516, elementary: 800, middle: 1227, high: 1000, supplemental: 407, "elementary-expressions": 50, "middle-expressions": 32 },
  textbookWords: { total: 0, textbook: 0 },
  learningExtension: { total: 500, "learning-extension": 500 },
  subjectReading: { total: 500, "subject-reading": 500, science: 100, society: 100, math: 100, arts: 100, digital: 100 },
  wordRelations: { total: 200, idiom: 50, collocation: 50, derivative: 50, synonym: 50 }
};
export const DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS = { base: 1, supplemental: 1, textbookExpressions: 1, schoolCore: 1 };

export function isPlainObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
export function isPositiveInteger(value) { return Number.isInteger(value) && value > 0; }
export function isStringArray(value, { allowEmpty = true } = {}) {
  return Array.isArray(value) && (allowEmpty || value.length > 0) && value.every((item) => typeof item === "string" && item.trim());
}
export function loadJson(filePath) { return JSON.parse(fs.readFileSync(filePath, "utf8")); }
export function countWordsByCategory(words) {
  return (Array.isArray(words) ? words : []).reduce((counts, word) => {
    if (isPlainObject(word) && typeof word.category === "string" && word.category) counts[word.category] = (counts[word.category] ?? 0) + 1;
    return counts;
  }, {});
}
export function getWordEntryId(entry, index) { return isPlainObject(entry) && Object.hasOwn(entry, "id") ? entry.id : `#${index + 1}`; }

function normalizedSet(values, normalize) {
  return new Set((Array.isArray(values) ? values : []).filter((value) => typeof value === "string").map(normalize).filter(Boolean));
}
function koreanSources(word) {
  const values = [];
  const add = (value) => {
    if (typeof value !== "string") return;
    const normalized = normalizeKorean(value);
    if (normalized) values.push(normalized);
    for (const token of value.split(",")) { const item = normalizeKorean(token); if (item) values.push(item); }
  };
  for (const value of word.koreanGlosses ?? []) add(value);
  for (const value of word.koreanDefinitions ?? []) add(value);
  return new Set(values);
}
function validateMergedSearchKeywordsInvariant(word, entryId, errors) {
  const english = normalizedSet(word.searchKeywords?.english, (value) => normalizeEnglish(String(value)));
  for (const term of normalizedSet([word.word, ...(word.forms ?? [])], (value) => normalizeEnglish(String(value)))) {
    if (!english.has(term)) { errors.push(`merged: entry ${entryId} searchKeywords.english must include normalized word and each form`); break; }
  }
  const korean = normalizedSet(word.searchKeywords?.korean, (value) => normalizeKorean(String(value)));
  if (![...koreanSources(word)].some((source) => korean.has(source))) errors.push(`merged: entry ${entryId} searchKeywords.korean must include at least one normalized Korean gloss or definition`);
}

export function validateDictionaryPayload(payload, label, errors) {
  if (!isPlainObject(payload)) { errors.push(`${label} payload must be an object`); return; }
  if (!isPlainObject(payload.stats)) errors.push(`${label} stats must be an object`);
  if (!Array.isArray(payload.words)) errors.push(`${label} words must be an array`);
}
export function validateWordEntries(words, label, errors, { allowedCategories, requireExampleSentence = false, checkSearchKeywords = false } = {}) {
  if (!Array.isArray(words)) return;
  for (const [index, word] of words.entries()) {
    const entryId = getWordEntryId(word, index);
    if (!isPlainObject(word)) { errors.push(`${label}: entry ${entryId} must be an object`); continue; }
    if (!isPositiveInteger(word.id)) errors.push(`${label}: entry ${entryId} id must be a positive integer`);
    if (typeof word.word !== "string" || !word.word.trim()) errors.push(`${label}: entry ${entryId} word must be a non-empty string`);
    if (!isStringArray(word.forms, { allowEmpty: false })) errors.push(`${label}: entry ${entryId} forms must be a non-empty array of strings`);
    if (typeof word.category !== "string" || !word.category.trim()) errors.push(`${label}: entry ${entryId} category must be a non-empty string`);
    else if (allowedCategories && !allowedCategories.has(word.category)) errors.push(`${label}: entry ${entryId} category must be one of ${Array.from(allowedCategories).join(", ")}`);
    if (typeof word.categoryLabel !== "string" || !word.categoryLabel.trim()) errors.push(`${label}: entry ${entryId} categoryLabel must be a non-empty string`);
    if (typeof word.categoryDescription !== "string" || !word.categoryDescription.trim()) errors.push(`${label}: entry ${entryId} categoryDescription must be a non-empty string`);
    if (typeof word.pronunciationIpa !== "string") errors.push(`${label}: entry ${entryId} pronunciationIpa must be a string`);
    if (!isStringArray(word.koreanGlosses, { allowEmpty: false })) errors.push(`${label}: entry ${entryId} koreanGlosses must be a non-empty array of strings`);
    if (!isStringArray(word.koreanDefinitions, { allowEmpty: false })) errors.push(`${label}: entry ${entryId} koreanDefinitions must be a non-empty array of strings`);
    if (!isStringArray(word.englishHints)) errors.push(`${label}: entry ${entryId} englishHints must be an array of strings`);
    if (!isStringArray(word.matchedDictionaryForms)) errors.push(`${label}: entry ${entryId} matchedDictionaryForms must be an array of strings`);
    if (!isPlainObject(word.searchKeywords)) errors.push(`${label}: entry ${entryId} searchKeywords must be an object`);
    else {
      if (!isStringArray(word.searchKeywords.english)) errors.push(`${label}: entry ${entryId} searchKeywords.english must be an array of strings`);
      if (!isStringArray(word.searchKeywords.korean)) errors.push(`${label}: entry ${entryId} searchKeywords.korean must be an array of strings`);
      if (checkSearchKeywords && label === "merged") validateMergedSearchKeywordsInvariant(word, entryId, errors);
    }
    if (Object.hasOwn(word, "speakText") && typeof word.speakText !== "string") errors.push(`${label}: entry ${entryId} speakText must be a string when present`);
    if (requireExampleSentence && typeof word.exampleSentence !== "string") errors.push(`${label}: entry ${entryId} exampleSentence must be a string`);
  }
}
export function validateStats(stats, errors, label, actualCounts, allowedCategories = new Set()) {
  if (!isPlainObject(stats)) return;
  const total = Object.values(actualCounts).reduce((sum, count) => sum + count, 0);
  if (stats.total !== total) errors.push(`${label} stats.total expected ${total}, got ${stats.total}`);
  for (const category of new Set([...Object.keys(actualCounts), ...Object.keys(stats).filter((key) => allowedCategories.has(key))])) {
    const expected = actualCounts[category] ?? 0;
    if (stats[category] !== expected) errors.push(`${label} stats.${category} expected ${expected}, got ${stats[category]}`);
  }
}
export function validateBaseDerivedStats(stats, words, errors) {
  if (!isPlainObject(stats)) return;
  const actual = (Array.isArray(words) ? words : []).reduce((counts, word) => {
    if (!isPlainObject(word)) return counts;
    if (Array.isArray(word.matchedDictionaryForms) && word.matchedDictionaryForms.length === 0) counts.dictUnmatched++;
    if (Array.isArray(word.koreanGlosses) && word.koreanGlosses.length === 0) counts.missingGlosses++;
    return counts;
  }, { dictUnmatched: 0, missingGlosses: 0 });
  for (const key of REQUIRED_BASE_DERIVED_STAT_KEYS) {
    if (!Object.hasOwn(stats, key)) errors.push(`base stats.${key} is required`);
    else if (stats[key] !== actual[key]) errors.push(`base stats.${key} expected ${actual[key]}, got ${stats[key]}`);
  }
}
export function buildMergedWords({ base, supplemental, textbookExpressions, schoolCore, exampleSentences }) {
  const words = [
    ...(Array.isArray(base?.words) ? base.words : []),
    ...(Array.isArray(supplemental?.words) ? supplemental.words : []),
    ...(Array.isArray(textbookExpressions?.words) ? textbookExpressions.words : [])
  ];
  for (const core of schoolCore?.words ?? []) {
    const index = words.findIndex((word) => word?.id === core?.id || normalizeEnglish(String(word?.word ?? "")) === normalizeEnglish(String(core?.word ?? "")));
    if (index >= 0) {
      const canonical = words[index];
      words[index] = { ...canonical, ...core, id: canonical.id, word: canonical.word, forms: canonical.forms, category: canonical.category };
    }
    else if (core?.id) words.push(core);
  }
  if (!exampleSentences || !Array.isArray(exampleSentences.items)) return words;
  const examples = new Map(exampleSentences.items.map((item) => [item?.id, item?.exampleSentence]));
  return words.map((word) => {
    if (!word || typeof word !== "object" || Array.isArray(word)) return word;
    return { ...word, exampleSentence: examples.get(word.id) ?? "" };
  });
}
