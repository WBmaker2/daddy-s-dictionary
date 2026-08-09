import fs from "node:fs";
import path from "node:path";

import { normalizeExampleTemplate, validateExampleQuality } from "./example-quality.mjs";
import {
  countWordsByCategory,
  isPlainObject,
  isStringArray,
  validateDictionaryPayload,
  validateStats,
  validateWordEntries
} from "./base-data-validation.mjs";
import { validateRegistry } from "./source-registry-validation.mjs";

export const SUBJECT_READING_CATEGORY = "subject-reading";
export const SUBJECT_READING_POLICY = "subject-reading-v1";
export const SUBJECT_READING_DOMAINS = ["science", "society", "math", "arts", "digital"];
export const SUBJECT_READING_BANDS = new Set(["기초 독해", "중급 독해", "심화 독해"]);
export const SUBJECT_READING_STATUSES = new Set(["machine-validated", "reviewed", "published"]);
const FIRST_ID = 4501;
const LAST_ID = 5000;
const REQUIRED_SOURCES = ["subject-reading-authored-candidates-v1", "krdict-reader", "subject-reading-authored-content-v1"];
const REQUIRED_ARTIFACTS = [
  "data/source-artifacts/subject-reading-candidates.json",
  "data/source-artifacts/subject-reading-selected-candidates.json",
  "data/source-artifacts/subject-reading-content-seeds.json"
];
const MAX_DOMAIN_TEMPLATE_RATIO = 0.1;

function normalizeEnglish(value) {
  return String(value ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
}

function exampleContainsTerm(example, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(example);
}

function nonEmptyStrings(value) {
  return isStringArray(value, { allowEmpty: false });
}

function checkSourceRefs(refs, sourceById, approvedFor, label, errors) {
  if (!nonEmptyStrings(refs)) {
    errors.push(`${label} must be a non-empty string array`);
    return;
  }
  for (const sourceId of refs) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`${label} references unknown source ${sourceId}`);
    else if (source.licenseStatus !== "verified" || !source.approvedFor?.includes(approvedFor)) errors.push(`${label} source ${sourceId} is not approved for ${approvedFor}`);
  }
}

