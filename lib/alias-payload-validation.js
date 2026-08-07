const RELATIONS = new Set(["inflection", "derivation", "explicit-form", "related-form"]);
const VERIFICATION_CLASSES = new Set(["official", "dictionary-verified", "product-policy"]);
const SOURCE_CLASSES = new Set(["official-curriculum", "dictionary", "product-policy"]);
const EVIDENCE_TYPES = new Set(["public-url", "repository-record"]);
const SOURCE_CLASS_BY_VERIFICATION = {
  official: "official-curriculum",
  "dictionary-verified": "dictionary",
  "product-policy": "product-policy"
};

import { normalizeAlias as normalize } from "./alias-index.js";

function metadataKey(entry) {
  return JSON.stringify({
    canonicalId: entry?.canonicalId,
    relation: entry?.relation ?? null,
    verificationClass: entry?.verificationClass ?? null,
    partOfSpeech: entry?.partOfSpeech ?? null,
    senseRef: entry?.senseRef ?? null,
    sourceRefs: entry?.sourceRefs ?? []
  });
}

function validateSources(sources, referencedSourceIds) {
  const errors = [];
  const sourceById = new Map();
  for (const [index, source] of (sources ?? []).entries()) {
    const label = `sources[${index}]`;
    for (const field of ["id", "registryId", "name", "url", "sourceClass", "licenseStatus"]) {
      if (typeof source?.[field] !== "string" || !source[field].trim()) errors.push(`${label}.${field} must be non-empty`);
    }
    if (source?.id && sourceById.has(source.id)) errors.push(`${label}.id must be unique`);
    if (source?.id) sourceById.set(source.id, source);
    if (source?.registryId !== source?.id) errors.push(`${label}.registryId must match id`);
    if (source?.url && !/^https:\/\//.test(source.url)) errors.push(`${label}.url must use https`);
    if (!SOURCE_CLASSES.has(source?.sourceClass)) errors.push(`${label}.sourceClass is invalid`);
    if (source?.licenseStatus !== "verified") errors.push(`${label}.licenseStatus must be verified`);
    if (!Array.isArray(source?.approvedFor) || source.approvedFor.length === 0) errors.push(`${label}.approvedFor must be non-empty`);
    if (source?.approvedFor?.some((value) => typeof value !== "string" || !value.trim())) errors.push(`${label}.approvedFor must contain strings`);
    if (Array.isArray(source?.approvedFor) && !source.approvedFor.includes("word")) errors.push(`${label}.approvedFor must include word`);
    const evidence = source?.permissionEvidence;
    if (!EVIDENCE_TYPES.has(evidence?.type)) errors.push(`${label}.permissionEvidence.type must be public-url or repository-record`);
    if (typeof evidence?.ref !== "string" || !evidence.ref.trim()) errors.push(`${label}.permissionEvidence.ref must be non-empty`);
  }
  for (const sourceId of referencedSourceIds) {
    const source = sourceById.get(sourceId);
    if (!source) errors.push(`referenced source ${sourceId} is unknown`);
    else if (!source.approvedFor?.includes("word")) errors.push(`referenced source ${sourceId} is not approved for word`);
  }
  return { errors, sourceById };
}

export function validateAliasPayload(payload, { words = [], allowRuntimeCollisions = false } = {}) {
  const errors = [];
  if (payload?.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (payload?.policyVersion !== "kice-2022-word-family-v1") errors.push("policyVersion is invalid");
  if (!Array.isArray(payload?.aliases)) errors.push("aliases must be an array");
  const aliases = Array.isArray(payload?.aliases) ? payload.aliases : [];
  const canonicalWords = (Array.isArray(words) ? words : [])
    .filter((word) => word && typeof word === "object" && !Array.isArray(word));
  const canonicalIds = new Set(canonicalWords.map((word) => word.id));
  const canonicalTerms = new Set(canonicalWords.map((word) => normalize(word.word)));
  const sourceRefs = aliases.flatMap((entry) => Array.isArray(entry?.sourceRefs) ? entry.sourceRefs : []);
  const sourceValidation = validateSources(payload?.sources, sourceRefs);
  errors.push(...sourceValidation.errors);
  const sourceIds = new Set(sourceValidation.sourceById.keys());
  const targetsByAlias = new Map();
  const stats = { total: aliases.length, inflection: 0, derivation: 0, "explicit-form": 0, "related-form": 0 };
  const seenAliases = new Set();

  for (const [index, entry] of aliases.entries()) {
    for (const field of ["alias", "normalizedAlias", "relation", "verificationClass", "senseRef"]) {
      if (typeof entry?.[field] !== "string" || !entry[field].trim()) errors.push(`aliases[${index}].${field} must be non-empty`);
    }
    if (!Number.isInteger(entry?.canonicalId) || entry.canonicalId <= 0) errors.push(`aliases[${index}].canonicalId must be a positive integer`);
    else if (!canonicalIds.has(entry.canonicalId)) errors.push(`aliases[${index}].canonicalId is unresolved`);
    if (!RELATIONS.has(entry?.relation)) errors.push(`aliases[${index}].relation is invalid`);
    else stats[entry.relation] += 1;
    if (!VERIFICATION_CLASSES.has(entry?.verificationClass)) errors.push(`aliases[${index}].verificationClass is invalid`);
    if (entry?.verified !== true) errors.push(`aliases[${index}].verified must be true`);
    if (!Array.isArray(entry?.partOfSpeech) || entry.partOfSpeech.length === 0) errors.push(`aliases[${index}].partOfSpeech is empty`);
    if (!Array.isArray(entry?.sourceRefs) || entry.sourceRefs.length === 0) errors.push(`aliases[${index}].sourceRefs is empty`);
    if (entry?.sourceRefs?.some((source) => !sourceIds.has(source))) errors.push(`aliases[${index}] references unknown source`);
    for (const sourceRef of entry?.sourceRefs ?? []) {
      const source = sourceValidation.sourceById.get(sourceRef);
      if (source && source.sourceClass !== SOURCE_CLASS_BY_VERIFICATION[entry.verificationClass]) {
        errors.push(`aliases[${index}] verificationClass ${entry.verificationClass} conflicts with sourceClass ${source.sourceClass}`);
      }
    }
    const key = normalize(entry?.alias);
    if (!allowRuntimeCollisions && canonicalTerms.has(key)) {
      errors.push(`aliases[${index}] normalized alias ${key} collides with a canonical term`);
    }
    if (entry?.normalizedAlias !== key) errors.push(`aliases[${index}].normalizedAlias is not normalized`);
    if (seenAliases.has(key)) {
      if (!allowRuntimeCollisions) {
        errors.push(`aliases[${index}] duplicates normalized alias ${key}`);
      } else {
        const first = aliases.find((candidate) => normalize(candidate?.alias) === key);
        if (metadataKey(first) !== metadataKey(entry)) {
          errors.push(`alias ${key} has conflicting metadata`);
        }
      }
    }
    seenAliases.add(key);
    const targets = targetsByAlias.get(key) ?? new Set();
    targets.add(entry?.canonicalId);
    targetsByAlias.set(key, targets);
  }
  for (const [alias, targets] of targetsByAlias) {
    if (targets.size > 1) errors.push(`alias ${alias} maps to multiple canonical IDs`);
  }
  for (const [key, expected] of Object.entries(stats)) {
    if (payload?.stats?.[key] !== expected) errors.push(`stats.${key} must equal ${expected}`);
  }
  return { errors };
}
