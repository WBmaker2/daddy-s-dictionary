import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import { validateCoverageData } from "../scripts/coverage-validation.mjs";
import { buildReport } from "../scripts/analyze-word-coverage.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

test("coverage validation reports null and non-object entries without throwing", () => {
  assert.doesNotThrow(() => {
    const result = validateCoverageData({
      manifest: { schemaVersion: 1, scopes: [] },
      textbook: { schemaVersion: 1, stats: { total: 1, textbook: 1 }, words: [null] },
      words: [null]
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => /textbook entry #1 must be an object/i.test(error)));
    assert(result.errors.some((error) => /canonical word entry #1 must be an object/i.test(error)));
  });
});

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

test("coverage validation reports null and string registry sources without throwing", () => {
  const registry = readJson("data/source-registry.json");
  registry.sources = [null, "not-a-source", ...registry.sources];

  assert.doesNotThrow(() => {
    const result = validateCoverageData({
      rootDir: ROOT,
      manifest: readJson("data/coverage-manifest.json"),
      registry,
      textbook: readJson("data/textbook-words.json"),
      words: readJson("data/words.json").words
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => /source registry: sources\[0\] must be an object/i.test(error)));
    assert(result.errors.some((error) => /source registry: sources\[1\] must be an object/i.test(error)));
    assert.equal(result.errors.some((error) => /TypeError|Cannot read properties/i.test(error)), false);
  });
});

test("coverage validation rejects a missing registry without throwing", () => {
  assert.doesNotThrow(() => {
    const result = validateCoverageData({ manifest: { schemaVersion: 1, scopes: [] } });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => /source registry: required/i.test(error)));
  });
});

test("coverage validation rejects a non-array registry sources field without throwing", () => {
  assert.doesNotThrow(() => {
    const result = validateCoverageData({
      manifest: { schemaVersion: 1, scopes: [] },
      registry: { sources: "bad", artifacts: [] }
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => /source registry: sources must be an array/i.test(error)));
    assert.equal(result.errors.some((error) => /TypeError|Cannot read properties/i.test(error)), false);
  });
});

test("coverage validation returns structured errors for a non-array registry sources field", () => {
  let result;
  assert.doesNotThrow(() => {
    result = validateCoverageData({
      manifest: { schemaVersion: 1, scopes: [] },
      registry: { sources: "bad", artifacts: "bad" },
      textbook: { schemaVersion: 1, stats: { total: 0, textbook: 0 }, words: [] },
      words: []
    });
  });
  assert.equal(result.ok, false);
  assert(Array.isArray(result.errors));
  assert(result.errors.some((error) => /source registry: sources must be an array/i.test(error)));
  assert.equal(result.errors.some((error) => /TypeError|Cannot read properties|is not a function/i.test(error)), false);
});

test("coverage validation rejects malformed registry artifacts without leaking TypeError", () => {
  const registry = readJson("data/source-registry.json");
  for (const [index, artifact] of [null, "not-an-artifact", 42].entries()) {
    const malformedRegistry = structuredClone(registry);
    malformedRegistry.artifacts[index] = artifact;
    let result;
    assert.doesNotThrow(() => {
      result = validateCoverageData({
        rootDir: ROOT,
        manifest: readJson("data/coverage-manifest.json"),
        registry: malformedRegistry,
        textbook: readJson("data/textbook-words.json"),
        words: readJson("data/words.json").words
      });
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => new RegExp(`source registry: artifacts\\[${index}\\] must be an object`, "i").test(error)));
    assert.equal(result.errors.some((error) => /TypeError|Cannot read properties|is not a function/i.test(error)), false);
  }
});

test("textbook words cannot collide with canonical normalized terms", () => {
  const result = validateCoverageData({
    manifest: { schemaVersion: 1, scopes: [] },
    textbook: {
      schemaVersion: 1,
      stats: { total: 1, textbook: 1 },
      words: [{
        id: 9001,
        word: "abandon",
        category: "textbook",
        schoolLevels: ["elementary"],
        gradeRefs: ["grade-5"],
        sourceRefs: ["source-a"],
        contentSourceRefs: { meaning: ["source-a"], pronunciation: ["source-a"], example: ["source-a"] }
      }]
    },
    words: [{ id: 1, word: "Abandon" }],
    registry: { schemaVersion: 1, sources: [{
      id: "source-a", registryId: "source-a", title: "Fixture", sourceClass: "dictionary",
      publisher: "Fixture", url: "https://example.invalid/source", retrievalMethod: "fixture",
      retrievedAt: "2026-08-07", licenseStatus: "verified", approvedFor: ["word", "meaning", "pronunciation", "example"],
      permissionEvidence: { type: "public-url", ref: "https://example.invalid/permission" }
    }] }
  });
  assert(result.errors.some((error) => /collides with canonical word/i.test(error)));
});

test("product-policy school-core evidence cannot be accepted as textbook provenance", () => {
  const source = {
    id: "school-core-policy-v1", registryId: "school-core-policy-v1", title: "Policy", sourceClass: "product-policy",
    publisher: "Fixture", url: "https://example.invalid/policy", retrievalMethod: "fixture", retrievedAt: "2026-08-07",
    licenseStatus: "verified", approvedFor: ["word", "meaning", "pronunciation", "example"],
    permissionEvidence: { type: "public-url", ref: "https://example.invalid/policy" }
  };
  const result = validateCoverageData({
    manifest: { schemaVersion: 1, scopes: [{ scopeId: "scope-a", status: "unavailable", artifacts: [], termInventory: [], coverage: [], expectedArtifacts: 0, coveredArtifacts: 0, coverageRatio: 0, expectedTermCount: 0, coveredTermCount: 0, termCoverageRatio: 0 }] },
    registry: { schemaVersion: 1, sources: [source] },
    textbook: {
      schemaVersion: 1,
      stats: { total: 1, textbook: 1 },
      words: [{ id: 4000, word: "lantern", category: "textbook", schoolLevels: ["elementary"], gradeRefs: ["5"], sourceRefs: [source.id], contentSourceRefs: { meaning: [source.id], pronunciation: [source.id], example: [source.id] } }]
    },
    words: []
  });
  assert(result.errors.some((error) => /not a textbook source/i.test(error)));
});

test("manifest sources must match the authoritative registry", () => {
  const registry = readJson("data/source-registry.json");
  const manifest = { schemaVersion: 1, sources: [{ ...registry.sources[0], sourceClass: "dictionary" }], scopes: [] };
  const result = validateCoverageData({ manifest, registry, textbook: { schemaVersion: 1, stats: { total: 0, textbook: 0 }, words: [] } });
  assert(result.errors.some((error) => /manifest sources\[0\] sourceClass does not match registry/i.test(error)));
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

test("generatedAt-only changes do not change the baseline fingerprint or report", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "baseline-generated-at-"));
  fs.cpSync(path.join(ROOT, "data"), path.join(tempRoot, "data"), { recursive: true });
  const before = buildReport(tempRoot);
  const manifestPath = path.join(tempRoot, "data", "coverage-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.generatedAt = "2099-12-31T23:59:59.000Z";
  manifest.scopes[0].generatedAt = "2099-12-31T23:59:59.000Z";
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const after = buildReport(tempRoot);
  assert.equal(after.inputFingerprint, before.inputFingerprint);
  assert.deepEqual(after.inputs, before.inputs);
  assert.deepEqual(after, before);
});

test("textbook validation requires metadata and verified content sources", () => {
  const textbook = {
    schemaVersion: 1,
    stats: { total: 1, textbook: 1 },
    words: [{ id: 4000, word: "lantern", category: "textbook", schoolLevels: [], gradeRefs: [], sourceRefs: ["source-a"], contentSourceRefs: { meaning: ["source-a"], pronunciation: [], example: ["missing-source"] } }]
  };
  const registry = {
    schemaVersion: 1,
    sources: [{ id: "source-a", registryId: "source-a", title: "Source", publisher: "Owner", url: "https://example.invalid/source", retrievalMethod: "fixture", retrievedAt: "2026-08-07", licenseStatus: "verified", approvedFor: ["word", "meaning"], permissionEvidence: { type: "public-url", ref: "https://example.invalid/source" } }]
  };
  const result = validateCoverageData({
    manifest: { schemaVersion: 1, scopes: [{ scopeId: "unavailable", status: "unavailable", artifacts: [], termInventory: [], coverage: [], expectedArtifacts: 0, coveredArtifacts: 0, coverageRatio: 0, expectedTermCount: 0, coveredTermCount: 0, termCoverageRatio: 0 }] },
    registry,
    textbook,
    words: []
  });
  assert(result.errors.some((error) => /schoolLevels must be non-empty/i.test(error)));
  assert(result.errors.some((error) => /gradeRefs must be non-empty/i.test(error)));
  assert(result.errors.some((error) => /contentSourceRefs\.pronunciation/i.test(error)));
  assert(result.errors.some((error) => /not approved for example|unknown source/i.test(error)));
});

test("verified coverage resolves both existing and newly imported canonical terms", () => {
  const hashes = { artifactSha256: "a".repeat(64), extractedInputSha256: "b".repeat(64) };
  const source = {
    id: "source-a", registryId: "source-a", title: "Fixture", sourceClass: "textbook",
    publisher: "Fixture", url: "https://example.invalid/source", retrievalMethod: "fixture",
    retrievedAt: "2026-08-07", licenseStatus: "verified", approvedFor: ["word"],
    permissionEvidence: { type: "public-url", ref: "https://example.invalid/permission" }
  };
  const registry = {
    schemaVersion: 1,
    sources: [source],
    artifacts: [{ artifactId: "artifact-a", scopeId: "scope-a", registryId: "source-a", artifactType: "fixture", ...hashes, parserVersion: "v1", retrievedAt: "2026-08-07", sourceLink: source.url }]
  };
  const manifest = {
    schemaVersion: 1,
    sources: [source],
    scopes: [{
      scopeId: "scope-a", status: "verified",
      artifacts: [{ artifactId: "artifact-a", scopeId: "scope-a", registryId: "source-a", status: "verified", ...hashes }],
      termInventory: [
        { term: "January", normalizedTerm: "january", scopeId: "scope-a", artifactId: "artifact-a", status: "expected" },
        { term: "Lantern", normalizedTerm: "lantern", scopeId: "scope-a", artifactId: "artifact-a", status: "expected" }
      ],
      coverage: [
        { canonicalId: 3490, term: "January", normalizedTerm: "january", scopeId: "scope-a", artifactId: "artifact-a", registryId: "source-a", sourceId: "source-a", ...hashes, status: "verified" },
        { canonicalId: 3491, term: "Lantern", normalizedTerm: "lantern", scopeId: "scope-a", artifactId: "artifact-a", registryId: "source-a", sourceId: "source-a", ...hashes, status: "verified" }
      ],
      expectedArtifacts: 1, coveredArtifacts: 1, coverageRatio: 1,
      expectedTermCount: 2, coveredTermCount: 2, termCoverageRatio: 1
    }]
  };
  const result = validateCoverageData({ manifest, registry, textbook: { schemaVersion: 1, stats: { total: 0, textbook: 0 }, words: [] }, words: [{ id: 3490, word: "january" }, { id: 3491, word: "lantern" }] });
  assert.deepEqual(result.errors, []);
  assert.equal(result.summary.coveredArtifacts, 1);
});
