import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { validateCoverageData } from "../scripts/coverage-validation.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

test("checked-in unavailable coverage manifest and textbook category shape pass strict validation", () => {
  const result = validateCoverageData({
    rootDir: ROOT,
    manifest: readJson("data/coverage-manifest.json"),
    registry: readJson("data/source-registry.json"),
    textbook: readJson("data/textbook-words.json"),
    words: readJson("data/words.json").words
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.summary.status, "unavailable");
  assert.equal(result.summary.textbookTotal, 0);
});

test("coverage validation catches registry hashes, artifact/input hashes, omissions, duplicates, and false coverage", () => {
  const manifest = {
    schemaVersion: 1,
    scopes: [{
      scopeId: "scope-a",
      artifacts: [{ artifactId: "artifact-a", artifactSha256: "bad" }],
      termInventory: [
        { term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a" },
        { term: "Meadow", normalizedTerm: "meadow", artifactId: "artifact-a" }
      ],
      coverage: [{ term: "Lantern", normalizedTerm: "lantern", artifactId: "artifact-a" }],
      expectedArtifacts: 1, coveredArtifacts: 1, coverageRatio: 1,
      expectedTermCount: 2, coveredTermCount: 2, termCoverageRatio: 1
    }]
  };
  const registry = {
    schemaVersion: 1,
    sources: [{ id: "source-a", registryId: "source-a", title: "Source", publisher: "Owner", url: "https://example.invalid/source", retrievalMethod: "fixture", retrievedAt: "2026-08-07", licenseStatus: "verified", approvedFor: ["word"], permissionEvidence: { type: "public-url", ref: "https://example.invalid/source" } }],
    artifacts: [{ artifactId: "artifact-a", scopeId: "scope-a", registryId: "source-a", artifactType: "fixture", artifactSha256: "0".repeat(64), extractedInputSha256: "1".repeat(64), parserVersion: "v1", retrievedAt: "2026-08-07", sourceLink: "https://example.invalid/source" }]
  };
  const result = validateCoverageData({ manifest, registry, textbook: { schemaVersion: 1, stats: { total: 1, textbook: 1 }, words: [{ id: 1, word: "lantern", forms: ["lantern"], category: "supplemental" }] }, words: [{ id: 1, word: "lantern" }] });
  assert(result.errors.some((error) => /stale artifact hash|hash/i.test(error)));
  assert(result.errors.some((error) => /term coverage|stale|covered/i.test(error)));
  assert(result.errors.some((error) => /duplicate normalized term|category/i.test(error)));
});

test("termInventory with an uncovered term cannot claim full coverage", () => {
  const scope = {
    scopeId: "scope-a",
    artifacts: [{ artifactId: "artifact-a" }],
    termInventory: [
      { term: "lantern", normalizedTerm: "lantern", artifactId: "artifact-a" },
      { term: "meadow", normalizedTerm: "meadow", artifactId: "artifact-a" }
    ],
    coverage: [{ term: "lantern", normalizedTerm: "lantern", artifactId: "artifact-a" }],
    expectedArtifacts: 1, coveredArtifacts: 1, coverageRatio: 1,
    expectedTermCount: 2, coveredTermCount: 2, termCoverageRatio: 1
  };
  const result = validateCoverageData({
    manifest: { schemaVersion: 1, scopes: [scope] },
    registry: null,
    textbook: { schemaVersion: 1, stats: { total: 0, textbook: 0 }, words: [] },
    words: []
  });
  assert(result.errors.some((error) => /termCoverageRatio|stale|coverage/i.test(error)));
});
