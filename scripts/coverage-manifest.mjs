import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, sha256, validateRegistry } from "./source-registry-validation.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function normalizeTerm(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function ratio(covered, expected) { return expected === 0 ? 0 : covered / expected; }
const HEX_SHA256 = /^[a-f0-9]{64}$/;

export function buildManifest(input) {
  const scopes = (input.scopes ?? []).map((scope) => {
    const artifacts = scope.artifacts ?? [];
    const termInventory = scope.termInventory ?? [];
    const coverage = scope.coverage ?? [];
    const verifiedCoverage = coverage.filter((item) => item.status === "verified");
    const coveredArtifactKeys = new Set(verifiedCoverage.map((item) => `${item.scopeId ?? scope.scopeId}+${item.artifactId}`));
    const coveredTermKeys = new Set(verifiedCoverage.map((item) => `${item.scopeId ?? scope.scopeId}+${item.normalizedTerm ?? normalizeTerm(item.term)}`));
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
      registryIndex = validateRegistry(activeRegistry, { rootDir });
    } catch (error) { errors.push(error.message); }
  }
  for (const scope of manifest?.scopes ?? []) {
    const scopeId = scope.scopeId ?? scope.id;
    const artifacts = scope.artifacts ?? [];
    const inventory = scope.termInventory ?? [];
    const coverage = scope.coverage ?? [];
    const artifactKeys = new Set();
    const artifactIds = new Set();
    for (const artifact of artifacts) {
      const recordScopeId = artifact.scopeId ?? scopeId;
      const key = `${scopeId}+${artifact.artifactId}`;
      if (recordScopeId !== scopeId) errors.push(`artifact scope mismatch in ${scopeId}`);
      if (typeof artifact.artifactId !== "string" || artifact.artifactId.trim() === "") errors.push(`artifactId is required in ${scopeId}`);
      if (artifactKeys.has(key)) errors.push(`duplicate artifact ${key}`);
      artifactKeys.add(key);
      artifactIds.add(artifact.artifactId);
      if (!["expected", "verified"].includes(artifact.status)) errors.push(`artifact status is invalid in ${scopeId}`);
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
      const recordScopeId = term.scopeId ?? scopeId;
      if (recordScopeId !== scopeId) errors.push(`term inventory scope mismatch in ${scopeId}`);
      const normalizedTerm = validatedNormalizedTerm(term, `term inventory in ${scopeId}`, errors);
      const key = `${scopeId}+${normalizedTerm}`;
      if (termKeys.has(key)) errors.push(`duplicate term inventory ${key}`);
      termKeys.add(key);
      if (term.artifactId && !artifactIds.has(term.artifactId)) errors.push(`term inventory references missing artifact ${term.artifactId}`);
      if (!["expected", "verified"].includes(term.status)) errors.push(`term inventory status is invalid in ${scopeId}`);
    }
    const coverageKeys = new Set();
    const validCoverage = [];
    for (const item of coverage) {
      const recordScopeId = item.scopeId ?? scopeId;
      if (recordScopeId !== scopeId) errors.push(`coverage scope mismatch in ${scopeId}`);
      const normalizedTerm = validatedNormalizedTerm(item, `coverage in ${scopeId}`, errors);
      const artifactKey = `${scopeId}+${item.artifactId}`;
      const termKey = `${scopeId}+${normalizedTerm}`;
      const coverageKey = `${artifactKey}+${normalizedTerm}`;
      const verified = item.status === "verified";
      if (!verified) errors.push(`coverage status must be verified in ${scopeId}`);
      let provenanceValid = true;
      if (verified) {
        if (!Number.isInteger(item.canonicalId) || item.canonicalId <= 0) {
          errors.push(`coverage canonicalId must be a positive integer in ${scopeId}`);
          provenanceValid = false;
        }
        if (typeof item.registryId !== "string" || !item.registryId.trim() || typeof item.sourceId !== "string" || !item.sourceId.trim()) {
          errors.push(`coverage registryId and sourceId are required in ${scopeId}`);
          provenanceValid = false;
        } else if (item.registryId !== item.sourceId) {
          errors.push(`coverage registryId and sourceId must match in ${scopeId}`);
          provenanceValid = false;
        }
        for (const field of ["artifactSha256", "extractedInputSha256"]) {
          if (!HEX_SHA256.test(item[field] ?? "")) {
            errors.push(`coverage ${field} must be a concrete SHA-256 in ${scopeId}`);
            provenanceValid = false;
          }
        }
        const artifact = artifacts.find((candidate) => candidate.artifactId === item.artifactId);
        if (!artifact) provenanceValid = false;
        if (artifact && item.registryId !== artifact.registryId) {
          errors.push(`coverage source does not match artifact ${item.artifactId}`);
          provenanceValid = false;
        }
        if (artifact && (item.artifactSha256 !== artifact.artifactSha256 || item.extractedInputSha256 !== artifact.extractedInputSha256)) {
          errors.push(`coverage hashes do not match artifact ${item.artifactId}`);
          provenanceValid = false;
        }
        const registered = registryIndex?.artifacts.find((candidate) => candidate.artifactId === item.artifactId);
        if (registryIndex && !registered) {
          errors.push(`coverage artifact ${item.artifactId} is not registered`);
          provenanceValid = false;
        }
        if (registered && (item.registryId !== registered.registryId || item.artifactSha256 !== registered.artifactSha256 || item.extractedInputSha256 !== registered.extractedInputSha256)) {
          errors.push(`coverage provenance does not match registry for ${item.artifactId}`);
          provenanceValid = false;
        }
      }
      if (coverageKeys.has(coverageKey)) errors.push(`duplicate coverage ${coverageKey}`);
      coverageKeys.add(coverageKey);
      if (!artifactIds.has(item.artifactId)) errors.push(`coverage references unknown artifact ${item.artifactId}`);
      if (!termKeys.has(termKey)) errors.push(`coverage term is not in term inventory ${termKey}`);
      if (verified && provenanceValid && artifactIds.has(item.artifactId) && termKeys.has(termKey)) {
        validCoverage.push({ artifactKey, termKey });
      }
    }
    const expectedArtifacts = artifactIds.size;
    const coveredArtifacts = new Set(validCoverage.map((item) => item.artifactKey)).size;
    const expectedTermCount = termKeys.size;
    const coveredTermCount = new Set(validCoverage.map((item) => item.termKey)).size;
    const computed = { expectedArtifacts, coveredArtifacts, coverageRatio: ratio(coveredArtifacts, expectedArtifacts), expectedTermCount, coveredTermCount, termCoverageRatio: ratio(coveredTermCount, expectedTermCount) };
    for (const [field, value] of Object.entries(computed)) if (scope[field] !== value) errors.push(`${scopeId}.${field} is stale`);
    if (expectedArtifacts === 0 && (scope.coverageRatio === 1 || scope.termCoverageRatio === 1)) errors.push(`${scopeId} falsely claims 100% with no approved artifact`);
  }
  return { errors };
}

function validatedNormalizedTerm(record, label, errors) {
  if (typeof record.term !== "string" || record.term.trim() === "") {
    errors.push(`${label}.term is required`);
  }
  const hasTerm = typeof record.term === "string" && record.term.trim() !== "";
  const normalized = typeof record.normalizedTerm === "string" ? record.normalizedTerm : "";
  if (hasTerm) {
    const expected = normalizeTerm(record.term);
    if (normalized !== expected) errors.push(`${label}.normalizedTerm does not match term`);
    return expected;
  }
  return "";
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
