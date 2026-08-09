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
  const tempRoot = copyRepositoryFixture("check-data-partial-");
  for (const relativePath of [
    "data/supplemental-words.json",
    "data/textbook-expressions.json",
    "data/example-sentences.json",
    "data/word-aliases.json",
    "data/coverage-manifest.json",
    "data/textbook-words.json"
  ]) fs.rmSync(path.join(tempRoot, relativePath));
  const dataset = loadRepositoryData({ rootDir: tempRoot, mode: "partial" });
  assert.equal(dataset.mode, "partial");
  assert.equal(dataset.supplemental, null);
  assert.equal(dataset.textbookExpressions, null);
  assert.equal(dataset.exampleSentences, null);
  assert(dataset.schoolCore);
  assert(dataset.schoolCoreInventory);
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

function copyRepositoryFixture(prefix) {
  const root = path.resolve(import.meta.dirname, "..");
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.cpSync(path.join(root, "data"), path.join(tempRoot, "data"), { recursive: true });
  fs.cpSync(path.join(root, "tests", "fixtures"), path.join(tempRoot, "tests", "fixtures"), { recursive: true });
  return tempRoot;
}

test("strict loading requires both school-core inventory and generated output", () => {
  for (const relativePath of ["data/school-core-vocabulary.json", "data/school-core-words.json"]) {
    const tempRoot = copyRepositoryFixture("check-school-core-required-");
    fs.rmSync(path.join(tempRoot, relativePath));
    for (const mode of ["strict", "partial"]) {
      assert.throws(() => loadRepositoryData({ rootDir: tempRoot, mode }), /Missing required data file/);
    }
  }
});

test("strict validation compares school-core terms, metadata, stats, and content provenance", () => {
  const mutations = [
    {
      label: "required term",
      mutate: (inventory, output) => { output.words = output.words.filter((word) => word.word !== "january"); },
      pattern: /required term january is missing from output/i
    },
    {
      label: "level",
      mutate: (inventory) => { inventory.terms[0].schoolLevels = ["high"]; },
      pattern: /only elementary or middle|stats\.elementary mismatch/i
    },
    {
      label: "grade",
      mutate: (inventory) => { inventory.terms[0].gradeRefs = ["10"]; },
      pattern: /grades 3 through 9/i
    },
    {
      label: "domain",
      mutate: (inventory) => { inventory.terms[0].domain = "science"; },
      pattern: /domain is unsupported/i
    },
    {
      label: "stats",
      mutate: (inventory) => { inventory.stats.total -= 1; },
      pattern: /stats\.total mismatch/i
    },
    {
      label: "content source",
      mutate: (inventory, output) => { output.words[0].contentSourceRefs.example = ["unknown-content-source"]; },
      pattern: /content source unknown-content-source is unknown/i
    }
  ];

  for (const { mutate, pattern } of mutations) {
    const tempRoot = copyRepositoryFixture("check-school-core-mutation-");
    const inventoryPath = path.join(tempRoot, "data/school-core-vocabulary.json");
    const outputPath = path.join(tempRoot, "data/school-core-words.json");
    const inventory = JSON.parse(fs.readFileSync(inventoryPath, "utf8"));
    const output = JSON.parse(fs.readFileSync(outputPath, "utf8"));
    mutate(inventory, output);
    fs.writeFileSync(inventoryPath, `${JSON.stringify(inventory, null, 2)}\n`);
    fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);
    const result = validateDataSet(loadRepositoryData({ rootDir: tempRoot, mode: "strict" }));
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => pattern.test(error)), `${pattern} was not reported: ${result.errors.join(" | ")}`);
  }
});

test("required school-core terms must be canonical words, not only forms", () => {
  const tempRoot = copyRepositoryFixture("check-school-core-canonical-word-");
  const outputPath = path.join(tempRoot, "data/school-core-words.json");
  const output = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  const january = output.words.find((word) => word.word === "january");
  january.word = "calendar";
  january.forms = ["calendar", "january"];
  january.searchKeywords.english = ["calendar", "january"];
  fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);

  const result = validateDataSet(loadRepositoryData({ rootDir: tempRoot, mode: "strict" }));
  assert.equal(result.ok, false);
  assert(result.errors.some((error) => /output term calendar is not required|required term january is missing/i.test(error)));
});

test("partial mode keeps complete school-core checks while textbook scope stays unavailable", () => {
  const dataset = loadRepositoryData({ rootDir: path.resolve(import.meta.dirname, ".."), mode: "partial" });
  const result = validateDataSet(dataset);
  assert.equal(result.ok, true);
  assert.equal(result.summary.schoolCoreCoverage.status, "ready");
  assert.equal(result.summary.schoolCoreCoverage.termCoverageRatio, 1);
  assert.equal(result.summary.textbookScopeCoverage.status, "unavailable");
  assert.equal(result.summary.textbookScopeCoverage.expectedArtifactCount, 0);
});

test("partial mode fails closed when school-core provenance registry is unavailable", () => {
  const tempRoot = copyRepositoryFixture("check-school-core-provenance-registry-");
  fs.rmSync(path.join(tempRoot, "data/source-registry.json"));

  const result = validateDataSet(loadRepositoryData({ rootDir: tempRoot, mode: "partial" }));

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => /source-registry.*required.*school-core provenance.*partial mode/i.test(error)));
  assert.equal(result.summary.schoolCoreCoverage.status, "ready");
});
