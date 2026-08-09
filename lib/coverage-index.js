import { normalizeAlias } from "./alias-index.js";

export function normalizeCoverageTerm(value) {
  return normalizeAlias(String(value ?? ""));
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonEmptyStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
}

function isSchoolLevelArray(value) {
  return isNonEmptyStringArray(value) && value.every((level) => ["elementary", "middle"].includes(level));
}

function isGradeRefArray(value) {
  return isNonEmptyStringArray(value) && value.every((grade) => /^[3-9]$/.test(grade));
}

function isValidScopeMetadata(scope) {
  return isSchoolLevelArray(scope.schoolLevels) &&
    isGradeRefArray(scope.gradeRefs) &&
    isNonEmptyString(scope.publisher) &&
    isNonEmptyStringArray(scope.textbookRefs) &&
    isPositiveInteger(scope.revisionYear);
}

function isSha256Hash(value) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function hasVerifiedTextbookPermission(source) {
  const evidence = source?.permissionEvidence;
  return Array.isArray(source?.approvedFor) &&
    source.approvedFor.includes("word") &&
    isRecord(evidence) &&
    ["public-url", "repository-record"].includes(evidence.type) &&
    isNonEmptyString(evidence.ref);
}

function sameHashPair(left, right) {
  return isSha256Hash(left?.artifactSha256) &&
    isSha256Hash(left?.extractedInputSha256) &&
    isSha256Hash(right?.artifactSha256) &&
    isSha256Hash(right?.extractedInputSha256) &&
      left.artifactSha256 === right?.artifactSha256 &&
      left.extractedInputSha256 === right?.extractedInputSha256;
}

function addEntry(index, entry) {
  const canonicalId = entry.canonicalId;
  const term = normalizeCoverageTerm(entry.term);
  if (Number.isInteger(canonicalId)) {
    const existing = index.byCanonicalId.get(canonicalId) ?? [];
    existing.push(entry);
    index.byCanonicalId.set(canonicalId, existing);
  }
  if (term && entry.scopeId) {
    const scopedTermKey = `${entry.scopeId}\u0000${term}`;
    const existing = index.byScopeTerm.get(scopedTermKey) ?? [];
    existing.push(entry);
    index.byScopeTerm.set(scopedTermKey, existing);
  }
  index.entries.push(entry);
}

