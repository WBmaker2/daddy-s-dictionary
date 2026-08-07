import { normalizeEnglish, normalizeKorean } from "../lib/dictionary-logic.js";

export const RELATIONS = new Set(["inflection", "derivation", "explicit-form", "related-form"]);
export const VERIFICATION_CLASSES = new Set(["official", "dictionary-verified", "product-policy"]);
const SOURCE_CLASSES = new Set(["official-curriculum", "dictionary", "product-policy"]);
const PERMISSION_EVIDENCE_TYPES = new Set(["public-url", "repository-record"]);
const SOURCE_CLASS_BY_VERIFICATION = {
  official: "official-curriculum",
  "dictionary-verified": "dictionary",
  "product-policy": "product-policy"
};

export function normalizeAlias(value) {
  return normalizeEnglish(String(value ?? ""));
}

function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function stableSortAliases(entries) {
  return [...entries].sort((left, right) =>
    compareStrings(normalizeAlias(left.alias), normalizeAlias(right.alias)) ||
    left.canonicalId - right.canonicalId ||
    compareStrings(left.relation, right.relation) ||
    compareStrings(left.senseRef, right.senseRef)
  );
}

export function buildCanonicalLookup(words) {
  const lookup = new Map();
  for (const word of words ?? []) {
    const key = normalizeAlias(word.word);
    if (!Number.isInteger(word.id) || word.id <= 0) throw new Error(`canonical ID must be a positive integer: ${word.word}`);
    if (!key || lookup.has(key)) {
      if (key) throw new Error(`duplicate canonical term: ${word.word}`);
      continue;
    }
    lookup.set(key, word);
  }
  return lookup;
}

function validateEntry(entry, label) {
  const errors = [];
  for (const field of ["alias", "canonicalTerm", "relation", "verificationClass", "senseRef"]) {
    if (typeof entry?.[field] !== "string" || !entry[field].trim()) errors.push(`${label}.${field} must be non-empty`);
  }
  if (!RELATIONS.has(entry?.relation)) errors.push(`${label}.relation is invalid`);
  if (!VERIFICATION_CLASSES.has(entry?.verificationClass)) errors.push(`${label}.verificationClass is invalid`);
  if (!Array.isArray(entry?.partOfSpeech) || entry.partOfSpeech.length === 0) errors.push(`${label}.partOfSpeech must be non-empty`);
  if (!Array.isArray(entry?.sourceRefs) || entry.sourceRefs.length === 0) errors.push(`${label}.sourceRefs must be non-empty`);
  if (entry?.sourceRefs?.some((source) => typeof source !== "string" || !source.trim())) errors.push(`${label}.sourceRefs must contain strings`);
  return errors;
}

