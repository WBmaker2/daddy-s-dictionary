import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadDictionaryData, searchWords } from "../lib/dictionary-logic.js";
import { sha256, validateArtifactBytes, validateRegistry } from "../scripts/source-registry-validation.mjs";
import { validateSubjectReadingPayload } from "../scripts/subject-reading-validation.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
const subjectReading = readJson("data/subject-reading-words.json");
const registry = readJson("data/source-registry.json");
const existingWords = [
  ...readJson("data/words.json").words,
  ...readJson("data/supplemental-words.json").words,
  ...readJson("data/textbook-expressions.json").words,
  ...readJson("data/school-core-words.json").words,
  ...readJson("data/learning-extension-words.json").words
];

test("subject-reading contains five balanced source-bound domains", () => {
  const result = validateSubjectReadingPayload(subjectReading, { registry, existingWords, rootDir: ROOT });
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.deepEqual(subjectReading.stats, {
    total: 500,
    "subject-reading": 500,
    science: 100,
    society: 100,
    math: 100,
    arts: 100,
    digital: 100
  });
  assert.deepEqual(subjectReading.words.slice(0, 2).map((word) => [word.id, word.word]), [[4501, "gravity"], [4502, "friction"]]);
  assert.equal(subjectReading.words.at(-1).id, 5000);
  for (const [term, expectedGloss] of [["friction", "마찰"], ["acceleration", "가속도"], ["authority", "권한"], ["integer", "정수"], ["hardware", "하드웨어"]]) {
    assert(subjectReading.words.find((word) => word.word === term).koreanGlosses.some((gloss) => gloss.includes(expectedGloss)), `${term} must use its subject sense`);
  }
  assert(subjectReading.words.every((word) => new RegExp(`\\b${word.word}\\b`, "i").test(word.exampleSentence)), "each subject example must use its canonical term");
});

test("subject-reading artifact hashes match the registered source contract", () => {
  const index = validateRegistry(registry, { rootDir: ROOT });
  const artifacts = new Map(index.artifacts.map((artifact) => [artifact.artifactId, artifact]));
  const pairs = [
    ["subject-reading-candidates-v1", "data/source-artifacts/subject-reading-candidates.json", "data/source-artifacts/subject-reading-candidates.json"],
    ["subject-reading-selected-candidates-v1", "data/source-artifacts/subject-reading-selected-candidates.json", "data/source-artifacts/subject-reading-candidates.json"],
    ["subject-reading-content-seeds-v1", "data/source-artifacts/subject-reading-content-seeds.json", "data/source-artifacts/subject-reading-selected-candidates.json"],
    ["subject-reading-output-v1", "data/subject-reading-words.json", "data/source-artifacts/subject-reading-selected-candidates.json"]
  ];
  for (const [artifactId, sourcePath, extractedPath] of pairs) {
    const artifact = artifacts.get(artifactId);
    const sourceBytes = fs.readFileSync(path.join(ROOT, sourcePath));
    const extractedBytes = fs.readFileSync(path.join(ROOT, extractedPath));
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
    sourceRegistry: { path: "./data/source-registry.json", optional: true },
    exampleSentences: { path: "./data/example-sentences.json", optional: true }
  };
}

test("runtime exposes subject-reading metadata and searches the category", async () => {
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => readJson(file.slice(2))
  });
  assert.equal(result.metadata.subjectReadingStatus, "ready");
  assert.equal(result.metadata.subjectReadingCount, 500);
  assert.deepEqual(result.metadata.subjectReadingMetadata, { total: 500, science: 100, society: 100, math: 100, arts: 100, digital: 100 });
  const matches = searchWords({ words: result.dictionary.words, rawQuery: "gravity", category: "subject-reading" });
  assert.equal(matches.items[0].subjectDomain, "science");
  assert.equal(matches.items[0].readingBand, "기초 독해");
});

test("malformed optional subject-reading payload keeps the base dictionary usable", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => {
      if (file === "./data/subject-reading-words.json") return { ...subjectReading, words: null };
      return readJson(file.slice(2));
    },
    onOptionalError: (report) => reports.push(report)
  });
  assert.equal(result.metadata.subjectReadingStatus, "unavailable");
  assert.equal(result.dictionary.words.some((word) => word.word === "gravity"), false);
  assert(reports.some((report) => report.path === "./data/subject-reading-words.json"));
});

test("runtime rejects subject-reading provenance that is not registry-bound", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: runtimeFiles(),
    loadFile: async (file) => {
      if (file === "./data/subject-reading-words.json") {
        return { ...subjectReading, sources: ["unregistered-source"] };
      }
      return readJson(file.slice(2));
    },
    onOptionalError: (report) => reports.push(report)
  });
  assert.equal(result.metadata.subjectReadingStatus, "unavailable");
  assert.equal(result.dictionary.words.some((word) => word.word === "gravity"), false);
  assert(reports.some((report) => report.path === "./data/subject-reading-words.json"));
});
