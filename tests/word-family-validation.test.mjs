import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { validateWordFamilyData } from "../scripts/word-family-validation.mjs";
import { buildMergedWords } from "../scripts/base-data-validation.mjs";
import { validateAliasOverrides } from "../scripts/word-family-rules.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const allWords = () => buildMergedWords({
  base: readJson("data/words.json"),
  supplemental: readJson("data/supplemental-words.json"),
  textbookExpressions: readJson("data/textbook-expressions.json"),
  schoolCore: readJson("data/school-core-words.json")
});

test("checked-in alias payload has immutable canonical IDs and distinct verification classes", () => {
  const result = validateWordFamilyData({
    words: allWords(),
    payload: readJson("data/word-aliases.json"),
    registry: readJson("data/source-registry.json"),
    canonicalSnapshot: readJson("tests/fixtures/canonical-id-snapshot.json")
  });

  assert.deepEqual(result.errors, []);
  assert.equal(result.summary.aliasTotal, 20);
  assert.deepEqual(result.summary.verificationClasses, {
    official: 18,
    "dictionary-verified": 2,
    "product-policy": 0
  });
});

test("unreferenced content-only sources do not require word approval", () => {
  const registry = readJson("data/source-registry.json");
  const overrides = readJson("data/word-family-overrides.json");
  const result = validateAliasOverrides(overrides, {
    words: readJson("data/words.json").words,
    sources: registry.sources
  });

  assert.equal(registry.sources.find((source) => source.id === "school-core-authored-content-v1").approvedFor.includes("word"), false);
  assert.deepEqual(result.errors, []);
});

test("alias validation rejects schema, collision, and canonical ID tampering", () => {
  const words = readJson("data/words.json").words;
  const payload = readJson("data/word-aliases.json");
  const registry = readJson("data/source-registry.json");
  const snapshot = readJson("tests/fixtures/canonical-id-snapshot.json");

  const invalidPayload = structuredClone(payload);
  invalidPayload.aliases[0].canonicalId = 999999;
  invalidPayload.aliases.push(structuredClone(invalidPayload.aliases[0]));
  invalidPayload.aliases.at(-1).alias = "am";
  invalidPayload.aliases.at(-1).normalizedAlias = "am";
  invalidPayload.stats.total += 1;
  const result = validateWordFamilyData({ words, payload: invalidPayload, registry });

  assert(result.errors.some((error) => /canonicalId is unresolved/i.test(error)));
  assert(result.errors.some((error) => /duplicates normalized alias/i.test(error)));
  assert(result.errors.some((error) => /canonical ID snapshot/i.test(error)) === false);

  const changedSnapshot = structuredClone(snapshot);
  changedSnapshot.records[0].id = 999;
  const snapshotResult = validateWordFamilyData({ words: allWords(), payload, registry, canonicalSnapshot: changedSnapshot });
  assert(snapshotResult.errors.some((error) => /canonical ID snapshot/i.test(error)));
});

test("alias validation keeps official, dictionary-verified, and product-policy source classes separate", () => {
  const words = [{ id: 1, word: "teach" }];
  const registry = {
    schemaVersion: 1,
    artifacts: [],
    sources: [
      { id: "official", registryId: "official", name: "Official", publisher: "Owner", retrievalMethod: "fixture", retrievedAt: "2026-08-07", url: "https://example.invalid/o", sourceClass: "official-curriculum", licenseStatus: "verified", approvedFor: ["word"], permissionEvidence: { type: "public-url", ref: "https://example.invalid/o" } },
      { id: "dictionary", registryId: "dictionary", name: "Dictionary", publisher: "Owner", retrievalMethod: "fixture", retrievedAt: "2026-08-07", url: "https://example.invalid/d", sourceClass: "dictionary", licenseStatus: "verified", approvedFor: ["word"], permissionEvidence: { type: "public-url", ref: "https://example.invalid/d" } },
      { id: "policy", registryId: "policy", name: "Policy", publisher: "Owner", retrievalMethod: "fixture", retrievedAt: "2026-08-07", url: "https://example.invalid/p", sourceClass: "product-policy", licenseStatus: "verified", approvedFor: ["word"], permissionEvidence: { type: "public-url", ref: "https://example.invalid/p" } }
    ]
  };
  const payload = {
    schemaVersion: 1,
    policyVersion: "kice-2022-word-family-v1",
    sources: registry.sources,
    stats: { total: 3, inflection: 1, derivation: 1, "explicit-form": 0, "related-form": 1 },
    aliases: [
      { alias: "taught", normalizedAlias: "taught", canonicalId: 1, relation: "inflection", verificationClass: "official", partOfSpeech: ["verb"], senseRef: "o", sourceRefs: ["official"], verified: true },
      { alias: "teacher", normalizedAlias: "teacher", canonicalId: 1, relation: "derivation", verificationClass: "dictionary-verified", partOfSpeech: ["noun"], senseRef: "d", sourceRefs: ["dictionary"], verified: true },
      { alias: "teach-me", normalizedAlias: "teach-me", canonicalId: 1, relation: "related-form", verificationClass: "product-policy", partOfSpeech: ["verb"], senseRef: "p", sourceRefs: ["policy"], verified: true }
    ]
  };
  const result = validateWordFamilyData({ words, payload, registry });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.summary.verificationClasses, { official: 1, "dictionary-verified": 1, "product-policy": 1 });
});