export function validateSourceRegistry(sources, { referencedSourceIds = [], requireWordApproval = false } = {}) {
  const errors = [];
  const seen = new Set();
  for (const [index, source] of (sources ?? []).entries()) {
    const label = `sources[${index}]`;
    for (const field of ["id", "registryId", "name", "url", "sourceClass", "licenseStatus"]) {
      if (typeof source?.[field] !== "string" || !source[field].trim()) errors.push(`${label}.${field} must be non-empty`);
    }
    if (source?.id && seen.has(source.id)) errors.push(`${label}.id must be unique`);
    if (source?.id) seen.add(source.id);
    if (source?.registryId !== source?.id) errors.push(`${label}.registryId must match id`);
    if (source?.url && !/^https:\/\//.test(source.url)) errors.push(`${label}.url must use https`);
    if (!SOURCE_CLASSES.has(source?.sourceClass)) errors.push(`${label}.sourceClass is invalid`);
    if (source?.licenseStatus !== "verified") errors.push(`${label}.licenseStatus must be verified`);
    if (!Array.isArray(source?.approvedFor) || source.approvedFor.length === 0) errors.push(`${label}.approvedFor must be non-empty`);
    if (source?.approvedFor?.some((value) => typeof value !== "string" || !value.trim())) errors.push(`${label}.approvedFor must contain strings`);
    const evidenceType = typeof source?.permissionEvidence?.type === "string" ? source.permissionEvidence.type.trim() : "";
    const evidenceRef = typeof source?.permissionEvidence?.ref === "string" ? source.permissionEvidence.ref.trim() : "";
    if (!evidenceType || !PERMISSION_EVIDENCE_TYPES.has(evidenceType)) errors.push(`${label}.permissionEvidence.type must be public-url or repository-record`);
    if (!evidenceRef) errors.push(`${label}.permissionEvidence.ref must be non-empty`);
    if (requireWordApproval && !source?.approvedFor?.includes("word")) errors.push(`${label}.approvedFor must include word`);
  }
  const sourceById = new Map((sources ?? []).map((source) => [source.id, source]));
  for (const sourceId of referencedSourceIds) {
    const source = sourceById.get(sourceId);
    if (!source) {
      errors.push(`referenced source ${sourceId} is unknown`);
      continue;
    }
    if (!source.approvedFor?.includes("word")) errors.push(`referenced source ${sourceId} is not approved for word`);
  }
  return { errors, sourceById };
}

export function validateAliasOverrides(overrides, { words, sources }) {
  const errors = [];
  const canonicalLookup = buildCanonicalLookup(words);
  const referencedSourceIds = (overrides ?? []).flatMap((entry) => entry.sourceRefs ?? []);
  const sourceValidation = validateSourceRegistry(sources, { referencedSourceIds, requireWordApproval: true });
  errors.push(...sourceValidation.errors);
  const sourceIds = new Set(sourceValidation.sourceById.keys());
  for (const [index, entry] of (overrides ?? []).entries()) {
    errors.push(...validateEntry(entry, `overrides[${index}]`));
    if (!canonicalLookup.has(normalizeAlias(entry?.canonicalTerm))) errors.push(`overrides[${index}].canonicalTerm is not canonical`);
    if (entry?.sourceRefs?.some((source) => !sourceIds.has(source))) errors.push(`overrides[${index}] references unknown source`);
    for (const sourceRef of entry?.sourceRefs ?? []) {
      const source = sourceValidation.sourceById.get(sourceRef);
      if (source && source.sourceClass !== SOURCE_CLASS_BY_VERIFICATION[entry.verificationClass]) {
        errors.push(`overrides[${index}] verificationClass ${entry.verificationClass} conflicts with sourceClass ${source.sourceClass}`);
      }
    }
    if (!Number.isInteger(entry?.allocationOrder) || entry.allocationOrder < 1) errors.push(`overrides[${index}].allocationOrder must be positive`);
  }
  return { errors, canonicalLookup };
}

export function detectAliasCollisions(entries, { words = [] } = {}) {
  const canonicalKeys = new Set(words.map((word) => normalizeAlias(word.word)));
  const byAlias = new Map();
  for (const entry of entries ?? []) {
    const alias = normalizeAlias(entry.alias);
    const candidates = byAlias.get(alias) ?? new Set();
    candidates.add(entry.canonicalId ?? entry.canonicalTerm);
    byAlias.set(alias, candidates);
  }
  const canonicalTermAliases = [...byAlias.keys()].filter((alias) => canonicalKeys.has(alias)).sort();
  const multiTargetAliases = [...byAlias.entries()]
    .filter(([, candidates]) => candidates.size > 1)
    .map(([alias]) => alias)
    .sort();
  return { canonicalTermAliases, multiTargetAliases, byAlias };
}

function metadataKey(entry) {
  return JSON.stringify({
    canonicalId: entry.canonicalId,
    relation: entry.relation,
    verificationClass: entry.verificationClass,
    partOfSpeech: entry.partOfSpeech,
    senseRef: entry.senseRef,
    sourceRefs: entry.sourceRefs
  });
}

export function buildAliasSearchIndex(entries, { words = [], allowCanonicalCollisions = false } = {}) {
  const canonicalKeys = new Set(words.map((word) => normalizeAlias(word.word)));
  const canonicalLookup = buildCanonicalLookup(words);
  const candidatesByAlias = new Map();
  for (const entry of entries ?? []) {
    const alias = normalizeAlias(entry.alias);
    if (!alias) continue;
    const canonicalId = entry.canonicalId ?? canonicalLookup.get(normalizeAlias(entry.canonicalTerm))?.id;
    const candidate = canonicalId === undefined ? entry : { ...entry, canonicalId };
    const candidates = candidatesByAlias.get(alias) ?? [];
    candidates.push(candidate);
    candidatesByAlias.set(alias, candidates);
  }

  const byAlias = new Map();
  for (const [alias, candidates] of candidatesByAlias) {
    const targetIds = new Set(candidates.map((entry) => entry.canonicalId));
    if (targetIds.size > 1) throw new Error(`alias ${alias} maps to multiple canonical IDs`);
    if (!allowCanonicalCollisions && canonicalKeys.has(alias)) continue;
    const [first, ...duplicates] = candidates;
    for (const duplicate of duplicates) {
      if (metadataKey(first) !== metadataKey(duplicate)) throw new Error(`alias ${alias} has conflicting metadata`);
    }
    byAlias.set(alias, first);
  }
  return byAlias;
}

export function validateAliasPayload(payload, { words = [] } = {}) {
  const errors = [];
  if (payload?.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (payload?.policyVersion !== "kice-2022-word-family-v1") errors.push("policyVersion is invalid");
  const expectedStats = { total: payload?.aliases?.length ?? 0, inflection: 0, derivation: 0, "explicit-form": 0, "related-form": 0 };
  const canonicalIds = new Set(words.map((word) => word.id));
  const canonicalTerms = new Set(words.map((word) => normalizeAlias(word.word)));
  const sourceRefs = (payload?.aliases ?? []).flatMap((entry) => entry.sourceRefs ?? []);
  const sourceValidation = validateSourceRegistry(payload?.sources, { referencedSourceIds: sourceRefs, requireWordApproval: true });
  errors.push(...sourceValidation.errors);
  const sourceIds = new Set(sourceValidation.sourceById.keys());
  const seen = new Set();
  for (const [index, entry] of (payload?.aliases ?? []).entries()) {
    for (const field of ["alias", "normalizedAlias", "relation", "verificationClass", "senseRef"]) {
      if (typeof entry?.[field] !== "string" || !entry[field].trim()) errors.push(`aliases[${index}].${field} must be non-empty`);
    }
    if (!Number.isInteger(entry?.canonicalId) || entry.canonicalId <= 0) {
      errors.push(`aliases[${index}].canonicalId must be a positive integer`);
    } else if (!canonicalIds.has(entry.canonicalId)) {
      errors.push(`aliases[${index}].canonicalId is unresolved`);
    }
    if (!RELATIONS.has(entry?.relation)) errors.push(`aliases[${index}].relation is invalid`);
    if (entry?.verified !== true) errors.push(`aliases[${index}].verified must be true`);
    if (RELATIONS.has(entry?.relation)) expectedStats[entry.relation] += 1;
    if (!VERIFICATION_CLASSES.has(entry?.verificationClass)) errors.push(`aliases[${index}].verificationClass is invalid`);
    if (!Array.isArray(entry?.partOfSpeech) || entry.partOfSpeech.length === 0) errors.push(`aliases[${index}].partOfSpeech is empty`);
    if (!Array.isArray(entry?.sourceRefs) || entry.sourceRefs.length === 0) errors.push(`aliases[${index}].sourceRefs is empty`);
    if (entry?.sourceRefs?.some((source) => !sourceIds.has(source))) errors.push(`aliases[${index}] references unknown source`);
    for (const sourceRef of entry?.sourceRefs ?? []) {
      const source = sourceValidation.sourceById.get(sourceRef);
      if (source && source.sourceClass !== SOURCE_CLASS_BY_VERIFICATION[entry.verificationClass]) {
        errors.push(`aliases[${index}] verificationClass ${entry.verificationClass} conflicts with sourceClass ${source.sourceClass}`);
      }
    }
    const key = normalizeAlias(entry?.alias);
    if (canonicalTerms.has(key)) errors.push(`aliases[${index}] normalized alias ${key} collides with a canonical term`);
    if (entry?.normalizedAlias !== key) errors.push(`aliases[${index}].normalizedAlias is not normalized`);
    if (seen.has(key)) errors.push(`aliases[${index}] duplicates normalized alias ${key}`);
    seen.add(key);
  }
  for (const [key, expected] of Object.entries(expectedStats)) {
    if (payload?.stats?.[key] !== expected) errors.push(`stats.${key} must equal ${expected}`);
  }
  return { errors };
}

function matchRecord(word, matchedTerm, source, score, metadata = {}) {
  return { word, match: { matchedTerm, source, score, ...metadata } };
}

export function rankWordMatches({ words, aliases, query, category = "all" }) {
  const englishQuery = normalizeAlias(query);
  const koreanQuery = normalizeKorean(query);
  if (!englishQuery && !koreanQuery) return [];
  const aliasByTerm = buildAliasSearchIndex(aliases, { words });
  const canonicalById = new Map(words.map((word) => [word.id, word]));
  const ranked = [];
  for (const word of words) {
    if (category !== "all" && word.category !== category) continue;
    const canonical = normalizeAlias(word.word);
    const forms = (word.forms ?? []).map(normalizeAlias);
    const englishKeywords = (word.searchKeywords?.english ?? []).map(normalizeAlias);
    const koreanKeywords = (word.searchKeywords?.korean ?? []).map(normalizeKorean);
    if (canonical === englishQuery) ranked.push(matchRecord(word, word.word, "canonical", 700));
    else if (forms.includes(englishQuery) || englishKeywords.includes(englishQuery)) ranked.push(matchRecord(word, query, "form", 600));
    else if (aliasByTerm.has(englishQuery) && canonicalById.has(aliasByTerm.get(englishQuery).canonicalId)) {
      const alias = aliasByTerm.get(englishQuery);
      if (alias.canonicalId === word.id) ranked.push(matchRecord(word, alias.alias, "alias", 500, { relation: alias.relation, verificationClass: alias.verificationClass }));
    } else if (koreanKeywords.includes(koreanQuery)) ranked.push(matchRecord(word, query, "korean", 400));
    else if (englishKeywords.some((value) => value.startsWith(englishQuery))) ranked.push(matchRecord(word, query, "prefix", 300));
    else if (englishKeywords.some((value) => value.includes(englishQuery))) ranked.push(matchRecord(word, query, "contains", 100));
  }
  return ranked.sort((left, right) => right.match.score - left.match.score || left.word.id - right.word.id);
}
