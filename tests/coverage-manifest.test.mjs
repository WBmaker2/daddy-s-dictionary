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
      termInventory: [{ scopeId: "scope-a", normalizedTerm: "lantern", artifactId: "artifact-a", status: "covered" }],
      coverage: [{ scopeId: "scope-a", artifactId: "artifact-a", normalizedTerm: "lantern", status: "verified" }]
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

test("validator detects duplicate inventory, stale hash, and false 100%", () => {
  const manifest = {
    schemaVersion: 1,
    sources: [],
    scopes: [{
      scopeId: "scope-a",
      artifacts: [{ artifactId: "artifact-a", status: "expected", artifactSha256: "bad" }],
      termInventory: [
        { scopeId: "scope-a", normalizedTerm: "lantern", artifactId: "artifact-a", status: "expected" },
        { scopeId: "scope-a", normalizedTerm: "lantern", artifactId: "artifact-a", status: "expected" }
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
