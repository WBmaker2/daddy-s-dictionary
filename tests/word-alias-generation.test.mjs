import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildAliasSearchIndex,
  buildCanonicalLookup,
  detectAliasCollisions,
  normalizeAlias,
  validateAliasPayload
} from "../scripts/word-family-rules.mjs";
import { generateAliasPayload } from "../scripts/generate-word-aliases.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const aliasesPath = path.join(ROOT, "data/word-aliases.json");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
}

test("generated aliases satisfy the reviewable schema and canonical namespace", () => {
  const words = readJson("data/words.json").words;
  const payload = readJson("data/word-aliases.json");
  const result = validateAliasPayload(payload, { words });

  assert.deepEqual(result.errors, []);
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.policyVersion, "kice-2022-word-family-v1");
  assert.equal(payload.stats.total, payload.aliases.length);
  assert(payload.aliases.length >= 20);
  assert(payload.aliases.every((entry) => Number.isInteger(entry.canonicalId) && entry.canonicalId > 0));
  assert(payload.aliases.every((entry) => ["inflection", "derivation", "explicit-form", "related-form"].includes(entry.relation)));
  assert(payload.aliases.every((entry) => ["official", "dictionary-verified", "product-policy"].includes(entry.verificationClass)));
  assert(payload.aliases.every((entry) => Array.isArray(entry.sourceRefs) && entry.sourceRefs.length > 0));
  assert.equal(new Set(payload.aliases.map((entry) => normalizeAlias(entry.alias))).size, payload.aliases.length);
  assert.equal(payload.aliases.filter((entry) => entry.canonicalId === 2570 && entry.alias === "student").length, 1);
  assert(payload.sources.every((source) => source.sourceClass && source.approvedFor.includes("word")));
});

test("source registry semantics fail closed for mismatched verification classes", () => {
  const registry = readJson("data/source-registry.json");
  const words = readJson("data/words.json").words;
  const overrides = readJson("data/word-family-overrides.json");
  const mismatchedRegistry = {
    ...registry,
    sources: registry.sources.map((source) =>
      source.id === "curriculum-2022-basic" ? { ...source, sourceClass: "dictionary" } : source
    )
  };

  assert.throws(
    () => generateAliasPayload({ words, overrides, registry: mismatchedRegistry }),
    /verificationClass official conflicts with sourceClass dictionary/
  );
});

test("permission evidence type must be approved and non-empty", () => {
  const registry = readJson("data/source-registry.json");
  const words = readJson("data/words.json").words;
  const overrides = readJson("data/word-family-overrides.json");

  for (const invalidType of ["", "unsupported-evidence"]) {
    const invalidRegistry = {
      ...registry,
      sources: registry.sources.map((source, index) =>
        index === 0
          ? { ...source, permissionEvidence: { ...source.permissionEvidence, type: invalidType } }
          : source
      )
    };
    assert.throws(
      () => generateAliasPayload({ words, overrides, registry: invalidRegistry }),
      /permissionEvidence\.type must be public-url or repository-record/
    );
  }
});

test("payload canonical IDs must be positive integers", () => {
  const words = readJson("data/words.json").words;
  const payload = readJson("data/word-aliases.json");

  for (const invalidId of [0, -1, 1.5]) {
    const invalidPayload = structuredClone(payload);
    invalidPayload.aliases[0].canonicalId = invalidId;
    const result = validateAliasPayload(invalidPayload, { words });
    assert(result.errors.some((error) => error.includes("canonicalId must be a positive integer")), String(invalidId));
    assert.throws(
      () => buildCanonicalLookup([{ id: invalidId, word: "invalid" }]),
      /canonical ID must be a positive integer/
    );
  }
});

