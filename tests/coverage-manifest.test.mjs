import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { buildManifest, validateManifest } from "../scripts/coverage-manifest.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("checked-in manifest has recomputed partial coverage, not fabricated 100%", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data/coverage-manifest.json"), "utf8"));
  const report = validateManifest(manifest, { rootDir: ROOT });
  assert.deepEqual(report.errors, []);
  assert(manifest.scopes.some((scope) => scope.coverageRatio === 0 && scope.termCoverageRatio === 0));
  assert(manifest.scopes.every((scope) => scope.coveredArtifacts <= scope.expectedArtifacts));
});

test("manifest generator recomputes artifact and term counts from arrays", () => {
  const input = {
    schemaVersion: 1,
    sources: [],
    scopes: [{
      scopeId: "scope-a",
      artifacts: [{ artifactId: "artifact-a", status: "expected" }],
      termInventory: [{ scopeId: "scope-a", term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", status: "covered" }],
      coverage: [{ scopeId: "scope-a", term: "Lantern", artifactId: "artifact-a", normalizedTerm: "lantern", status: "verified" }]
    }]
  };
  const manifest = buildManifest(input);
  assert.deepEqual(manifest.scopes[0], {
    scopeId: "scope-a",
    artifacts: input.scopes[0].artifacts,
    termInventory: input.scopes[0].termInventory,
    coverage: input.scopes[0].coverage,
    expectedArtifacts: 1,
    coveredArtifacts: 1,
    coverageRatio: 1,
    expectedTermCount: 1,
    coveredTermCount: 1,
    termCoverageRatio: 1
  });
});

test("manifest counts only explicit verified coverage records", () => {
  const manifest = buildManifest({
    schemaVersion: 1,
    scopes: [{
      scopeId: "scope-status",
      status: "partial",
      artifacts: [{ artifactId: "artifact-a", status: "expected" }],
      termInventory: [{ term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", status: "expected" }],
      coverage: [{ term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", status: "pending" }]
    }]
  });
  assert.equal(manifest.scopes[0].coveredArtifacts, 0);
  assert.equal(manifest.scopes[0].coveredTermCount, 0);
  assert.equal(manifest.scopes[0].coverage[0].status, "pending");
  assert(validateManifest(manifest).errors.some((error) => /status must be verified/i.test(error)));
});

test("validator detects duplicate inventory, stale hash, and false 100%", () => {
  const manifest = {
    schemaVersion: 1,
    sources: [],
    scopes: [{
      scopeId: "scope-a",
      artifacts: [{ artifactId: "artifact-a", status: "expected", artifactSha256: "bad" }],
      termInventory: [
        { scopeId: "scope-a", term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", status: "expected" },
        { scopeId: "scope-a", term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", status: "expected" }
      ],
      coverage: [],
      expectedArtifacts: 1,
      coveredArtifacts: 1,
      coverageRatio: 1,
      expectedTermCount: 2,
      coveredTermCount: 2,
      termCoverageRatio: 1
    }]
  };
  const report = validateManifest(manifest, { rootDir: ROOT });
  assert(report.errors.some((error) => /duplicate/i.test(error)));
  assert(report.errors.some((error) => /100|covered|hash/i.test(error)));
});

function validScope() {
  const artifactSha256 = "a".repeat(64);
  const extractedInputSha256 = "b".repeat(64);
  return {
    scopeId: "scope-a",
    artifacts: [{ artifactId: "artifact-a", status: "verified", registryId: "source-a", artifactSha256, extractedInputSha256 }],
    termInventory: [{ scopeId: "scope-a", term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", status: "expected" }],
    coverage: [{ scopeId: "scope-a", term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a", canonicalId: 1, registryId: "source-a", sourceId: "source-a", artifactSha256, extractedInputSha256, status: "verified" }],
    expectedArtifacts: 1,
    coveredArtifacts: 1,
    coverageRatio: 1,
    expectedTermCount: 1,
    coveredTermCount: 1,
    termCoverageRatio: 1
  };
}

test("verified coverage requires canonical and registry-bound provenance", () => {
  const scope = validScope();
  delete scope.coverage[0].canonicalId;
  delete scope.coverage[0].sourceId;
  delete scope.coverage[0].artifactSha256;
  const report = validateManifest({ schemaVersion: 1, scopes: [scope] });
  assert(report.errors.some((error) => /canonicalId/i.test(error)));
  assert(report.errors.some((error) => /registryId and sourceId/i.test(error)));
  assert(report.errors.some((error) => /artifactSha256/i.test(error)));
});

test("validator rejects duplicate coverage keys", () => {
  const scope = validScope();
  scope.coverage.push({ ...scope.coverage[0] });
  const report = validateManifest({ schemaVersion: 1, scopes: [scope] });
  assert(report.errors.some((error) => /duplicate coverage/i.test(error)));
});

test("validator rejects stale coverage terms and unknown artifacts", () => {
  const scope = validScope();
  scope.coverage[0].normalizedTerm = "unknown";
  scope.coverage.push({ scopeId: "scope-a", normalizedTerm: "lantern", artifactId: "artifact-missing", status: "verified" });
  const report = validateManifest({ schemaVersion: 1, scopes: [scope] });
  assert(report.errors.some((error) => /not in term inventory/i.test(error)));
  assert(report.errors.some((error) => /unknown artifact/i.test(error)));
});

test("validator rejects normalized terms that disagree with supplied terms", () => {
  const scope = validScope();
  scope.termInventory[0].normalizedTerm = "wrong";
  const report = validateManifest({ schemaVersion: 1, scopes: [scope] });
  assert(report.errors.some((error) => /normalizedTerm does not match term/i.test(error)));
});

test("validator rejects normalized-only and missing-term records", () => {
  const scope = validScope();
  scope.termInventory = [{ normalizedTerm: "fabricated", artifactId: "artifact-a", status: "expected" }];
  scope.coverage = [{ artifactId: "artifact-a", normalizedTerm: "fabricated", status: "verified" }];
  const report = validateManifest({ schemaVersion: 1, scopes: [scope] });
  assert(report.errors.filter((error) => /term is required/i.test(error)).length >= 2);
});