test("alias payload sources must match the authoritative registry", () => {
  const words = [{ id: 1, word: "teach" }];
  const registry = readJson("data/source-registry.json");
  const payload = readJson("data/word-aliases.json");
  const mutatedRegistry = structuredClone(registry);
  mutatedRegistry.sources.find((source) => source.id === "curriculum-2022-basic").sourceClass = "dictionary";
  const result = validateWordFamilyData({ words: allWords(), payload, registry: mutatedRegistry });
  assert(result.errors.some((error) => /payload source curriculum-2022-basic.*sourceClass.*registry/i.test(error)));
  assert.equal(words[0].word, "teach");
});

test("unreferenced payload sources must still be registered", () => {
  const payload = structuredClone(readJson("data/word-aliases.json"));
  payload.sources.push({ ...payload.sources[0], id: "extra-unregistered", registryId: "extra-unregistered" });
  const result = validateWordFamilyData({
    words: allWords(),
    payload,
    registry: readJson("data/source-registry.json")
  });
  assert(result.errors.some((error) => /payload source extra-unregistered is missing from source registry/i.test(error)));
});

test("null and non-object registry entries return structured validation errors", () => {
  const payload = readJson("data/word-aliases.json");
  const registry = structuredClone(readJson("data/source-registry.json"));
  registry.sources.unshift(null, "not-a-source");

  const result = validateWordFamilyData({ words: allWords(), payload, registry });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => /source registry: sources\[0\] must be an object/i.test(error)));
  assert(result.errors.some((error) => /source registry: sources\[1\] must be an object/i.test(error)));
  assert.equal(result.errors.some((error) => /TypeError|Cannot read properties/i.test(error)), false);
});

test("invalid registry shapes return structured validation errors without throwing", () => {
  const payload = readJson("data/word-aliases.json");
  for (const registry of [{ sources: "bad", artifacts: [] }, null]) {
    assert.doesNotThrow(() => {
      const result = validateWordFamilyData({ words: allWords(), payload, registry });
      assert.equal(result.ok, false);
      assert(result.errors.some((error) => /source registry: (sources must be an array|required)/i.test(error)));
      assert.equal(result.errors.some((error) => /TypeError|Cannot read properties/i.test(error)), false);
    });
  }
});

test("alias validation rejects malformed registry artifacts without leaking TypeError", () => {
  const payload = readJson("data/word-aliases.json");
  const registry = readJson("data/source-registry.json");
  for (const [index, artifact] of [null, "not-an-artifact", 42].entries()) {
    const malformedRegistry = structuredClone(registry);
    malformedRegistry.artifacts[index] = artifact;
    let result;
    assert.doesNotThrow(() => {
      result = validateWordFamilyData({ words: allWords(), payload, registry: malformedRegistry });
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => new RegExp(`source registry: artifacts\\[${index}\\] must be an object`, "i").test(error)));
    assert.equal(result.errors.some((error) => /TypeError|Cannot read properties|is not a function/i.test(error)), false);
  }
});