function validateSources(payload, sourceById, rootDir, errors) {
  if (!nonEmptyStrings(payload.sources)) errors.push("subject-reading sources must be a non-empty string array");
  for (const sourceId of REQUIRED_SOURCES) {
    if (!payload.sources?.includes(sourceId)) errors.push(`subject-reading sources must include ${sourceId}`);
    const source = sourceById.get(sourceId);
    if (!source) continue;
    const evidence = source.permissionEvidence?.ref;
    if (typeof evidence === "string" && !/^https?:\/\//.test(evidence) && !fs.existsSync(path.resolve(rootDir, evidence))) errors.push(`${sourceId} permission evidence is missing: ${evidence}`);
  }
  for (const artifact of REQUIRED_ARTIFACTS) if (!fs.existsSync(path.resolve(rootDir, artifact))) errors.push(`subject-reading artifact is missing: ${artifact}`);
}

function validateWord(word, index, sourceById, existingTerms, errors) {
  const label = `subject-reading words[${index}]`;
  const term = normalizeEnglish(word?.word);
  if (!Number.isInteger(word?.id) || word.id < FIRST_ID || word.id > LAST_ID) errors.push(`${label}.id must be between ${FIRST_ID} and ${LAST_ID}`);
  if (word?.category !== SUBJECT_READING_CATEGORY) errors.push(`${label}.category must be ${SUBJECT_READING_CATEGORY}`);
  if (word?.subjectReading !== true) errors.push(`${label}.subjectReading must be true`);
  if (!SUBJECT_READING_DOMAINS.includes(word?.subjectDomain)) errors.push(`${label}.subjectDomain is unsupported`);
  if (!SUBJECT_READING_BANDS.has(word?.readingBand)) errors.push(`${label}.readingBand is unsupported`);
  if (!SUBJECT_READING_STATUSES.has(word?.subjectReadingStatus)) errors.push(`${label}.subjectReadingStatus is unsupported`);
  if (existingTerms.has(term)) errors.push(`${label} duplicates an existing canonical/form term ${term}`);
  if (!nonEmptyStrings(word?.koreanGlosses) || !nonEmptyStrings(word?.koreanDefinitions)) errors.push(`${label} must have non-empty glosses and definitions`);
  if (typeof word?.exampleSentence !== "string" || !word.exampleSentence.trim()) errors.push(`${label}.exampleSentence must be non-empty`);
  if (typeof word?.exampleSentence === "string" && term && !exampleContainsTerm(word.exampleSentence, term)) errors.push(`${label}.exampleSentence must use the canonical term ${term}`);
  const englishKeywords = new Set((word?.searchKeywords?.english ?? []).map(normalizeEnglish));
  if (!englishKeywords.has(term)) errors.push(`${label}.searchKeywords.english must include the canonical term`);
  const koreanKeywords = new Set(word?.searchKeywords?.korean ?? []);
  if (!(word?.koreanGlosses ?? []).some((value) => koreanKeywords.has(value)) && !(word?.koreanDefinitions ?? []).some((value) => koreanKeywords.has(value))) errors.push(`${label}.searchKeywords.korean must include a gloss or definition`);
  checkSourceRefs(word?.candidateSourceRefs, sourceById, "candidate", `${label}.candidateSourceRefs`, errors);
  if (!word?.candidateSourceRefs?.includes("subject-reading-authored-candidates-v1")) errors.push(`${label}.candidateSourceRefs must include subject-reading-authored-candidates-v1`);
  if (!isPlainObject(word?.contentSourceRefs)) {
    errors.push(`${label}.contentSourceRefs must be an object`);
    return;
  }
  for (const contentType of ["meaning", "pronunciation", "example", "metadata"]) checkSourceRefs(word.contentSourceRefs[contentType], sourceById, contentType, `${label}.contentSourceRefs.${contentType}`, errors);
  if (word.matchedDictionaryForms?.length > 0 && !word.contentSourceRefs.meaning?.includes("krdict-reader")) errors.push(`${label} dictionary-backed meaning must include krdict-reader`);
  if (word.matchedDictionaryForms?.length === 0 && !word.contentSourceRefs.meaning?.includes("subject-reading-authored-content-v1")) errors.push(`${label} fallback meaning must include subject-reading-authored-content-v1`);
}

function validateSeedArtifacts(rootDir, selectedDomains, errors) {
  const seedFile = path.resolve(rootDir, REQUIRED_ARTIFACTS[2]);
  if (!fs.existsSync(seedFile)) return;
  let seeds;
  try { seeds = JSON.parse(fs.readFileSync(seedFile, "utf8")); } catch (error) { errors.push(`subject-reading content seed JSON is invalid: ${error.message}`); return; }
  if (seeds.dataset !== SUBJECT_READING_CATEGORY || seeds.policyVersion !== SUBJECT_READING_POLICY) errors.push("subject-reading content seed policy does not match payload");
  if (!isPlainObject(seeds.seeds)) errors.push("subject-reading content seeds must be an object");
  for (const term of selectedDomains.flatMap((domain) => domain.map((word) => normalizeEnglish(word.word)))) {
    const seed = seeds.seeds?.[term];
    if (!seed || !nonEmptyStrings(seed.koreanGlosses) || !nonEmptyStrings(seed.koreanDefinitions)) errors.push(`subject-reading content seed is missing a meaning for ${term}`);
  }
}

export function validateSubjectReadingPayload(payload, { registry, existingWords = [], rootDir = process.cwd() } = {}) {
  const errors = [];
  if (!isPlainObject(payload)) return { ok: false, errors: ["subject-reading payload must be an object"], stats: null };
  if (payload.schemaVersion !== 1) errors.push("subject-reading schemaVersion must be 1");
  if (payload.dataset !== SUBJECT_READING_CATEGORY) errors.push("subject-reading dataset must be subject-reading");
  if (payload.policyVersion !== SUBJECT_READING_POLICY) errors.push("subject-reading policyVersion must be subject-reading-v1");
  validateDictionaryPayload(payload, SUBJECT_READING_CATEGORY, errors);
  let sourceById = new Map();
  try { sourceById = validateRegistry(registry, { rootDir }).sourceById; } catch (error) { errors.push(`subject-reading source registry: ${error.message}`); }
  validateSources(payload, sourceById, rootDir, errors);
  const words = Array.isArray(payload.words) ? payload.words : [];
  validateWordEntries(words, SUBJECT_READING_CATEGORY, errors, { allowedCategories: new Set([SUBJECT_READING_CATEGORY]), requireExampleSentence: true });
  const counts = countWordsByCategory(words);
  validateStats(payload.stats, errors, SUBJECT_READING_CATEGORY, counts, new Set([SUBJECT_READING_CATEGORY]));
  const expectedStats = { total: 500, "subject-reading": 500, science: 100, society: 100, math: 100, arts: 100, digital: 100 };
  for (const [key, expected] of Object.entries(expectedStats)) if (payload.stats?.[key] !== expected) errors.push(`subject-reading stats.${key} must be ${expected}`);
  if (words.length !== 500) errors.push(`subject-reading must contain exactly 500 words, got ${words.length}`);
  const existingTerms = new Set(existingWords.flatMap((word) => [word?.word, ...(word?.forms ?? [])]).map(normalizeEnglish).filter(Boolean));
  const ids = new Set();
  const terms = new Set();
  for (const [index, word] of words.entries()) {
    if (ids.has(word?.id)) errors.push(`subject-reading duplicate id ${word?.id}`);
    ids.add(word?.id);
    const term = normalizeEnglish(word?.word);
    if (terms.has(term)) errors.push(`subject-reading duplicate normalized term ${term}`);
    terms.add(term);
    validateWord(word, index, sourceById, existingTerms, errors);
  }
  for (let id = FIRST_ID; id <= LAST_ID; id++) if (!ids.has(id)) errors.push(`subject-reading missing append-only id ${id}`);
  for (const domain of SUBJECT_READING_DOMAINS) if (words.filter((word) => word.subjectDomain === domain).length !== 100) errors.push(`subject-reading domain ${domain} must contain exactly 100 words`);
  const quality = validateExampleQuality({ items: words.map((word) => ({ id: word.id, exampleSentence: word.exampleSentence })), words, maxTemplateRatio: 0.2 });
  errors.push(...quality.errors.map((error) => `subject-reading ${error}`));
  for (const domain of SUBJECT_READING_DOMAINS) {
    const domainWords = words.filter((word) => word.subjectDomain === domain);
    const templateCounts = new Map();
    for (const word of domainWords) {
      const template = normalizeExampleTemplate(word.word, word.exampleSentence);
      templateCounts.set(template, (templateCounts.get(template) ?? 0) + 1);
    }
    for (const [template, count] of templateCounts) {
      if (domainWords.length > 0 && count / domainWords.length > MAX_DOMAIN_TEMPLATE_RATIO) {
        errors.push(`subject-reading ${domain} example template ${JSON.stringify(template)} exceeds ${(MAX_DOMAIN_TEMPLATE_RATIO * 100).toFixed(1)}% domain limit`);
      }
    }
  }
  validateSeedArtifacts(rootDir, SUBJECT_READING_DOMAINS.map((domain) => words.filter((word) => word.subjectDomain === domain)), errors);
  const stats = { total: words.length, domains: Object.fromEntries(SUBJECT_READING_DOMAINS.map((domain) => [domain, words.filter((word) => word.subjectDomain === domain).length])), quality: quality.stats };
  return { ok: errors.length === 0, errors, stats };
}

export function main() {
  const rootDir = ROOT_DIR;
  const payload = JSON.parse(fs.readFileSync(path.join(rootDir, "data/subject-reading-words.json"), "utf8"));
  const registry = JSON.parse(fs.readFileSync(path.join(rootDir, "data/source-registry.json"), "utf8"));
  const existingWords = ["words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json", "learning-extension-words.json"].flatMap((file) => JSON.parse(fs.readFileSync(path.join(rootDir, "data", file), "utf8")).words ?? []);
  const result = validateSubjectReadingPayload(payload, { registry, existingWords, rootDir });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
