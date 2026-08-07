import { validateManifest } from "./coverage-manifest.mjs";
import { validateRegistry } from "./source-registry-validation.mjs";
import { normalizeAlias } from "./word-family-rules.mjs";

function validateTextbook(textbook, words, errors) {
  if (!textbook || typeof textbook !== "object") return { total: 0 };
  if (textbook.schemaVersion !== 1) errors.push("textbook-words schemaVersion must be 1");
  if (!Array.isArray(textbook.words)) errors.push("textbook-words words must be an array");
  const entries = textbook.words ?? [];
  const ids = new Set(words.map((word) => word.id));
  const terms = new Set();
  for (const entry of entries) {
    if (entry.category !== "textbook") errors.push(`textbook entry ${entry.id} category must be textbook`);
    if (!Number.isInteger(entry.id) || entry.id <= 0) errors.push(`textbook entry ${entry.id} id must be positive`);
    if (ids.has(entry.id)) errors.push(`textbook entry ${entry.id} duplicates canonical ID`);
    const normalized = normalizeAlias(entry.word);
    if (!normalized) errors.push(`textbook entry ${entry.id} word is required`);
    if (terms.has(normalized)) errors.push(`duplicate normalized term ${normalized} in textbook words`);
    terms.add(normalized);
  }
  if (textbook.stats?.total !== entries.length) errors.push(`textbook stats.total expected ${entries.length}, got ${textbook.stats?.total}`);
  if (textbook.stats?.textbook !== entries.length) errors.push(`textbook stats.textbook expected ${entries.length}, got ${textbook.stats?.textbook}`);
  return { total: entries.length };
}

export function validateCoverageData({ rootDir = process.cwd(), manifest, registry = null, textbook = null, words = [] } = {}) {
  const errors = [];
  if (registry) {
    try { validateRegistry(registry, { rootDir }); } catch (error) { errors.push(`source registry: ${error.message}`); }
  }
  if (!manifest || manifest.schemaVersion !== 1) errors.push("coverage manifest schema is invalid");
  if (manifest) errors.push(...validateManifest(manifest, { rootDir, registry }).errors);
  if (manifest && registry) {
    const registeredArtifacts = new Map((registry.artifacts ?? []).map((artifact) => [artifact.artifactId, artifact]));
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
  const textbookSummary = validateTextbook(textbook, words, errors);
  const canonicalTerms = new Set();
  for (const word of words) {
    const normalized = normalizeAlias(word.word);
    if (canonicalTerms.has(normalized)) errors.push(`duplicate normalized term ${normalized} in canonical data`);
    canonicalTerms.add(normalized);
  }
  const scopes = manifest?.scopes ?? [];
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
