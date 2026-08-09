import { validateManifest } from "./coverage-manifest.mjs";
import { validateRegistry } from "./source-registry-validation.mjs";
import { normalizeAlias } from "./word-family-rules.mjs";

function validateTextbook(textbook, words, registry, errors) {
  if (!textbook || typeof textbook !== "object") return { total: 0 };
  if (textbook.schemaVersion !== 1) errors.push("textbook-words schemaVersion must be 1");
  if (!Array.isArray(textbook.words)) errors.push("textbook-words words must be an array");
  const entries = Array.isArray(textbook.words) ? textbook.words : [];
  const canonicalWords = Array.isArray(words) ? words : [];
  if (!Array.isArray(words)) errors.push("canonical words must be an array");
  const validCanonicalWords = canonicalWords.filter((word) => word && typeof word === "object" && !Array.isArray(word));
  const ids = new Set(validCanonicalWords.map((word) => word.id));
  const canonicalTerms = new Set(validCanonicalWords.map((word) => normalizeAlias(word.word)).filter(Boolean));
  const terms = new Set();
  const sourceById = new Map((Array.isArray(registry?.sources) ? registry.sources : [])
    .filter((source) => source && typeof source === "object" && !Array.isArray(source))
    .map((source) => [source.registryId ?? source.id, source]));
  const requireNonEmptyArray = (entry, field, values) => {
    if (!Array.isArray(values) || values.length === 0 || values.some((value) => typeof value !== "string" || !value.trim())) {
      errors.push(`textbook entry ${entry.id} ${field} must be non-empty`);
    }
  };
  const requireSources = (entry, field, refs, approvedFor) => {
    requireNonEmptyArray(entry, field, refs);
    if (!Array.isArray(refs) || refs.length === 0) return;
    for (const ref of refs) {
      const source = sourceById.get(ref);
      if (!source) errors.push(`textbook entry ${entry.id} ${field} references unknown source ${ref}`);
      else {
        if (source.licenseStatus !== "verified") errors.push(`textbook entry ${entry.id} ${field} source ${ref} is not verified`);
        if (!source.approvedFor?.includes(approvedFor)) errors.push(`textbook entry ${entry.id} ${field} source ${ref} is not approved for ${approvedFor}`);
        if (source.sourceClass !== "textbook") errors.push(`textbook entry ${entry.id} ${field} source ${ref} is not a textbook source`);
      }
    }
  };
  for (const [index, entry] of entries.entries()) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`textbook entry #${index + 1} must be an object`);
      continue;
    }
    if (entry.category !== "textbook") errors.push(`textbook entry ${entry.id} category must be textbook`);
    if (!Number.isInteger(entry.id) || entry.id <= 0) errors.push(`textbook entry ${entry.id} id must be positive`);
    if (ids.has(entry.id)) errors.push(`textbook entry ${entry.id} duplicates canonical ID`);
    const normalized = normalizeAlias(entry.word);
    if (!normalized) errors.push(`textbook entry ${entry.id} word is required`);
    if (normalized && canonicalTerms.has(normalized)) {
      errors.push(`textbook entry ${entry.id} normalized term ${normalized} collides with canonical word`);
    }
    if (terms.has(normalized)) errors.push(`duplicate normalized term ${normalized} in textbook words`);
    terms.add(normalized);
    requireNonEmptyArray(entry, "schoolLevels", entry.schoolLevels);
    requireNonEmptyArray(entry, "gradeRefs", entry.gradeRefs);
    requireSources(entry, "sourceRefs", entry.sourceRefs, "word");
    for (const contentType of ["meaning", "pronunciation", "example"]) {
      requireSources(entry, `contentSourceRefs.${contentType}`, entry.contentSourceRefs?.[contentType], contentType);
    }
  }
  if (textbook.stats?.total !== entries.length) errors.push(`textbook stats.total expected ${entries.length}, got ${textbook.stats?.total}`);
  if (textbook.stats?.textbook !== entries.length) errors.push(`textbook stats.textbook expected ${entries.length}, got ${textbook.stats?.textbook}`);
  return { total: entries.length };
}

