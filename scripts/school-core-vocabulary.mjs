import fs from "node:fs";
import path from "node:path";
import { validateRegistry } from "./source-registry-validation.mjs";

export const SCHOOL_CORE_LEVELS = new Set(["elementary", "middle"]);
export const SCHOOL_CORE_GRADES = new Set(["3", "4", "5", "6", "7", "8", "9"]);
export const SCHOOL_CORE_DOMAINS = new Set([
  "calendar", "classroom", "family", "daily-life", "action", "state",
  "place", "transport", "number", "color", "weather"
]);
export const SCHOOL_CORE_POLICY_SOURCE_ID = "school-core-policy-v1";

export function normalizeSchoolCoreTerm(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function getSchoolCoreLevels(entry) {
  return Array.isArray(entry?.schoolLevels) ? [...entry.schoolLevels] : [];
}

function nonEmptyStrings(value) {
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string" && item.trim());
}

function addSourceErrors(entry, index, sourceById, errors) {
  if (!nonEmptyStrings(entry?.sourceRefs)) {
    errors.push(`terms[${index}].sourceRefs must be non-empty`);
    return;
  }
  for (const sourceId of entry.sourceRefs) {
    const source = sourceById.get(sourceId);
    if (!source) {
      errors.push(`terms[${index}] references unknown source ${sourceId}`);
      continue;
    }
    if (source.licenseStatus !== "verified") errors.push(`terms[${index}] source ${sourceId} is not verified`);
    if (!source.approvedFor?.includes("word")) errors.push(`terms[${index}] source ${sourceId} is not approved for word`);
  }
}

export function validateSchoolCorePayload(payload, { registry } = {}) {
  const errors = [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, errors: ["school-core payload must be an object"], summary: null };
  }
  if (payload.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (payload.policyVersion !== "school-core-v1") errors.push("policyVersion must be school-core-v1");
  if (!nonEmptyStrings(payload.sources)) errors.push("sources must be a non-empty string array");
  if (!payload.sources?.includes(SCHOOL_CORE_POLICY_SOURCE_ID)) {
    errors.push(`sources must include ${SCHOOL_CORE_POLICY_SOURCE_ID}`);
  }

  let sourceById = new Map();
  try {
    const registryIndex = validateRegistry(registry);
    sourceById = registryIndex.sourceById;
  } catch (error) {
    errors.push(`source registry: ${error.message}`);
  }
  const policySource = sourceById.get(SCHOOL_CORE_POLICY_SOURCE_ID);
  if (!policySource) {
    errors.push(`source registry must include ${SCHOOL_CORE_POLICY_SOURCE_ID}`);
  } else {
    if (policySource.sourceClass !== "product-policy") {
      errors.push(`${SCHOOL_CORE_POLICY_SOURCE_ID} sourceClass must be product-policy`);
    }
    if (policySource.permissionEvidence?.type !== "repository-record") {
      errors.push(`${SCHOOL_CORE_POLICY_SOURCE_ID} permissionEvidence.type must be repository-record`);
    }
  }
  for (const sourceId of payload.sources ?? []) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`payload source ${sourceId} is unknown`);
    else if (source.licenseStatus !== "verified") errors.push(`payload source ${sourceId} is not verified`);
  }

  if (!Array.isArray(payload.terms)) errors.push("terms must be an array");
  const terms = Array.isArray(payload.terms) ? payload.terms : [];
  const normalizedTerms = new Set();
  const levelCounts = { elementary: 0, middle: 0 };
  for (const [index, entry] of terms.entries()) {
    const label = `terms[${index}]`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`${label} must be an object`);
      continue;
    }
    if (typeof entry.term !== "string" || !entry.term.trim()) errors.push(`${label}.term must be non-empty`);
    const normalized = normalizeSchoolCoreTerm(entry.term);
    if (entry.term !== normalized) errors.push(`${label}.term must be lowercase and normalized`);
    if (normalizedTerms.has(normalized)) errors.push(`duplicate normalized term ${normalized}`);
    if (normalized) normalizedTerms.add(normalized);
    const levels = getSchoolCoreLevels(entry);
    if (!nonEmptyStrings(levels) || levels.some((level) => !SCHOOL_CORE_LEVELS.has(level))) {
      errors.push(`${label}.schoolLevels must contain only elementary or middle`);
    } else {
      for (const level of new Set(levels)) levelCounts[level] += entry.required === true ? 1 : 0;
    }
    if (!nonEmptyStrings(entry.gradeRefs) || entry.gradeRefs.some((grade) => !SCHOOL_CORE_GRADES.has(grade))) {
      errors.push(`${label}.gradeRefs must contain only grades 3 through 9`);
    }
    if (typeof entry.domain !== "string" || !SCHOOL_CORE_DOMAINS.has(entry.domain)) errors.push(`${label}.domain is unsupported`);
    if (entry.required !== true) errors.push(`${label}.required must be true`);
    if (typeof entry.reason !== "string" || !entry.reason.trim()) errors.push(`${label}.reason must be non-empty`);
    addSourceErrors(entry, index, sourceById, errors);
  }

  const expectedTotal = terms.filter((entry) => entry?.required === true).length;
  for (const level of SCHOOL_CORE_LEVELS) {
    if (levelCounts[level] < 1) errors.push(`at least one required term is needed for ${level}`);
  }
  if (!payload.stats || typeof payload.stats !== "object") errors.push("stats must be an object");
  else {
    if (payload.stats.total !== expectedTotal) errors.push(`stats.total mismatch: expected ${expectedTotal}`);
    for (const level of SCHOOL_CORE_LEVELS) {
      if (payload.stats[level] !== levelCounts[level]) errors.push(`stats.${level} mismatch: expected ${levelCounts[level]}`);
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    summary: { total: expectedTotal, elementary: levelCounts.elementary, middle: levelCounts.middle }
  };
}