test("canonical lookup resolves every required family to one existing ID", () => {
  const payload = readJson("data/word-aliases.json");
  const byAlias = new Map(payload.aliases.map((entry) => [entry.alias, entry.canonicalId]));
  const expected = {
    am: 239, is: 239, are: 239, was: 239, were: 239, been: 239, being: 239,
    has: 1291, had: 1291, having: 1291,
    writes: 2986, wrote: 2986, written: 2986, writing: 2986,
    books: 314, feet: 1116, taller: 2642, tallest: 2642,
    teacher: 2652, student: 2570
  };

  assert.deepEqual(Object.fromEntries([...Object.keys(expected)].map((alias) => [alias, byAlias.get(alias)])), expected);
});

test("collision policy separates canonical exclusion, duplicate collapse, and multi-target failure", () => {
  const words = readJson("data/words.json").words;
  const fixture = readJson("tests/fixtures/word-alias-collisions.json");
  const collisions = detectAliasCollisions(fixture, { words });

  assert.deepEqual(collisions.canonicalTermAliases, ["left"]);
  assert.deepEqual(collisions.multiTargetAliases, ["left", "saw"]);

  const duplicate = [fixture[0], { ...fixture[0] }];
  const index = buildAliasSearchIndex(duplicate, { words, allowCanonicalCollisions: true });
  assert.equal(index.size, 1);
  assert.equal(buildAliasSearchIndex([fixture[0]], { words }).size, 0);
  assert.throws(
    () => buildAliasSearchIndex(fixture, { words }),
    /multiple canonical IDs/
  );
});

test("generation rejects multi-target aliases even on canonical-term collisions", () => {
  const words = readJson("data/words.json").words;
  const registry = readJson("data/source-registry.json");
  const overrides = readJson("data/word-family-overrides.json");
  const collisionOverrides = [
    ...overrides,
    { ...overrides[0], canonicalTerm: "leave", alias: "left", senseRef: "fixture:leave:left", allocationOrder: 101 },
    { ...overrides[0], canonicalTerm: "left", alias: "left", senseRef: "fixture:left:left", allocationOrder: 102 }
  ];

  assert.throws(
    () => generateAliasPayload({ words, overrides: collisionOverrides, registry }),
    /multiple canonical IDs.*left/
  );
});

test("payload verification and relation stats are tamper-resistant", () => {
  const words = readJson("data/words.json").words;
  const payload = readJson("data/word-aliases.json");

  const unverified = structuredClone(payload);
  unverified.aliases[0].verified = false;
  assert(validateAliasPayload(unverified, { words }).errors.some((error) => error.includes("verified must be true")));

  const incorrectStats = structuredClone(payload);
  incorrectStats.stats.inflection += 1;
  assert(validateAliasPayload(incorrectStats, { words }).errors.some((error) => error.includes("stats.inflection")));
});

test("payload aliases cannot shadow canonical terms", () => {
  const words = readJson("data/words.json").words;
  const payload = structuredClone(readJson("data/word-aliases.json"));
  payload.aliases[0].alias = "be";
  payload.aliases[0].normalizedAlias = "be";

  const result = validateAliasPayload(payload, { words });
  assert(result.errors.some((error) => error.includes("normalized alias be collides with a canonical term")));
});

test("strict payload validation still rejects identical duplicate entries", () => {
  const words = readJson("data/words.json").words;
  const payload = structuredClone(readJson("data/word-aliases.json"));
  payload.aliases.push(structuredClone(payload.aliases[0]));
  payload.stats.total += 1;
  payload.stats[payload.aliases[0].relation] += 1;

  const result = validateAliasPayload(payload, { words });
  assert(result.errors.some((error) => error.includes("duplicates normalized alias")));
});

test("generation output is deterministic across consecutive writes", async () => {
  const input = {
    words: readJson("data/words.json").words,
    overrides: readJson("data/word-family-overrides.json"),
    registry: readJson("data/source-registry.json")
  };
  const first = JSON.stringify(generateAliasPayload(input), null, 2) + "\n";
  const second = JSON.stringify(generateAliasPayload(input), null, 2) + "\n";
  assert.equal(first, second);
  assert.equal(first, fs.readFileSync(aliasesPath, "utf8"));
});