/** Build a fail-closed index of registry-bound, verified textbook evidence. */
export function buildCoverageIndex({ manifest, registry, words = [] } = {}) {
  const errors = [];
  const byCanonicalId = new Map();
  const byScopeTerm = new Map();
  const index = { byCanonicalId, byScopeTerm, byTerm: byScopeTerm, entries: [] };
  const wordRecords = Array.isArray(words) ? words.filter(isRecord) : [];
  const wordById = new Map(wordRecords.map((word) => [word.id, word]));
  const wordByTerm = new Map(
    wordRecords.map((word) => [normalizeCoverageTerm(word.word), word])
  );
  const registryIsValid = isRecord(registry) && Array.isArray(registry.sources) && Array.isArray(registry.artifacts);
  const registryItemsAreValid = registryIsValid &&
    registry.sources.every(isRecord) &&
    registry.artifacts.every(isRecord);
  const sources = new Map((registryItemsAreValid ? registry.sources : []).map((source) => [source.registryId ?? source.id, source]));
  const artifacts = new Map((registryItemsAreValid ? registry.artifacts : []).map((artifact) => [artifact.artifactId, artifact]));
  const manifestScopes = isRecord(manifest) && Array.isArray(manifest.scopes) ? manifest.scopes : [];

  if (!isRecord(manifest) || manifest.schemaVersion !== 1 || !Array.isArray(manifest.scopes)) {
    errors.push("coverage manifest schema is invalid");
  }
  if (!registryIsValid) {
    errors.push("source registry schema is invalid");
  } else if (!registryItemsAreValid) {
    errors.push("source registry entries are invalid");
  }

  for (const scope of manifestScopes) {
    if (!isRecord(scope) || scope.status !== "verified") continue;
    const scopeId = scope.scopeId ?? scope.id;
    if (!scopeId || !Array.isArray(scope.artifacts) || !Array.isArray(scope.coverage)) {
      errors.push(`verified coverage scope ${scopeId ?? "(missing)"} is malformed`);
      continue;
    }
    if (!isValidScopeMetadata(scope)) {
      errors.push(`verified coverage scope ${scopeId} school metadata is incomplete or invalid`);
      continue;
    }
    const verifiedArtifacts = new Map();
    for (const manifestArtifact of scope.artifacts) {
      const registered = artifacts.get(manifestArtifact?.artifactId);
      const source = sources.get(manifestArtifact?.registryId);
      if (!registered || manifestArtifact?.registryId !== registered?.registryId || !sameHashPair(manifestArtifact, registered)) {
        errors.push(`coverage artifact ${manifestArtifact?.artifactId ?? "(missing)"} is not registry-bound`);
        continue;
      }
      if (!source || source.sourceClass !== "textbook" || source.licenseStatus !== "verified" || registered.licenseStatus !== "verified") {
        errors.push(`coverage artifact ${manifestArtifact.artifactId} source is not verified`);
        continue;
      }
      if (!hasVerifiedTextbookPermission(source)) {
        errors.push(`coverage artifact ${manifestArtifact.artifactId} source permission is incomplete`);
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
      if (coverage?.status !== "verified") continue;
      if (!sameHashPair(coverage, artifactRecord.artifact)) continue;
      const term = normalizeCoverageTerm(coverage?.normalizedTerm ?? coverage?.term);
      if (!isPositiveInteger(coverage?.canonicalId)) {
        errors.push(`coverage entry for ${term || "(missing)"} has an invalid canonicalId`);
        continue;
      }
      const word = wordById.get(coverage.canonicalId);
      if (!word) {
        errors.push(`coverage entry for ${term || "(missing)"} references an unknown canonicalId`);
        continue;
      }
      if (!term || normalizeCoverageTerm(word.word) !== term) {
        errors.push(`coverage entry for ${term || "(missing)"} does not match canonical word`);
        continue;
      }
      const sourceRef = artifactRecord.source.registryId ?? artifactRecord.source.id;
      const entryIsComplete = isNonEmptyString(scopeId) &&
        isNonEmptyString(artifactRecord.artifact.artifactId) &&
        isNonEmptyString(sourceRef) &&
        sameHashPair(coverage, artifactRecord.artifact) &&
        isNonEmptyString(term) &&
        Number.isInteger(word.id) && word.id > 0;
      if (!entryIsComplete) {
        errors.push(`coverage entry for ${term || "(missing)"} is incomplete`);
        continue;
      }
      addEntry(index, {
        canonicalId: word.id,
        term: word.word,
        scopeId,
        schoolLevels: scope.schoolLevels,
        gradeRefs: scope.gradeRefs,
        publisher: scope.publisher,
        textbookRefs: scope.textbookRefs,
        revisionYear: scope.revisionYear,
        artifactId: artifactRecord.artifact.artifactId,
        sourceRef
      });
    }
  }

  const entries = index.entries;
  if (entries.length === 0) errors.push("no verified textbook coverage is available");
  if (errors.length > 0) {
    entries.length = 0;
    byCanonicalId.clear();
    byScopeTerm.clear();
  }
  return {
    valid: errors.length === 0,
    errors,
    entries,
    byCanonicalId,
    byScopeTerm,
    byTerm: byScopeTerm,
    scopes: registryItemsAreValid ? manifestScopes.filter((scope) => scope.status === "verified") : []
  };
}

export function findCoverageForWord(index, word) {
  if (!index?.valid || !word) return null;
  const byId = index.byCanonicalId?.get(word.id) ?? [];
  if (byId.length > 0) return aggregateCoverageEntries(byId);
  const term = normalizeCoverageTerm(word.word);
  const termMatches = index.entries?.filter((entry) => normalizeCoverageTerm(entry.term) === term) ?? [];
  return termMatches.length === 1 ? termMatches[0] : null;
}

function aggregateCoverageEntries(entries) {
  const sorted = [...entries].sort((left, right) =>
    String(left.scopeId).localeCompare(String(right.scopeId)) ||
    String(left.artifactId).localeCompare(String(right.artifactId))
  );
  if (sorted.length === 1) return sorted[0];
  const unique = (values) => [...new Set(values.filter(Boolean))];
  return {
    canonicalId: sorted[0].canonicalId,
    term: sorted[0].term,
    scopeId: null,
    scopeIds: unique(sorted.map((entry) => entry.scopeId)),
    schoolLevels: unique(sorted.flatMap((entry) => entry.schoolLevels ?? [])),
    gradeRefs: unique(sorted.flatMap((entry) => entry.gradeRefs ?? [])).sort(),
    publisher: unique(sorted.map((entry) => entry.publisher)).join(", ") || null,
    textbookRefs: unique(sorted.flatMap((entry) => entry.textbookRefs ?? [])),
    artifactIds: unique(sorted.map((entry) => entry.artifactId)),
    sourceRefs: unique(sorted.map((entry) => entry.sourceRef))
  };
}