export function buildRequiredSchoolCoreLookup(payload) {
  const lookup = new Map();
  for (const entry of payload?.terms ?? []) {
    if (entry?.required === true) lookup.set(normalizeSchoolCoreTerm(entry.term), entry);
  }
  return lookup;
}

function validateOutputSourceRefs(word, index, sourceById, errors, { requireContentRefs = true } = {}) {
  if (!nonEmptyStrings(word?.sourceRefs)) errors.push(`words[${index}].sourceRefs must be non-empty`);
  for (const sourceId of word?.sourceRefs ?? []) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`words[${index}] references unknown source ${sourceId}`);
    else if (source.licenseStatus !== "verified" || !source.approvedFor?.includes("word")) {
      errors.push(`words[${index}] source ${sourceId} is not registry-approved for word`);
    }
  }
  for (const contentType of ["meaning", "pronunciation", "example"]) {
    const refs = word?.contentSourceRefs?.[contentType];
    if (!nonEmptyStrings(refs)) {
      if (requireContentRefs) errors.push(`words[${index}].contentSourceRefs.${contentType} must be non-empty`);
      continue;
    }
    for (const sourceId of refs) {
      const source = sourceById.get(sourceId);
      if (!source) errors.push(`words[${index}] content source ${sourceId} is unknown`);
      else if (source.licenseStatus !== "verified" || !source.approvedFor?.includes(contentType)) {
        errors.push(`words[${index}] content source ${sourceId} is not registry-approved for ${contentType}`);
      }
    }
  }
}

