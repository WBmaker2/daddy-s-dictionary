import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadDictionaryData, searchWords } from "../lib/dictionary-logic.js";
import { validateLearningExtensionPayload } from "../scripts/learning-extension-validation.mjs";
import { sha256, validateArtifactBytes, validateRegistry } from "../scripts/source-registry-validation.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
const extension = readJson("data/learning-extension-words.json");
const registry = readJson("data/source-registry.json");
const canonicalWords = [
  ...readJson("data/words.json").words,
  ...readJson("data/supplemental-words.json").words,
  ...readJson("data/textbook-expressions.json").words,
  ...readJson("data/school-core-words.json").words
];

test("learning extension contains 500 stable, source-bound records without changing official counts", () => {
  const result = validateLearningExtensionPayload(extension, { registry, existingWords: canonicalWords, rootDir: ROOT });
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.deepEqual(extension.stats, { total: 500, "learning-extension": 500 });
  assert.deepEqual(extension.words.slice(0, 2).map((word) => [word.id, word.word]), [[4001, "more"], [4002, "most"]]);
  assert.equal(extension.words.at(-1).id, 4500);
  assert.equal(readJson("data/words.json").stats.total, 3000);
  assert.equal(readJson("data/supplemental-words.json").stats.total, 407);
});

test("learning extension artifact hashes are registered and reproducible", () => {
  const index = validateRegistry(registry, { rootDir: ROOT });
  const artifacts = new Map(index.artifacts.map((artifact) => [artifact.artifactId, artifact]));
  const pairs = [
    ["ngsl-1.2-stats-v1", "data/source-artifacts/NGSL_1.2_stats.csv", "data/source-artifacts/learning-extension-candidates.json"],
    ["learning-extension-candidates-v1", "data/source-artifacts/learning-extension-candidates.json", "data/source-artifacts/learning-extension-candidates.json"],
    ["learning-extension-content-seeds-v1", "data/source-artifacts/learning-extension-content-seeds.json", "data/source-artifacts/learning-extension-content-seeds.json"],
    ["learning-extension-output-v1", "data/learning-extension-words.json", "data/source-artifacts/learning-extension-candidates.json"]
  ];
  for (const [artifactId, sourcePath, extractedPath] of pairs) {
    const artifact = artifacts.get(artifactId);
    assert.equal(sha256(fs.readFileSync(path.join(ROOT, sourcePath))), artifact.artifactSha256);
    assert.equal(sha256(fs.readFileSync(path.join(ROOT, extractedPath))), artifact.extractedInputSha256);
    assert.doesNotThrow(() => validateArtifactBytes({
      artifact,
      registry,
      sourceBytes: fs.readFileSync(path.join(ROOT, sourcePath)),
      extractedBytes: fs.readFileSync(path.join(ROOT, extractedPath)),
      rootDir: ROOT
    }));
  }
});

function runtimeFiles() {
  return {
    base: { path: "./data/words.json" },
    supplemental: { path: "./data/supplemental-words.json", optional: true },
    textbookExpressions: { path: "./data/textbook-expressions.json", optional: true },
    learningExtensionWords: { path: "./data/learning-extension-words.json", optional: true },
    exampleSentences: { path: "./data/example-sentences.json", optional: true }
  };
}

test("runtime loads the extension as an optional category and preserves its authored example", async () => {
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => readJson(file.slice(2))
  });
  const more = result.dictionary.words.find((word) => word.word === "more");
  assert.equal(result.metadata.learningExtensionStatus, "ready");
  assert.equal(result.metadata.learningExtensionCount, 500);
  assert.equal(result.dictionary.stats["learning-extension"], 500);
  assert.equal(more.exampleSentence, "I need more time to study.");
  assert.equal(searchWords({ words: result.dictionary.words, rawQuery: "more", category: "learning-extension" }).items[0].word, "more");
});

test("malformed optional extension keeps the official dictionary usable", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => {
      if (file === "./data/learning-extension-words.json") return { ...extension, words: null };
      return readJson(file.slice(2));
    },
    onOptionalError: (report) => reports.push(report)
  });
  assert.equal(result.metadata.learningExtensionStatus, "unavailable");
  assert.equal(result.dictionary.words.some((word) => word.word === "more"), false);
  assert(reports.some((report) => report.path === "./data/learning-extension-words.json"));
});
