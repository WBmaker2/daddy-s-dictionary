import { normalizeAlias } from "./alias-index.js";

export function normalizeCoverageTerm(value) {
  return normalizeAlias(String(value ?? ""));
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sameHashPair(left, right) {
  return Boolean(
    left?.artifactSha256 &&
      left?.extractedInputSha256 &&
      left.artifactSha256 === right?.artifactSha256 &&
      left.extractedInputSha256 === right?.extractedInputSha256
  );
}

function addEntry(index, entry) {
  const canonicalId = entry.canonicalId;
  const term = normalizeCoverageTerm(entry.term);
  if (Number.isInteger(canonicalId)) {
    const existing = index.byCanonicalId.get(canonicalId) ?? [];
    existing.push(entry);
    index.byCanonicalId.set(canonicalId, existing);
  }
  if (term) {
    const existing = index.byTerm.get(term) ?? [];
    existing.push(entry);
    index.byTerm.set(term, existing);
  }
  index.entries.push(entry);
}

/** Build a fail-closed index of registry-bound, verified textbook evidence. */
export function buildCoverageIndex({ manifest, registry, words = [] } = {}) {
  const errors = [];
  const byCanonicalId = new Map();
  const byTerm = new Map();
  const index = { byCanonicalId, byTerm, entries: [] };
  const wordById = new Map(words.filter(isRecord).map((word) => [word.id, word]));
  const wordByTerm = new Map(
    words.filter(isRecord).map((word) => [normalizeCoverageTerm(word.word), word])
  );
  const sources = new Map((registry?.sources ?? []).map((source) => [source.registryId ?? source.id, source]));
  const artifacts = new Map((registry?.artifacts ?? []).map((artifact) => [artifact.artifactId, artifact]));

  if (!isRecord(manifest) || manifest.schemaVersion !== 1 || !Array.isArray(manifest.scopes)) {
    errors.push("coverage manifest schema is invalid");
  }
  if (!isRecord(registry) || !Array.isArray(registry.sources) || !Array.isArray(registry.artifacts)) {
    errors.push("source registry schema is invalid");
  }

  for (const scope of manifest?.scopes ?? []) {
    if (!isRecord(scope) || scope.status !== "verified") continue;
    const scopeId = scope.scopeId ?? scope.id;
    if (!scopeId || !Array.isArray(scope.artifacts) || !Array.isArray(scope.coverage)) {
      errors.push(`verified coverage scope ${scopeId ?? "(missing)"} is malformed`);
      continue;
    }
    const verifiedArtifacts = new Map();
    for (const manifestArtifact of scope.artifacts) {
      const registered = artifacts.get(manifestArtifact?.artifactId);
      const source = sources.get(manifestArtifact?.registryId ?? registered?.registryId);
      if (!registered || !sameHashPair(manifestArtifact, registered)) {
        errors.push(`coverage artifact ${manifestArtifact?.artifactId ?? "(missing)"} is not registry-bound`);
        continue;
      }
      if (!source || source.licenseStatus !== "verified" || registered.licenseStatus && registered.licenseStatus !== "verified") {
        errors.push(`coverage artifact ${manifestArtifact.artifactId} source is not verified`);
        continue;
      }
      if (registered.scopeId !== scopeId || manifestArtifact.scopeId && manifestArtifact.scopeId !== scopeId) {
        errors.push(`coverage artifact ${manifestArtifact.artifactId} scope is stale`);
        continue;
      }
      verifiedArtifacts.set(registered.artifactId, { artifact: registered, source });
    }

    for (const coverage of scope.coverage) {
      const artifactRecord = verifiedArtifacts.get(coverage?.artifactId);
      if (!artifactRecord || coverage?.scopeId && coverage.scopeId !== scopeId) continue;
      if (coverage?.artifactSha256 && coverage.artifactSha256 !== artifactRecord.artifact.artifactSha256) continue;
      if (coverage?.extractedInputSha256 && coverage.extractedInputSha256 !== artifactRecord.artifact.extractedInputSha256) continue;
      const term = normalizeCoverageTerm(coverage?.normalizedTerm ?? coverage?.term);
      const word = Number.isInteger(coverage?.canonicalId)
        ? wordById.get(coverage.canonicalId)
        : wordByTerm.get(term);
      if (!word || (term && normalizeCoverageTerm(word.word) !== term)) continue;
      addEntry(index, {
        canonicalId: word.id,
        term: word.word,
        scopeId,
        schoolLevels: scope.schoolLevels ?? coverage.schoolLevels ?? word.schoolCoreLevels ?? [],
        gradeRefs: scope.gradeRefs ?? coverage.gradeRefs ?? [],
        publisher: scope.publisher ?? coverage.publisher ?? null,
        textbookRefs: scope.textbookRefs ?? coverage.textbookRefs ?? [],
        revisionYear: scope.revisionYear ?? coverage.revisionYear ?? null,
        artifactId: artifactRecord.artifact.artifactId,
        sourceRef: artifactRecord.source.registryId ?? artifactRecord.source.id
      });
    }
  }

  const entries = index.entries;
  if (entries.length === 0) errors.push("no verified textbook coverage is available");
  return {
    valid: errors.length === 0,
    errors,
    entries,
    byCanonicalId,
    byTerm,
    scopes: manifest?.scopes?.filter((scope) => scope.status === "verified") ?? []
  };
}

export function findCoverageForWord(index, word) {
  if (!index?.valid || !word) return null;
  const byId = index.byCanonicalId?.get(word.id) ?? [];
  if (byId.length > 0) return byId[0];
  return index.byTerm?.get(normalizeCoverageTerm(word.word))?.[0] ?? null;
}
