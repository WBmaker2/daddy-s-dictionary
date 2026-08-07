import test from "node:test";
import assert from "node:assert/strict";

import { buildAliasIndex, normalizeAlias } from "../lib/alias-index.js";

const words = [
  { id: 1, word: "be" },
  { id: 2, word: "teach" },
  { id: 3, word: "left" }
];

test("buildAliasIndex normalizes aliases without mutating canonical words", () => {
  const aliases = [{ alias: " Teacher ", canonicalId: 2, relation: "derivation", sourceRefs: ["dictionary"] }];
  const result = buildAliasIndex({ aliases }, { words });

  assert.equal(result.byAlias.get(normalizeAlias("teacher")), 2);
  assert.deepEqual(result.metadataByAlias.get("teacher"), {
    canonicalId: 2,
    matchedTerm: "teacher",
    relation: "derivation"
  });
  assert.deepEqual(result.aliasesByCanonicalId.get(2), [{
    alias: "teacher",
    metadata: result.metadataByAlias.get("teacher")
  }]);
  assert.deepEqual(words, [
    { id: 1, word: "be" },
    { id: 2, word: "teach" },
    { id: 3, word: "left" }
  ]);
});

test("buildAliasIndex excludes canonical collisions and collapses identical mappings", () => {
  const result = buildAliasIndex({
    aliases: [
      { alias: "left", canonicalId: 3, relation: "related-form" },
      { alias: "is", canonicalId: 1, relation: "inflection" },
      { alias: " IS ", canonicalId: 1, relation: "inflection" }
    ]
  }, { words });

  assert.equal(result.byAlias.has("left"), false);
  assert.equal(result.byAlias.get("is"), 1);
  assert.equal(result.byAlias.size, 1);
  assert.deepEqual(result.excluded, [{ alias: "left", reason: "canonical-collision" }]);
});

test("buildAliasIndex rejects aliases that target multiple canonical IDs", () => {
  assert.throws(
    () => buildAliasIndex({ aliases: [
      { alias: "study-form", canonicalId: 1 },
      { alias: "study-form", canonicalId: 2 }
    ] }, { words }),
    /multiple canonical IDs/
  );
});
