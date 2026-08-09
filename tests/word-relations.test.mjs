import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadDictionaryData, searchWords } from "../lib/dictionary-logic.js";
import { sha256, validateArtifactBytes, validateRegistry } from "../scripts/source-registry-validation.mjs";
import { validateWordRelationsPayload } from "../scripts/word-relations-validation.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
const relations = readJson("data/word-relations.json");
const registry = readJson("data/source-registry.json");
const existingWords = [
  "words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json", "learning-extension-words.json", "subject-reading-words.json"
].flatMap((file) => readJson(`data/${file}`).words);

test("word relations contain four balanced, canonical-linked types", () => {
  const result = validateWordRelationsPayload(relations, { registry, existingWords, rootDir: ROOT });
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.deepEqual(relations.stats, { total: 200, idiom: 50, collocation: 50, derivative: 50, synonym: 50 });
  assert.deepEqual(relations.groups.slice(0, 2).map((group) => [group.groupId, group.relationType]), [["wr-0001", "idiom"], ["wr-0002", "idiom"]]);
  assert.equal(relations.groups.at(-1).groupId, "wr-0200");
  assert.equal(relations.groups.filter((group) => /The student learned to use|The students used/.test(group.exampleSentence)).length, 0);
  assert(new Set(relations.groups.map((group) => group.exampleSentence)).size >= 150);
});

test("word relation artifact hashes match the registered source contract", () => {
  const index = validateRegistry(registry, { rootDir: ROOT });
  const artifacts = new Map(index.artifacts.map((artifact) => [artifact.artifactId, artifact]));
  const seedBytes = fs.readFileSync(path.join(ROOT, "data/source-artifacts/word-relations-seeds.json"));
  const outputBytes = fs.readFileSync(path.join(ROOT, "data/word-relations.json"));
  for (const [artifactId, sourceBytes, extractedBytes] of [
    ["word-relations-seeds-v1", seedBytes, seedBytes],
    ["word-relations-output-v1", outputBytes, seedBytes]
  ]) {
    const artifact = artifacts.get(artifactId);
    assert.equal(sha256(sourceBytes), artifact.artifactSha256);
    assert.equal(sha256(extractedBytes), artifact.extractedInputSha256);
    assert.doesNotThrow(() => validateArtifactBytes({ artifact, registry, sourceBytes, extractedBytes, rootDir: ROOT }));
  }
});

function runtimeFiles() {
  return {
    base: { path: "./data/words.json" },
    supplemental: { path: "./data/supplemental-words.json", optional: true },
    textbookExpressions: { path: "./data/textbook-expressions.json", optional: true },
    learningExtensionWords: { path: "./data/learning-extension-words.json", optional: true },
    subjectReadingWords: { path: "./data/subject-reading-words.json", optional: true },
    wordRelations: { path: "./data/word-relations.json", optional: true },
    sourceRegistry: { path: "./data/source-registry.json", optional: true },
    exampleSentences: { path: "./data/example-sentences.json", optional: true }
  };
}

test("runtime exposes relation metadata and resolves an idiom search to its member card", async () => {
  const result = await loadDictionaryData({ files: runtimeFiles(), loadFile: async (file) => readJson(file.slice(2)) });
  assert.equal(result.metadata.wordRelationsStatus, "ready");
  assert.equal(result.metadata.wordRelationsCount, 200);
  assert.deepEqual(result.metadata.wordRelationsMetadata, { total: 200, idiom: 50, collocation: 50, derivative: 50, synonym: 50 });
  assert.deepEqual(result.dictionary.words.find((word) => word.word === "break").relationSearchKeywords.english, ["break the ice", "break a habit"]);
  const matches = searchWords({ words: result.dictionary.words, rawQuery: "break the ice", category: "all" });
  assert.equal(matches.items[0].word, "break");
  assert.equal(matches.items[0].relationGroups[0].relationType, "idiom");
  assert.equal(matches.items[0].relationGroups[0].terms[0], "break the ice");
  assert.equal(searchWords({ words: result.dictionary.words, rawQuery: "large", category: "all" }).items.some((word) => word.word === "big"), true);
});

test("malformed optional relation data keeps subject-reading and base words usable", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => {
      if (file === "./data/word-relations.json") return { ...relations, groups: null };
      return readJson(file.slice(2));
    },
    onOptionalError: (report) => reports.push(report)
  });
  assert.equal(result.metadata.wordRelationsStatus, "unavailable");
  assert.equal(result.dictionary.words.some((word) => word.word === "gravity"), true);
  assert.equal(searchWords({ words: result.dictionary.words, rawQuery: "break the ice", category: "all" }).items.length, 0);
  assert(reports.some((report) => report.path === "./data/word-relations.json"));
});

test("runtime rejects word-relations provenance that is not registry-bound", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => {
      if (file === "./data/word-relations.json") {
        return { ...relations, sources: ["unregistered-source"] };
      }
      return readJson(file.slice(2));
    },
    onOptionalError: (report) => reports.push(report)
  });
  assert.equal(result.metadata.wordRelationsStatus, "unavailable");
  assert.equal(searchWords({ words: result.dictionary.words, rawQuery: "break the ice", category: "all" }).items.length, 0);
  assert(reports.some((report) => report.path === "./data/word-relations.json"));
});

test("short English queries do not use relation partial matches", async () => {
  const withRelations = await loadDictionaryData({ files: runtimeFiles(), loadFile: async (file) => readJson(file.slice(2)) });
  const withoutRelations = await loadDictionaryData({
    files: { ...runtimeFiles(), wordRelations: undefined },
    loadFile: async (file) => readJson(file.slice(2))
  });
  for (const query of ["on", "an", "the"]) {
    const withTotal = searchWords({ words: withRelations.dictionary.words, rawQuery: query, category: "all" }).total;
    const withoutTotal = searchWords({ words: withoutRelations.dictionary.words, rawQuery: query, category: "all" }).total;
    assert.equal(withTotal, withoutTotal, `${query} should not gain relation partial matches`);
  }
});
