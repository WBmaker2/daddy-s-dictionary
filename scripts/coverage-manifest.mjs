import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, sha256, validateRegistry } from "./source-registry-validation.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function normalizeTerm(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function ratio(covered, expected) { return expected === 0 ? 0 : covered / expected; }

export function buildManifest(input) {
  const scopes = (input.scopes ?? []).map((scope) => {
    const artifacts = scope.artifacts ?? [];
    const termInventory = scope.termInventory ?? [];
    const coverage = scope.coverage ?? [];
    const coveredArtifactKeys = new Set(coverage.map((item) => `${item.scopeId ?? scope.scopeId}+${item.artifactId}`));
    const coveredTermKeys = new Set(coverage.map((item) => `${item.scopeId ?? scope.scopeId}+${item.normalizedTerm ?? normalizeTerm(item.term)}`));
    const expectedArtifacts = artifacts.length;
    const expectedTermCount = new Set(termInventory.map((item) => `${item.scopeId ?? scope.scopeId}+${item.normalizedTerm ?? normalizeTerm(item.term)}`)).size;
    const coveredArtifacts = artifacts.filter((item) => coveredArtifactKeys.has(`${scope.scopeId}+${item.artifactId}`)).length;
    const coveredTermCount = termInventory.filter((item) => coveredTermKeys.has(`${scope.scopeId}+${item.normalizedTerm ?? normalizeTerm(item.term)}`)).length;
    return {
      ...scope,
      scopeId: scope.scopeId ?? scope.id,
      artifacts,
      termInventory,
      coverage,
      expectedArtifacts,
      coveredArtifacts,
      coverageRatio: ratio(coveredArtifacts, expectedArtifacts),
      expectedTermCount,
      coveredTermCount,
      termCoverageRatio: ratio(coveredTermCount, expectedTermCount)
    };
  });
  return { schemaVersion: 1, generatedAt: input.generatedAt ?? null, sources: input.sources ?? [], scopes };
}

export function validateManifest(manifest, { rootDir = ROOT, registry = null } = {}) {
  const errors = [];
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.scopes)) errors.push("manifest schema is invalid");
  const activeRegistry = registry ?? manifest?.registry ?? null;
  let registryIndex = null;
  if (activeRegistry) {
    try {
      registryIndex = validateRegistry(activeRegistry);
    } catch (error) { errors.push(error.message); }
  }
  for (const scope of manifest?.scopes ?? []) {
    const artifacts = scope.artifacts ?? [];
    const inventory = scope.termInventory ?? [];
    const coverage = scope.coverage ?? [];
    const artifactKeys = new Set();
    for (const artifact of artifacts) {
      const key = `${scope.scopeId}+${artifact.artifactId}`;
      if (artifactKeys.has(key)) errors.push(`duplicate artifact ${key}`);
      artifactKeys.add(key);
      if (artifact.artifactSha256 && !/^[a-f0-9]{64}$/.test(artifact.artifactSha256)) errors.push(`stale hash for ${key}`);
      const registered = registryIndex?.artifacts.find((item) => item.artifactId === artifact.artifactId);
      if (registered && artifact.artifactSha256 !== registered.artifactSha256) errors.push(`stale artifact hash for ${key}`);
      if (registered && artifact.extractedInputSha256 && artifact.extractedInputSha256 !== registered.extractedInputSha256) errors.push(`stale extracted hash for ${key}`);
      if (artifact.sourcePath) {
        try {
          const sourceBytes = fs.readFileSync(path.resolve(rootDir, artifact.sourcePath));
          if (artifact.artifactSha256 && sha256(sourceBytes) !== artifact.artifactSha256) errors.push(`artifact bytes do not match hash for ${key}`);
        } catch { errors.push(`artifact source is unavailable for ${key}`); }
      }
    }
    const termKeys = new Set();
    for (const term of inventory) {
      const key = `${scope.scopeId}+${term.normalizedTerm ?? normalizeTerm(term.term)}`;
      if (termKeys.has(key)) errors.push(`duplicate term inventory ${key}`);
      termKeys.add(key);
    }
    const coveredArtifactKeys = new Set(coverage.map((item) => `${item.scopeId}+${item.artifactId}`));
    const coveredTermKeys = new Set(coverage.map((item) => `${item.scopeId}+${item.normalizedTerm ?? normalizeTerm(item.term)}`));
    const expectedArtifacts = artifacts.length;
    const coveredArtifacts = artifacts.filter((item) => coveredArtifactKeys.has(`${scope.scopeId}+${item.artifactId}`)).length;
    const expectedTermCount = termKeys.size;
    const coveredTermCount = inventory.filter((item) => coveredTermKeys.has(`${scope.scopeId}+${item.normalizedTerm ?? normalizeTerm(item.term)}`)).length;
    const computed = { expectedArtifacts, coveredArtifacts, coverageRatio: ratio(coveredArtifacts, expectedArtifacts), expectedTermCount, coveredTermCount, termCoverageRatio: ratio(coveredTermCount, expectedTermCount) };
    for (const [field, value] of Object.entries(computed)) if (scope[field] !== value) errors.push(`${scope.scopeId}.${field} is stale`);
    if (expectedArtifacts === 0 && (scope.coverageRatio === 1 || scope.termCoverageRatio === 1)) errors.push(`${scope.scopeId} falsely claims 100% with no approved artifact`);
    for (const item of coverage) {
      if (!artifactKeys.has(`${scope.scopeId}+${item.artifactId}`)) errors.push(`coverage references missing artifact ${item.artifactId}`);
      if (item.scopeId !== scope.scopeId) errors.push(`coverage scope mismatch in ${scope.scopeId}`);
    }
  }
  return { errors };
}

export function main(argv = process.argv.slice(2)) {
  const inputPath = argv[argv.indexOf("--input") + 1];
  const outputPath = argv[argv.indexOf("--output") + 1];
  if (!inputPath || !outputPath) throw new Error("Usage: node scripts/coverage-manifest.mjs --input <path> --output <path>");
  const manifest = buildManifest(readJson(inputPath));
  const report = validateManifest(manifest);
  if (report.errors.length) throw new Error(report.errors.join("\n"));
  fs.writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
