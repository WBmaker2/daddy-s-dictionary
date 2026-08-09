import { validateExampleQuality } from "./example-quality.mjs";
import {
  countWordsByCategory,
  isPlainObject,
  isPositiveInteger,
  isStringArray,
  validateDictionaryPayload,
  validateStats,
  validateWordEntries
} from "./base-data-validation.mjs";
import { validateRegistry } from "./source-registry-validation.mjs";

export const LEARNING_EXTENSION_CATEGORY = "learning-extension";
export const LEARNING_EXTENSION_POLICY = "learning-extension-v1";
export const LEARNING_EXTENSION_BANDS = new Set(["초급 확장", "중급 확장", "고급 확장"]);
export const LEARNING_EXTENSION_STATUSES = new Set(["machine-validated", "reviewed", "published"]);

function normalizeEnglish(value) {
  return String(value ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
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
    else if (source.licenseStatus !== "verified" || !source.approvedFor?.includes(approvedFor)) {
      errors.push(`${label} source ${sourceId} is not approved for ${approvedFor}`);
    }
  }
}

function validateSourceList(payload, sourceById, errors) {
  if (!nonEmptyStrings(payload.sources)) errors.push("learning-extension sources must be a non-empty string array");
  for (const sourceId of payload.sources ?? []) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`learning-extension source ${sourceId} is unknown`);
    else if (source.licenseStatus !== "verified") errors.push(`learning-extension source ${sourceId} is not verified`);
  }
  if (!payload.sources?.includes("ngsl-1.2")) errors.push("learning-extension sources must include ngsl-1.2");
  if (!payload.sources?.includes("learning-extension-authored-content-v1")) {
    errors.push("learning-extension sources must include learning-extension-authored-content-v1");
  }
}

function validateWordProvenance(word, index, sourceById, errors) {
  const label = `learning-extension words[${index}]`;
  checkSourceRefs(word.candidateSourceRefs, sourceById, "candidate", `${label}.candidateSourceRefs`, errors);
  if (!word.candidateSourceRefs?.includes("ngsl-1.2")) errors.push(`${label}.candidateSourceRefs must include ngsl-1.2`);
  const contentSourceRefs = word.contentSourceRefs;
  if (!isPlainObject(contentSourceRefs)) {
    errors.push(`${label}.contentSourceRefs must be an object`);
    return;
  }
  for (const contentType of ["meaning", "pronunciation", "example", "metadata"]) {
    checkSourceRefs(contentSourceRefs[contentType], sourceById, contentType, `${label}.contentSourceRefs.${contentType}`, errors);
  }
}

function validateLearningWord(word, index, sourceById, canonicalTerms, errors) {
  const label = `learning-extension words[${index}]`;
  const term = normalizeEnglish(word?.word);
  if (canonicalTerms.has(term)) errors.push(`${label} duplicates an existing canonical term ${term}`);
  if (!Number.isInteger(word?.id) || word.id < 4001) errors.push(`${label}.id must be a stable extension id >= 4001`);
  if (word?.learningExtension !== true) errors.push(`${label}.learningExtension must be true`);
  if (!LEARNING_EXTENSION_STATUSES.has(word?.learningExtensionStatus)) errors.push(`${label}.learningExtensionStatus is unsupported`);
  if (!LEARNING_EXTENSION_BANDS.has(word?.learningBand)) errors.push(`${label}.learningBand is unsupported`);
  if (!nonEmptyStrings(word?.learningDomains)) errors.push(`${label}.learningDomains must be non-empty`);
  if (!isPositiveInteger(word?.ngslRank)) errors.push(`${label}.ngslRank must be positive`);
  if (typeof word?.reviewedAt !== "string" || !word.reviewedAt.trim()) errors.push(`${label}.reviewedAt is required`);
  validateWordProvenance(word, index, sourceById, errors);
  const english = new Set((word?.searchKeywords?.english ?? []).map(normalizeEnglish));
  if (!english.has(term)) errors.push(`${label}.searchKeywords.english must include the canonical term`);
  const korean = new Set(word?.searchKeywords?.korean ?? []);
  if (!(word?.koreanGlosses ?? []).some((gloss) => korean.has(gloss)) && !(word?.koreanDefinitions ?? []).some((definition) => korean.has(definition))) {
    errors.push(`${label}.searchKeywords.korean must include a meaning or definition`);
  }
}

export function validateLearningExtensionPayload(payload, { registry, existingWords = [], rootDir = process.cwd() } = {}) {
  const errors = [];
  if (!isPlainObject(payload)) return { ok: false, errors: ["learning-extension payload must be an object"], summary: null };
  if (payload.schemaVersion !== 1) errors.push("learning-extension schemaVersion must be 1");
  if (payload.dataset !== LEARNING_EXTENSION_CATEGORY) errors.push("learning-extension dataset must be learning-extension");
  if (payload.policyVersion !== LEARNING_EXTENSION_POLICY) errors.push("learning-extension policyVersion must be learning-extension-v1");
  if (!isPlainObject(payload.stats)) errors.push("learning-extension stats must be an object");
  if (!Array.isArray(payload.words)) errors.push("learning-extension words must be an array");
  let sourceById = new Map();
  try {
    sourceById = validateRegistry(registry, { rootDir }).sourceById;
  } catch (error) {
    errors.push(`learning-extension source registry: ${error.message}`);
  }
  validateSourceList(payload, sourceById, errors);
  const words = Array.isArray(payload.words) ? payload.words : [];
  validateDictionaryPayload(payload, "learning-extension", errors);
  validateWordEntries(words, "learning-extension", errors, {
    allowedCategories: new Set([LEARNING_EXTENSION_CATEGORY]),
    requireExampleSentence: true
  });
  validateStats(payload.stats, errors, "learning-extension", countWordsByCategory(words), new Set([LEARNING_EXTENSION_CATEGORY]));
  const seenIds = new Set();
  const seenTerms = new Set();
  const canonicalTerms = new Set(existingWords.flatMap((word) => [word?.word, ...(word?.forms ?? [])]).map(normalizeEnglish));
  for (const [index, word] of words.entries()) {
    if (!isPlainObject(word)) continue;
    if (seenIds.has(word.id)) errors.push(`learning-extension duplicate id ${word.id}`);
    seenIds.add(word.id);
    const term = normalizeEnglish(word.word);
    if (seenTerms.has(term)) errors.push(`learning-extension duplicate normalized term ${term}`);
    seenTerms.add(term);
    validateLearningWord(word, index, sourceById, canonicalTerms, errors);
  }
  const quality = validateExampleQuality({
    items: words.map((word) => ({ id: word.id, exampleSentence: word.exampleSentence })),
    words,
    maxTemplateRatio: 0.2
  });
  errors.push(...quality.errors.map((error) => `learning-extension ${error}`));
  return {
    ok: errors.length === 0,
    errors,
    summary: { total: words.length, bands: Object.fromEntries([...LEARNING_EXTENSION_BANDS].map((band) => [band, words.filter((word) => word.learningBand === band).length])), quality: quality.stats }
  };
}
