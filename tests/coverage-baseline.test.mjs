import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { buildReport } from "../scripts/analyze-word-coverage.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function readEntries(relativePath) {
  const payload = JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
  return payload.words ?? payload.items;
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
}

test("freezes the approved vocabulary coverage counts", () => {
  const report = buildReport(ROOT);

  assert.deepEqual(report.canonical, { total: 3000, elementary: 800, middle: 1200, high: 1000 });
  assert.equal(report.supplemental, 407);
  assert.equal(report.textbookExpressions, 82);
  assert.equal(report.mergedUnique, 3516);
  assert.deepEqual(report.examples, { covered: 3516, total: 3516 });
  assert.deepEqual(report.schoolCoreCoverage, {
    requiredTotal: 90,
    searchableTotal: 90,
    termCoverageRatio: 1,
    status: "ready",
    elementary: { required: 90, searchable: 90 },
    middle: { required: 90, searchable: 90 }
  });
  assert.equal(report.textbookScopeCoverage.status, "unavailable");
  assert.equal(report.textbookScopeCoverage.artifactCount, 0);
  assert.equal(report.textbookScopeCoverage.termCount, 0);
  assert.equal(report.forms, 4046);
  assert.equal(report.entriesWithExtraForms, 415);
  assert.equal(report.extraForms, 530);
  assert.equal(report.unmatchedBaseDictionaryEntries, 168);
  assert.equal(report.missingGlosses, 0);
});

test("keeps canonical IDs positive, unique, and append-ordered", () => {
  const entries = [
    ...readEntries("data/words.json"),
    ...readEntries("data/supplemental-words.json"),
    ...readEntries("data/textbook-expressions.json")
  ];
  const ids = entries.map((entry) => entry.id);

  assert.equal(new Set(ids).size, ids.length);
  assert(ids.every((id) => Number.isInteger(id) && id > 0));
  assert.deepEqual([...ids].sort((left, right) => left - right), ids);
});

test("preserves IDs across the complete canonical namespace", () => {
  const currentCanonical = [
    ...readEntries("data/words.json"),
    ...readEntries("data/supplemental-words.json"),
    ...readEntries("data/textbook-expressions.json")
  ].map(({ word, category, id }) => ({ term: word, category, id }));
  const snapshot = JSON.parse(
    fs.readFileSync(path.join(ROOT, "tests/fixtures/canonical-id-snapshot.json"), "utf8")
  );

  const core = readEntries("data/school-core-words.json");
  const newCore = core.filter((entry) => !currentCanonical.some((word) => word.id === entry.id)).map(({ word, category, id }) => ({ term: word, category, id }));
  assert.equal(snapshot.records.length, 3516);
  assert.deepEqual([...currentCanonical, ...newCore], snapshot.records);
});

