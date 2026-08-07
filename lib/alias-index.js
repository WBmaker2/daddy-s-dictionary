export function normalizeAlias(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function metadataKey(entry, canonicalId) {
  return JSON.stringify({
    canonicalId,
    relation: entry.relation ?? null,
    verificationClass: entry.verificationClass ?? null,
    partOfSpeech: entry.partOfSpeech ?? null,
    senseRef: entry.senseRef ?? null,
    sourceRefs: entry.sourceRefs ?? []
  });
}

function getEntries(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.aliases)) return payload.aliases;
  throw new Error("Invalid alias payload.");
}

export function buildAliasIndex(payload, { words = [] } = {}) {
  const canonicalTerms = new Set(words.map((word) => normalizeAlias(word.word)));
  const canonicalIds = new Set(words.map((word) => word.id));
  const candidatesByAlias = new Map();

  for (const entry of getEntries(payload)) {
    const alias = normalizeAlias(entry?.alias);
    const canonicalId = entry?.canonicalId;
    if (!alias || !Number.isInteger(canonicalId) || !canonicalIds.has(canonicalId)) {
      throw new Error(`Invalid alias entry for ${entry?.alias ?? "unknown"}.`);
    }

    const candidates = candidatesByAlias.get(alias) ?? [];
    candidates.push({ entry, canonicalId });
    candidatesByAlias.set(alias, candidates);
  }

  const byAlias = new Map();
  const metadataByAlias = new Map();
  const aliasesByCanonicalId = new Map();
  const excluded = [];

  for (const [alias, candidates] of candidatesByAlias) {
    const targetIds = new Set(candidates.map(({ canonicalId }) => canonicalId));
    if (targetIds.size > 1) {
      throw new Error(`alias ${alias} maps to multiple canonical IDs`);
    }

    if (canonicalTerms.has(alias)) {
      excluded.push({ alias, reason: "canonical-collision" });
      continue;
    }

    const [{ entry, canonicalId }, ...duplicates] = candidates;
    const key = metadataKey(entry, canonicalId);
    if (duplicates.some(({ entry: duplicate, canonicalId: duplicateId }) => metadataKey(duplicate, duplicateId) !== key)) {
      throw new Error(`alias ${alias} has conflicting metadata`);
    }

    const metadata = {
      canonicalId,
      matchedTerm: alias,
      relation: entry.relation ?? null
    };
    byAlias.set(alias, canonicalId);
    metadataByAlias.set(alias, metadata);
    const canonicalAliases = aliasesByCanonicalId.get(canonicalId) ?? [];
    canonicalAliases.push({ alias, metadata });
    aliasesByCanonicalId.set(canonicalId, canonicalAliases);
  }

  return { byAlias, metadataByAlias, aliasesByCanonicalId, excluded };
}
