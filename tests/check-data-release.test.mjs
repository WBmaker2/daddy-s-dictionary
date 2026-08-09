import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadRepositoryData, validateDataSet } from "../scripts/data-validation.mjs";
import { createDictionary, createExamplePayload, createWord, writeJson } from "./helpers/check-data-fixtures.mjs";

test("strict validation reports null canonical entries without throwing", () => {
  assert.doesNotThrow(() => {
    const result = validateDataSet({
      mode: "strict",
      base: createDictionary([null], { total: 1, elementary: 1, middle: 0, high: 0, dictUnmatched: 0, missingGlosses: 0 }),
      supplemental: null,
      textbookExpressions: null,
      exampleSentences: null
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => /base: entry #1 must be an object/i.test(error)));
  });
});

test("strict validation preserves null entries when joining example sentences", () => {
  assert.doesNotThrow(() => {
    const result = validateDataSet({
      mode: "strict",
      base: createDictionary([null], { total: 1, elementary: 1, middle: 0, high: 0, dictUnmatched: 0, missingGlosses: 0 }),
      supplemental: null,
      textbookExpressions: null,
      exampleSentences: createExamplePayload([], { total: 0 })
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => /base: entry #1 must be an object/i.test(error)));
  });
});

test("strict mode requires committed supporting datasets to exist", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "check-data-strict-"));
  writeJson(path.join(tempRoot, "data", "words.json"), createDictionary([createWord({ id: 1 })], { total: 3000, elementary: 800, middle: 1200, high: 1000 }));
  assert.throws(() => loadRepositoryData({ rootDir: tempRoot, mode: "strict" }), /Missing required data file/);
});

test("partial mode allows missing supporting datasets", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "check-data-partial-"));
  writeJson(path.join(tempRoot, "data", "words.json"), createDictionary([createWord({ id: 1 })], { total: 3000, elementary: 800, middle: 1200, high: 1000 }));
  const dataset = loadRepositoryData({ rootDir: tempRoot, mode: "partial" });
  assert.equal(dataset.mode, "partial");
  assert.equal(dataset.supplemental, null);
  assert.equal(dataset.textbookExpressions, null);
  assert.equal(dataset.exampleSentences, null);
});

test("strict mode requires the canonical ID snapshot while partial mode keeps it optional", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "check-data-snapshot-"));
  const root = path.resolve(import.meta.dirname, "..");
  fs.cpSync(path.join(root, "data"), path.join(tempRoot, "data"), { recursive: true });
  fs.cpSync(path.join(root, "tests", "fixtures"), path.join(tempRoot, "tests", "fixtures"), { recursive: true });
  fs.rmSync(path.join(tempRoot, "tests", "fixtures", "canonical-id-snapshot.json"));
  assert.throws(() => loadRepositoryData({ rootDir: tempRoot, mode: "strict" }), /Missing required canonical ID snapshot/i);
  assert.equal(loadRepositoryData({ rootDir: tempRoot, mode: "partial" }).canonicalSnapshot, undefined);
});

test("strict direct validation enforces canonical IDs without a rootDir", () => {
  const result = validateDataSet({ mode: "strict", canonicalSnapshot: { records: [] }, base: createDictionary([createWord({ id: 1 })], { total: 0, elementary: 0, middle: 0, high: 0, dictUnmatched: 0, missingGlosses: 0 }), supplemental: createDictionary([], { total: 0, supplemental: 0 }), textbookExpressions: createDictionary([], { total: 0, "elementary-expressions": 0, "middle-expressions": 0 }), exampleSentences: createExamplePayload([], { total: 0 }) });
  assert(result.errors.some((error) => /canonical ID snapshot does not match/i.test(error)));
});

test("strict direct validation requires release payloads without a rootDir", () => {
  const result = validateDataSet({ mode: "strict", base: createDictionary([], { total: 0, elementary: 0, middle: 0, high: 0, dictUnmatched: 0, missingGlosses: 0 }), supplemental: createDictionary([], { total: 0, supplemental: 0 }), textbookExpressions: createDictionary([], { total: 0, "elementary-expressions": 0, "middle-expressions": 0 }), exampleSentences: createExamplePayload([], { total: 0 }), canonicalSnapshot: { records: [] } });
  assert.equal(result.ok, false);
  assert(result.errors.some((error) => /word-aliases.*required in strict mode/i.test(error)));
  assert(result.errors.some((error) => /coverage-manifest.*required in strict mode/i.test(error)));
  assert(result.errors.some((error) => /source-registry.*required in strict mode/i.test(error)));
  assert(result.errors.some((error) => /textbook-words.*required in strict mode/i.test(error)));
});

test("strict validation rejects a school-core content source ref outside the registry contract", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "check-school-core-contract-"));
  fs.cpSync(path.join(root, "data"), path.join(tempRoot, "data"), { recursive: true });
  fs.cpSync(path.join(root, "tests", "fixtures"), path.join(tempRoot, "tests", "fixtures"), { recursive: true });
  const schoolCorePath = path.join(tempRoot, "data", "school-core-words.json");
  const schoolCore = JSON.parse(fs.readFileSync(schoolCorePath, "utf8"));
  schoolCore.words[0].contentSourceRefs.example = ["not-in-source-registry"];
  fs.writeFileSync(schoolCorePath, `${JSON.stringify(schoolCore, null, 2)}\n`);
  const result = validateDataSet(loadRepositoryData({ rootDir: tempRoot, mode: "strict" }));
  assert.equal(result.ok, false);
  assert(result.errors.some((error) => /content source not-in-source-registry is unknown/i.test(error)));
});