test("validates word-family fixtures and their source registry contract", () => {
  const fixtures = [
    readJson("tests/fixtures/official-word-family-cases.json"),
    readJson("tests/fixtures/dictionary-word-family-cases.json"),
    readJson("tests/fixtures/word-alias-collisions.json")
  ];
  const registry = readJson("data/source-registry.json");
  const sources = registry.sources;
  const sourceIds = new Set(sources.map((source) => source.id));
  const requiredFields = [
    "canonicalTerm",
    "alias",
    "relation",
    "verificationClass",
    "partOfSpeech",
    "senseRef",
    "sourceRefs"
  ];
  const relations = new Set(["inflection", "derivation", "explicit-form", "related-form"]);
  const verificationClasses = new Set(["official", "dictionary-verified", "product-policy"]);
  const verificationSourceClasses = {
    official: new Set(["official-curriculum"]),
    "dictionary-verified": new Set(["dictionary"]),
    "product-policy": new Set(["product-policy"])
  };
  const sourceById = new Map(sources.map((source) => [source.id, source]));

  assert.equal(registry.schemaVersion, 1);
  assert.deepEqual(new Set(Object.keys(verificationSourceClasses)), verificationClasses);
  assert(sources.length > 0);
  assert.equal(sourceIds.size, sources.length);
  for (const source of sources) {
    assert.equal(typeof source.id, "string");
    assert.equal(source.registryId, source.id);
    assert.equal(typeof source.sourceClass, "string");
    assert(source.sourceClass.length > 0);
    assert.equal(typeof source.url, "string");
    assert.match(source.url, /^https:\/\//);
  }

  for (const fixture of fixtures) {
    assert(Array.isArray(fixture));
    assert(fixture.length > 0);
    for (const entry of fixture) {
      for (const field of requiredFields) assert(Object.hasOwn(entry, field), field);
      assert.equal(typeof entry.canonicalTerm, "string");
      assert(entry.canonicalTerm.trim().length > 0);
      assert.equal(typeof entry.alias, "string");
      assert(entry.alias.trim().length > 0);
      assert(relations.has(entry.relation));
      assert(verificationClasses.has(entry.verificationClass));
      assert(Array.isArray(entry.partOfSpeech) && entry.partOfSpeech.length > 0);
      assert(entry.partOfSpeech.every((part) => typeof part === "string" && part.length > 0));
      assert.equal(typeof entry.senseRef, "string");
      assert(entry.senseRef.length > 0);
      assert(Array.isArray(entry.sourceRefs) && entry.sourceRefs.length > 0);
      assert(entry.sourceRefs.every((sourceRef) => sourceIds.has(sourceRef)));
      const allowedSourceClasses = verificationSourceClasses[entry.verificationClass];
      assert(entry.sourceRefs.every((sourceRef) => allowedSourceClasses.has(sourceById.get(sourceRef).sourceClass)));
    }
  }

  const official = fixtures[0];
  const officialAliases = new Set(official.filter((entry) => entry.canonicalTerm === "be").map((entry) => entry.alias));
  assert.deepEqual(officialAliases, new Set(["am", "is", "are", "was", "were", "been", "being"]));
  assert(official.some((entry) => entry.canonicalTerm === "foot" && entry.alias === "feet"));
  assert(official.every((entry) => entry.verificationClass === "official"));

  const dictionary = fixtures[1];
  assert(dictionary.some((entry) => entry.canonicalTerm === "teach" && entry.alias === "teacher"));
  assert(dictionary.some((entry) => entry.canonicalTerm === "study" && entry.alias === "student"));
  assert(dictionary.every((entry) => entry.relation === "derivation" && entry.verificationClass === "dictionary-verified"));

  const collisionsByAlias = new Map();
  for (const entry of fixtures[2]) {
    const candidates = collisionsByAlias.get(entry.alias) ?? new Set();
    candidates.add(entry.canonicalTerm);
    collisionsByAlias.set(entry.alias, candidates);
  }
  const collidedAliases = [...collisionsByAlias.entries()]
    .filter(([, canonicalTerms]) => canonicalTerms.size > 1)
    .map(([alias]) => alias)
    .sort();
  assert.deepEqual(collidedAliases, ["left", "saw"]);
});

test("reports school-core overlaps in the merged duplicate graph", () => {
  const entries = [
    ...readEntries("data/words.json"),
    ...readEntries("data/supplemental-words.json"),
    ...readEntries("data/textbook-expressions.json")
  ];
  const normalize = (value) => String(value).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  const keys = entries.map((entry) => normalize(entry.word));

  assert.equal(new Set(keys).size, keys.length);
  assert(buildReport(ROOT).normalizedDuplicateKeys.some((entry) => entry.key === "book" && entry.datasets.includes("schoolCore")));
});

test("requires one non-empty example for every baseline ID", () => {
  const entries = [
    ...readEntries("data/words.json"),
    ...readEntries("data/supplemental-words.json"),
    ...readEntries("data/textbook-expressions.json")
  ];
  const examples = readEntries("data/example-sentences.json");
  const exampleIds = new Set(examples.map((item) => item.id));

  assert.equal(exampleIds.size, examples.length);
  const core = readEntries("data/school-core-words.json");
  assert.equal(examples.filter((item) => typeof item.exampleSentence === "string" && item.exampleSentence.trim()).length, 3516);
  assert([...entries, ...core.filter((entry) => !entries.some((item) => item.id === entry.id))].every((entry) => exampleIds.has(entry.id)));
});

test("records representative canonical search gaps before alias generation", () => {
  assert.deepEqual(buildReport(ROOT).representativeMissingFamilyCandidates, ["is"]);
});

test("reports removed required school-core terms by school level", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "school-core-coverage-"));
  fs.cpSync(path.join(ROOT, "data"), path.join(tempRoot, "data"), { recursive: true });
  const schoolCorePath = path.join(tempRoot, "data", "school-core-words.json");
  const schoolCore = JSON.parse(fs.readFileSync(schoolCorePath, "utf8"));
  schoolCore.words = schoolCore.words.filter((entry) => entry.word !== "january");
  fs.writeFileSync(schoolCorePath, `${JSON.stringify(schoolCore, null, 2)}\n`);
  const report = buildReport(tempRoot);
  assert.deepEqual(report.schoolCore.missingRequiredTerms, ["january"]);
  assert.deepEqual(report.schoolCore.missingRequiredTermsByLevel, { elementary: ["january"], middle: ["january"] });
});

test("school-core searchable coverage intersects required canonical terms", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "school-core-searchable-intersection-"));
  fs.cpSync(path.join(ROOT, "data"), path.join(tempRoot, "data"), { recursive: true });
  const schoolCorePath = path.join(tempRoot, "data", "school-core-words.json");
  const schoolCore = JSON.parse(fs.readFileSync(schoolCorePath, "utf8"));
  const january = schoolCore.words.find((entry) => entry.word === "january");
  schoolCore.words = schoolCore.words.filter((entry) => entry.word !== "january");
  schoolCore.words.push({ ...january, id: 99999, word: "extra-core", forms: ["extra-core"], searchKeywords: { ...january.searchKeywords, english: ["extra-core"] } });
  fs.writeFileSync(schoolCorePath, `${JSON.stringify(schoolCore, null, 2)}\n`);

  const report = buildReport(tempRoot);
  assert.deepEqual(report.schoolCore.missingRequiredTerms, ["january"]);
  assert.equal(report.schoolCoreCoverage.searchableTotal, 89);
  assert.equal(report.schoolCoreCoverage.termCoverageRatio, 89 / 90);
  assert.equal(report.schoolCoreCoverage.status, "incomplete");
});

test("school-core canonical and internal duplicate terms appear in the merged duplicate graph", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "school-core-duplicate-graph-"));
  fs.cpSync(path.join(ROOT, "data"), path.join(tempRoot, "data"), { recursive: true });
  const schoolCorePath = path.join(tempRoot, "data", "school-core-words.json");
  const schoolCore = JSON.parse(fs.readFileSync(schoolCorePath, "utf8"));
  const duplicate = { ...schoolCore.words[0], id: 99998, word: "abandon", forms: ["abandon"], searchKeywords: { english: ["abandon"], korean: ["버리다"] } };
  schoolCore.words.push(duplicate, { ...duplicate, id: 99997 });
  fs.writeFileSync(schoolCorePath, `${JSON.stringify(schoolCore, null, 2)}\n`);

  const duplicateKeys = buildReport(tempRoot).normalizedDuplicateKeys;
  const abandon = duplicateKeys.find((entry) => entry.key === "abandon");
  assert(abandon);
  assert.deepEqual(abandon.datasets, ["base", "schoolCore"]);
});