export function validateCoverageData({ rootDir = process.cwd(), manifest, registry = null, textbook = null, words = [] } = {}) {
  const errors = [];
  let hasMalformedSources = false;
  let hasMalformedArtifacts = false;
  const registryIsObject = registry && typeof registry === "object" && !Array.isArray(registry);
  if (!registryIsObject) {
    errors.push(`source registry: ${registry == null ? "required" : "must be an object"}`);
  } else {
    const sourcesAreArray = Array.isArray(registry.sources);
    if (!sourcesAreArray) {
      errors.push("source registry: sources must be an array");
    }
    const malformedSources = sourcesAreArray
      ? registry.sources
        .map((source, index) => ({ source, index }))
        .filter(({ source }) => !source || typeof source !== "object" || Array.isArray(source))
      : [];
    for (const { index } of malformedSources) {
      errors.push(`source registry: sources[${index}] must be an object`);
    }
    hasMalformedSources = malformedSources.length > 0;
    const artifactsAreArray = Array.isArray(registry.artifacts);
    if (!artifactsAreArray) {
      errors.push("source registry: artifacts must be an array");
    }
    const malformedArtifacts = artifactsAreArray
      ? registry.artifacts
        .map((artifact, index) => ({ artifact, index }))
        .filter(({ artifact }) => !artifact || typeof artifact !== "object" || Array.isArray(artifact))
      : [];
    for (const { index } of malformedArtifacts) {
      errors.push(`source registry: artifacts[${index}] must be an object`);
    }
    hasMalformedArtifacts = malformedArtifacts.length > 0;
    if (malformedSources.length === 0 && malformedArtifacts.length === 0 && artifactsAreArray) {
      try { validateRegistry(registry, { rootDir }); } catch (error) { errors.push(`source registry: ${error.message}`); }
    }
  }
  if (!manifest || manifest.schemaVersion !== 1) errors.push("coverage manifest schema is invalid");
  const registryShapeIsValid = registryIsObject && !hasMalformedSources && !hasMalformedArtifacts && Array.isArray(registry.sources) && Array.isArray(registry.artifacts);
  if (manifest) errors.push(...validateManifest(manifest, { rootDir, registry: registryShapeIsValid ? registry : null }).errors);
  if (manifest && registryShapeIsValid) errors.push(...validateManifestSources(manifest.sources, registry, errors));
  if (manifest && registryShapeIsValid) {
    const registeredArtifacts = new Map(registry.artifacts.map((artifact) => [artifact.artifactId, artifact]));
    for (const scope of manifest.scopes ?? []) {
      for (const artifact of scope.artifacts ?? []) {
        const registered = registeredArtifacts.get(artifact.artifactId);
        if (!registered) {
          errors.push(`coverage artifact ${artifact.artifactId} is not registered`);
          continue;
        }
        for (const field of ["artifactSha256", "extractedInputSha256"]) {
          if (artifact[field] !== registered[field]) errors.push(`coverage artifact ${artifact.artifactId} ${field} does not match registry`);
        }
      }
    }
  }
  const textbookSummary = validateTextbook(textbook, words, registry, errors);
  const canonicalTerms = new Set();
  if (!Array.isArray(words)) errors.push("canonical words must be an array");
  for (const [index, word] of (Array.isArray(words) ? words : []).entries()) {
    if (!word || typeof word !== "object" || Array.isArray(word)) {
      errors.push(`canonical word entry #${index + 1} must be an object`);
      continue;
    }
    const normalized = normalizeAlias(word.word);
    if (canonicalTerms.has(normalized)) errors.push(`duplicate normalized term ${normalized} in canonical data`);
    canonicalTerms.add(normalized);
  }
  const scopes = manifest?.scopes ?? [];
  const canonicalById = new Map((Array.isArray(words) ? words : []).map((word) => [word?.id, word]));
  for (const scope of scopes) {
    for (const coverage of scope.coverage ?? []) {
      if (coverage.status !== "verified") continue;
      const canonical = canonicalById.get(coverage.canonicalId);
      if (!canonical) errors.push(`coverage canonicalId ${coverage.canonicalId} is unknown`);
      else if (normalizeAlias(canonical.word) !== normalizeAlias(coverage.normalizedTerm ?? coverage.term)) {
        errors.push(`coverage canonicalId ${coverage.canonicalId} does not match normalized term`);
      }
    }
  }
  const status = scopes.some((scope) => scope.status === "unavailable") ? "unavailable" : "available";
  return {
    ok: errors.length === 0,
    errors,
    summary: {
      status,
      textbookTotal: textbookSummary.total,
      scopeCount: scopes.length,
      coveredArtifacts: scopes.reduce((sum, scope) => sum + (scope.coveredArtifacts ?? 0), 0),
      expectedArtifacts: scopes.reduce((sum, scope) => sum + (scope.expectedArtifacts ?? 0), 0)
    }
  };
}

function validateManifestSources(manifestSources, registry) {
  const errors = [];
  if (!Array.isArray(manifestSources)) return errors;
  const registrySources = new Map((Array.isArray(registry?.sources) ? registry.sources : [])
    .filter((source) => source && typeof source === "object" && !Array.isArray(source))
    .map((source) => [source.registryId ?? source.id, source]));
  const artifacts = new Map((Array.isArray(registry?.artifacts) ? registry.artifacts : [])
    .filter((artifact) => artifact && typeof artifact === "object" && !Array.isArray(artifact))
    .map((artifact) => [artifact.artifactId, artifact]));
  const comparableFields = ["sourceClass", "url", "licenseStatus", "approvedFor", "permissionEvidence", "name", "title"];
  const hashFields = ["artifactSha256", "extractedInputSha256", "sha256", "hash"];
  const sameValue = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  for (const [index, source] of manifestSources.entries()) {
    const label = `manifest sources[${index}]`;
    const record = source && typeof source === "object" ? source : {};
    if (typeof record.registryId !== "string" || !record.registryId.trim()) errors.push(`${label}.registryId is required`);
    if (record.id && record.registryId && record.id !== record.registryId) {
      errors.push(`${label}.id must match registryId`);
    }
    const sourceId = record.registryId ?? record.id;
    const registered = registrySources.get(sourceId);
    if (!registered) {
      errors.push(`${label} references unknown source ${sourceId ?? "(missing id)"}`);
      continue;
    }
    for (const field of comparableFields) {
      if (record[field] === undefined) continue;
      const expected = field === "name" || field === "title" ? (registered.name ?? registered.title) : registered[field];
      if (!sameValue(record[field], expected)) errors.push(`${label} ${field} does not match registry`);
    }
    for (const field of hashFields) {
      if (record[field] === undefined) continue;
      const matchingArtifacts = [...artifacts.values()].filter((artifact) => artifact.registryId === sourceId);
      const artifact = record.artifactId ? artifacts.get(record.artifactId) : matchingArtifacts.length === 1 ? matchingArtifacts[0] : null;
      const expected = registered[field] ?? artifact?.[field];
      if (expected === undefined || record[field] !== expected) errors.push(`${label} ${field} does not match registry`);
    }
    if (record.artifactId) {
      const artifact = artifacts.get(record.artifactId);
      if (!artifact) errors.push(`${label} references unknown artifact ${record.artifactId}`);
      else if (artifact.registryId !== sourceId) errors.push(`${label} artifact registryId does not match source`);
    }
  }
  return errors;
}
