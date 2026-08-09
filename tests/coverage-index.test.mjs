import test from "node:test";
import assert from "node:assert/strict";

import { buildCoverageIndex, findCoverageForWord } from "../lib/coverage-index.js";

const hashes = {
  artifactSha256: "a".repeat(64),
  extractedInputSha256: "b".repeat(64)
};
const source = {
  registryId: "textbook-source",
  sourceClass: "textbook",
  licenseStatus: "verified",
  approvedFor: ["word"],
  permissionEvidence: { type: "test", ref: "fixture" }
};
const registry = {
  schemaVersion: 1,
  sources: [source],
  artifacts: [{ artifactId: "artifact-1", scopeId: "grade-4", registryId: source.registryId, ...hashes }]
};
const manifest = {
  schemaVersion: 1,
  scopes: [{
    scopeId: "grade-4",
    status: "verified",
    schoolLevels: ["elementary"],
    gradeRefs: ["4"],
    publisher: "Test publisher",
    textbookRefs: ["Test book"],
    artifacts: [{ artifactId: "artifact-1", scopeId: "grade-4", registryId: source.registryId, ...hashes }],
    coverage: [{ artifactId: "artifact-1", scopeId: "grade-4", term: "January", status: "verified", ...hashes }]
  }]
};
const word = { id: 3490, word: "january" };

test("coverage index returns verified evidence by canonical id and normalized term", () => {
  const index = buildCoverageIndex({ manifest, registry, words: [word] });
  assert.equal(index.valid, true);
  assert.equal(findCoverageForWord(index, word).scopeId, "grade-4");
  assert.equal(findCoverageForWord(index, { id: 99, word: "JANUARY" }).scopeId, "grade-4");
});

test("coverage index rejects verified product-policy evidence as textbook coverage", () => {
  const policyRegistry = structuredClone(registry);
  policyRegistry.sources[0].sourceClass = "product-policy";
  const index = buildCoverageIndex({ manifest, registry: policyRegistry, words: [word] });

  assert.equal(index.valid, false);
  assert.deepEqual(index.entries, []);
  assert.equal(findCoverageForWord(index, word), null);
  assert(index.errors.some((error) => /source is not verified/i.test(error)));
});

test("coverage index builder fails closed for malformed registry collections", () => {
  for (const malformedRegistry of [
    { ...registry, sources: {} },
    { ...registry, artifacts: {} },
    { ...registry, sources: null, artifacts: null },
    { ...registry, sources: [null, source], artifacts: [null, ...registry.artifacts] }
  ]) {
    assert.doesNotThrow(() => {
      const index = buildCoverageIndex({ manifest, registry: malformedRegistry, words: [word] });
      assert.equal(index.valid, false);
      assert.deepEqual(index.entries, []);
      assert.equal(index.byCanonicalId.size, 0);
      assert.equal(index.byScopeTerm.size, 0);
      assert.equal(index.byTerm.size, 0);
      assert.deepEqual(index.scopes, []);
      assert.equal(findCoverageForWord(index, word), null);
    });
  }
});

for (const [label, change] of [
  ["partial scope", (payload) => { payload.scopes[0].status = "partial"; }],
  ["partial coverage record", (payload) => { payload.scopes[0].coverage[0].status = "partial"; }],
  ["unknown coverage status", (payload) => { payload.scopes[0].coverage[0].status = "unknown"; }],
  ["stale coverage status", (payload) => { payload.scopes[0].coverage[0].status = "stale"; }],
  ["missing coverage hashes", (payload) => { delete payload.scopes[0].coverage[0].artifactSha256; delete payload.scopes[0].coverage[0].extractedInputSha256; }],
  ["artifact source mismatch", (payload) => { payload.scopes[0].artifacts[0].registryId = "other-source"; }],
  ["unknown artifact", (payload) => { payload.scopes[0].coverage[0].artifactId = "unknown"; }],
  ["stale artifact hash", (payload) => { payload.scopes[0].artifacts[0].artifactSha256 = "c".repeat(64); }],
  ["unverified license", (payload, activeRegistry) => { activeRegistry.sources[0].licenseStatus = "unknown"; }]
]) {
  test(`coverage index rejects ${label} evidence`, () => {
    const payload = structuredClone(manifest);
    const activeRegistry = structuredClone(registry);
    change(payload, activeRegistry);
    const index = buildCoverageIndex({ manifest: payload, registry: activeRegistry, words: [word] });
    assert.equal(findCoverageForWord(index, word), null);
  });
}

test("coverage index does not mutate words", () => {
  const words = [{ ...word }];
  const before = structuredClone(words);
  buildCoverageIndex({ manifest, registry, words });
  assert.deepEqual(words, before);
});

test("coverage-only extracted input hash mismatch never enters the index", () => {
  const payload = structuredClone(manifest);
  payload.scopes[0].coverage[0].extractedInputSha256 = "c".repeat(64);
  const index = buildCoverageIndex({ manifest: payload, registry, words: [word] });

  assert.equal(index.valid, false);
  assert.deepEqual(index.entries, []);
  assert.equal(findCoverageForWord(index, word), null);
});

test("term-only lookup is safely ambiguous across verified scopes while canonical lookup aggregates", () => {
  const secondManifest = structuredClone(manifest);
  secondManifest.scopes[0].scopeId = "grade-5";
  secondManifest.scopes[0].artifacts[0].artifactId = "artifact-2";
  secondManifest.scopes[0].artifacts[0].scopeId = "grade-5";
  secondManifest.scopes[0].coverage[0].artifactId = "artifact-2";
  secondManifest.scopes[0].coverage[0].scopeId = "grade-5";
  const index = buildCoverageIndex({
    manifest: { schemaVersion: 1, scopes: [...manifest.scopes, secondManifest.scopes[0]] },
    registry: {
      ...registry,
      artifacts: [...registry.artifacts, { ...registry.artifacts[0], artifactId: "artifact-2", scopeId: "grade-5" }]
    },
    words: [word]
  });
  assert.equal(index.valid, true);
  assert.equal(findCoverageForWord(index, { id: 99, word: "JANUARY" }), null);
  const canonical = findCoverageForWord(index, word);
  assert.deepEqual(canonical.scopeIds, ["grade-4", "grade-5"]);
});