export function validateSchoolCoreWordsPayload(payload, { registry, rootDir = process.cwd(), existingWordIds = new Set() } = {}) {
  const errors = [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return ["school-core words payload must be an object"];
  if (payload.schemaVersion !== 1) errors.push("school-core words schemaVersion must be 1");
  if (payload.policyVersion !== "school-core-v1") errors.push("school-core words policyVersion must be school-core-v1");
  if (!nonEmptyStrings(payload.sources) || !payload.sources.includes(SCHOOL_CORE_POLICY_SOURCE_ID)) errors.push(`school-core words sources must include ${SCHOOL_CORE_POLICY_SOURCE_ID}`);
  if (!Array.isArray(payload.words)) return [...errors, "school-core words must be an array"];
  let sourceById = new Map();
  try {
    sourceById = validateRegistry(registry, { rootDir }).sourceById;
  } catch (error) {
    errors.push(`source registry: ${error.message}`);
  }
  for (const sourceId of payload.sources ?? []) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`school-core words source ${sourceId} is unknown`);
    else if (source.licenseStatus !== "verified") errors.push(`school-core words source ${sourceId} is not verified`);
  }
  const ids = new Set();
  const terms = new Set();
  for (const [index, word] of payload.words.entries()) {
    if (!word || typeof word !== "object" || Array.isArray(word)) {
      errors.push(`words[${index}] must be an object`);
      continue;
    }
    if (!Number.isInteger(word.id) || word.id <= 0) errors.push(`words[${index}].id must be positive`);
    if (ids.has(word.id)) errors.push(`words[${index}] duplicates id ${word.id}`);
    ids.add(word.id);
    const normalizedTerm = normalizeSchoolCoreTerm(word.word);
    if (!normalizedTerm) errors.push(`words[${index}].word must be non-empty`);
    if (terms.has(normalizedTerm)) errors.push(`words[${index}] duplicates normalized term ${normalizedTerm}`);
    terms.add(normalizedTerm);
    for (const field of ["word", "pronunciationIpa", "exampleSentence"]) if (typeof word[field] !== "string" || !word[field].trim()) errors.push(`words[${index}].${field} is required`);
    for (const field of ["koreanGlosses", "koreanDefinitions", "schoolCoreLevels", "gradeRefs", "sourceRefs"]) if (!nonEmptyStrings(word[field])) errors.push(`words[${index}].${field} must be non-empty`);
    if (!nonEmptyStrings(word.forms)) errors.push(`words[${index}].forms must be non-empty`);
    if (!word.searchKeywords || !nonEmptyStrings(word.searchKeywords.english) || !nonEmptyStrings(word.searchKeywords.korean)) errors.push(`words[${index}].searchKeywords must contain non-empty english and korean arrays`);
    if (word.schoolCoreLevels?.some((level) => !SCHOOL_CORE_LEVELS.has(level))) errors.push(`words[${index}].schoolCoreLevels contains an unsupported level`);
    if (word.gradeRefs?.some((grade) => !SCHOOL_CORE_GRADES.has(grade))) errors.push(`words[${index}].gradeRefs contains an unsupported grade`);
    if (!SCHOOL_CORE_DOMAINS.has(word.domain)) errors.push(`words[${index}].domain is unsupported`);
    if (word.sourceTier !== "school-core") errors.push(`words[${index}].sourceTier must be school-core`);
    if (!Array.isArray(word.evidenceClass) || !word.evidenceClass.includes("school-core-policy")) errors.push(`words[${index}].evidenceClass must include school-core-policy`);
    if (!word.sourceRefs?.includes(SCHOOL_CORE_POLICY_SOURCE_ID)) errors.push(`words[${index}].sourceRefs must include ${SCHOOL_CORE_POLICY_SOURCE_ID}`);
    validateOutputSourceRefs(word, index, sourceById, errors, { requireContentRefs: true });
  }
  if (!payload.stats || payload.stats.total !== payload.words.length) errors.push("school-core words stats.total must match words length");
  return errors;
}

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rootDir = process.cwd();
  const payload = loadJson(path.join(rootDir, "data/school-core-vocabulary.json"));
  const registry = loadJson(path.join(rootDir, "data/source-registry.json"));
  const result = validateSchoolCorePayload(payload, { registry });
  if (!result.ok) {
    console.error(result.errors.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(`School-core data check passed (${result.summary.total} required terms).`);
  }
}
