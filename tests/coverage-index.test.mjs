import test from "node:test";
import assert from "node:assert/strict";

import { buildCoverageIndex, findCoverageForWord } from "../lib/coverage-index.js";

const hashes = {
  artifactSha256: "a".repeat(64),
  extractedInputSha256: "b".repeat(64)
};
const source = {
  registryId: "textbook-source",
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
    artifacts: [{ artifactId: "artifact-1", scopeId: "grade-4", ...hashes }],
    coverage: [{ artifactId: "artifact-1", scopeId: "grade-4", term: "January" }]
  }]
};
const word = { id: 3490, word: "january" };

test("coverage index returns verified evidence by canonical id and normalized term", () => {
  const index = buildCoverageIndex({ manifest, registry, words: [word] });
  assert.equal(index.valid, true);
  assert.equal(findCoverageForWord(index, word).scopeId, "grade-4");
  assert.equal(findCoverageForWord(index, { id: 99, word: "JANUARY" }).scopeId, "grade-4");
});

for (const [label, change] of [
  ["partial scope", (payload) => { payload.scopes[0].status = "partial"; }],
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
