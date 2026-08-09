import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isPlainObject, isStringArray } from "./base-data-validation.mjs";
import { validateRegistry } from "./source-registry-validation.mjs";

export const WORD_RELATION_TYPES = ["idiom", "collocation", "derivative", "synonym"];
export const WORD_RELATIONS_POLICY = "word-relations-v1";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REQUIRED_SOURCE = "word-relations-authored-content-v1";
const SEED_ARTIFACT = "data/source-artifacts/word-relations-seeds.json";

function normalizeEnglish(value) {
  return String(value ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
}

function checkSources(refs, sourceById, approvedFor, label, errors) {
  if (!isStringArray(refs, { allowEmpty: false })) {
    errors.push(`${label} must be a non-empty string array`);
    return;
  }
  for (const sourceId of refs) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`${label} references unknown source ${sourceId}`);
    else if (source.licenseStatus !== "verified" || !source.approvedFor?.includes(approvedFor)) errors.push(`${label} source ${sourceId} is not approved for ${approvedFor}`);
  }
}

function validateGroup(group, index, sourceById, knownIds, wordsById, seenTerms, errors, { allowUnknownMemberIds = false } = {}) {
  const label = `word-relations groups[${index}]`;
  if (!/^wr-\d{4}$/.test(group?.groupId ?? "")) errors.push(`${label}.groupId must use wr-0001 format`);
  if (!WORD_RELATION_TYPES.includes(group?.relationType)) errors.push(`${label}.relationType is unsupported`);
  if (!isStringArray(group?.memberTerms, { allowEmpty: false })) errors.push(`${label}.memberTerms must be non-empty`);
  if (!Array.isArray(group?.memberIds) || group.memberIds.length === 0 || group.memberIds.some((id) => !Number.isInteger(id) || id <= 0 || (!knownIds.has(id) && !allowUnknownMemberIds))) errors.push(`${label}.memberIds must resolve to canonical IDs`);
  if (Array.isArray(group?.memberIds) && Array.isArray(group?.memberTerms) && group.memberIds.length === group.memberTerms.length) {
    for (const [memberIndex, memberId] of group.memberIds.entries()) {
      const word = wordsById.get(memberId);
      if (!word) continue;
      const acceptedTerms = new Set([word.word, ...(word.forms ?? [])].map(normalizeEnglish));
      if (!acceptedTerms.has(normalizeEnglish(group.memberTerms[memberIndex]))) {
        errors.push(`${label}.memberTerms[${memberIndex}] does not resolve to memberId ${memberId}`);
      }
    }
  }
  if (group?.relationType === "synonym" && (group.memberIds?.length ?? 0) < 2) errors.push(`${label} synonym needs at least two members`);
  if (!isStringArray(group?.terms, { allowEmpty: false })) errors.push(`${label}.terms must be non-empty`);
  if (Object.hasOwn(group, "searchTerms") && !isStringArray(group.searchTerms, { allowEmpty: false })) errors.push(`${label}.searchTerms must be non-empty when present`);
  for (const term of group?.terms ?? []) {
    const normalized = normalizeEnglish(term);
    if (seenTerms.has(normalized)) errors.push(`${label} duplicates normalized relation term ${normalized}`);
    seenTerms.add(normalized);
  }
  for (const field of ["koreanGloss", "learningNote", "exampleSentence"]) if (typeof group?.[field] !== "string" || !group[field].trim()) errors.push(`${label}.${field} must be non-empty`);
  checkSources(group?.sourceRefs, sourceById, "relation", `${label}.sourceRefs`, errors);
  if (!group?.sourceRefs?.includes(REQUIRED_SOURCE)) errors.push(`${label}.sourceRefs must include ${REQUIRED_SOURCE}`);
  if (!isPlainObject(group?.contentSourceRefs)) errors.push(`${label}.contentSourceRefs must be an object`);
  else for (const field of ["meaning", "example", "metadata"]) checkSources(group.contentSourceRefs[field], sourceById, field, `${label}.contentSourceRefs.${field}`, errors);
  const serialized = JSON.stringify(group).toLowerCase();
  if (serialized.includes("textbook")) errors.push(`${label} must not claim textbook provenance`);
}

function validateSeedArtifact(rootDir, expectedCount, errors) {
  const seedPath = path.resolve(rootDir, SEED_ARTIFACT);
  if (!fs.existsSync(seedPath)) {
    errors.push(`word-relations seed artifact is missing: ${SEED_ARTIFACT}`);
    return;
  }
  try {
    const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
    if (seed.schemaVersion !== 1 || seed.policyVersion !== WORD_RELATIONS_POLICY || !Array.isArray(seed.groups)) errors.push("word-relations seed artifact contract is invalid");
    if (seed.groups?.length !== expectedCount) errors.push(`word-relations seed count expected ${expectedCount}, got ${seed.groups?.length}`);
  } catch (error) {
    errors.push(`word-relations seed JSON is invalid: ${error.message}`);
  }
}

export function validateWordRelationsPayload(payload, { registry, existingWords = [], rootDir = process.cwd(), allowUnknownMemberIds = false } = {}) {
  const errors = [];
  if (!isPlainObject(payload)) return { ok: false, errors: ["word-relations payload must be an object"], stats: null };
  if (payload.schemaVersion !== 1) errors.push("word-relations schemaVersion must be 1");
  if (payload.dataset !== "word-relations") errors.push("word-relations dataset must be word-relations");
  if (payload.policyVersion !== WORD_RELATIONS_POLICY) errors.push("word-relations policyVersion must be word-relations-v1");
  const sourceById = new Map();
  try {
    const registryIndex = validateRegistry(registry, { rootDir });
    sourceById.clear();
    for (const [id, source] of registryIndex.sourceById) sourceById.set(id, source);
  } catch (error) {
    errors.push(`word-relations source registry: ${error.message}`);
  }
  if (!isStringArray(payload.sources, { allowEmpty: false }) || !payload.sources.includes(REQUIRED_SOURCE)) errors.push(`word-relations sources must include ${REQUIRED_SOURCE}`);
  if (!Array.isArray(payload.groups)) errors.push("word-relations groups must be an array");
  const groups = Array.isArray(payload.groups) ? payload.groups : [];
  const knownIds = new Set(existingWords.map((word) => word?.id).filter((id) => Number.isInteger(id)));
  const wordsById = new Map(existingWords.filter((word) => Number.isInteger(word?.id)).map((word) => [word.id, word]));
  const seenTerms = new Set();
  const seenGroups = new Set();
  for (const [index, group] of groups.entries()) {
    if (seenGroups.has(group?.groupId)) errors.push(`word-relations duplicate groupId ${group?.groupId}`);
    seenGroups.add(group?.groupId);
    if (group?.groupId !== `wr-${String(index + 1).padStart(4, "0")}`) errors.push(`word-relations group ${group?.groupId} is not stable at index ${index}`);
    validateGroup(group, index, sourceById, knownIds, wordsById, seenTerms, errors, { allowUnknownMemberIds });
  }
  if (groups.length < 200) errors.push(`word-relations must contain at least 200 groups, got ${groups.length}`);
  const counts = Object.fromEntries(WORD_RELATION_TYPES.map((type) => [type, groups.filter((group) => group?.relationType === type).length]));
  for (const type of WORD_RELATION_TYPES) if (counts[type] < 50) errors.push(`word-relations ${type} must contain at least 50 groups`);
  if (payload.stats?.total !== groups.length) errors.push(`word-relations stats.total expected ${groups.length}, got ${payload.stats?.total}`);
  for (const type of WORD_RELATION_TYPES) if (payload.stats?.[type] !== counts[type]) errors.push(`word-relations stats.${type} expected ${counts[type]}, got ${payload.stats?.[type]}`);
  validateSeedArtifact(rootDir, groups.length, errors);
  return { ok: errors.length === 0, errors, stats: { total: groups.length, ...counts, uniqueTerms: seenTerms.size } };
}

export function main() {
  const rootDir = ROOT;
  const payload = JSON.parse(fs.readFileSync(path.join(rootDir, "data/word-relations.json"), "utf8"));
  const registry = JSON.parse(fs.readFileSync(path.join(rootDir, "data/source-registry.json"), "utf8"));
  const existingWords = [
    "words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json", "learning-extension-words.json", "subject-reading-words.json"
  ].flatMap((file) => JSON.parse(fs.readFileSync(path.join(rootDir, "data", file), "utf8")).words ?? []);
  const result = validateWordRelationsPayload(payload, { registry, existingWords, rootDir });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) main();
