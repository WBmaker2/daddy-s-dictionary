import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { buildReport } from "../scripts/analyze-word-coverage.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function readEntries(relativePath) {
  const payload = JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
  return payload.words ?? payload.items;
}

test("freezes the approved vocabulary coverage counts", () => {
  const report = buildReport(ROOT);

  assert.deepEqual(report.canonical, { total: 3000, elementary: 800, middle: 1200, high: 1000 });
  assert.equal(report.supplemental, 407);
  assert.equal(report.textbookExpressions, 82);
  assert.equal(report.mergedUnique, 3489);
  assert.deepEqual(report.examples, { covered: 3489, total: 3489 });
  assert.equal(report.forms, 4019);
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

test("preserves the repository snapshot of canonical term IDs", () => {
  const currentCanonical = readEntries("data/words.json");
  const expectedCanonicalIds = JSON.parse(
    fs.readFileSync(path.join(ROOT, "tests/fixtures/canonical-id-baseline.json"), "utf8")
  );
  const currentCanonicalIds = Object.fromEntries(
    currentCanonical.map((entry) => [entry.word, entry.id])
  );

  assert.deepEqual(currentCanonicalIds, expectedCanonicalIds);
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

  assert.equal(snapshot.records.length, 3489);
  assert.deepEqual(currentCanonical, snapshot.records);
});

test("has no normalized canonical duplicates across baseline files", () => {
  const entries = [
    ...readEntries("data/words.json"),
    ...readEntries("data/supplemental-words.json"),
    ...readEntries("data/textbook-expressions.json")
  ];
  const normalize = (value) => String(value).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  const keys = entries.map((entry) => normalize(entry.word));

  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(buildReport(ROOT).normalizedDuplicateKeys, []);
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
  assert.equal(examples.filter((item) => typeof item.exampleSentence === "string" && item.exampleSentence.trim()).length, entries.length);
  assert(entries.every((entry) => exampleIds.has(entry.id)));
});

test("records representative canonical search gaps before alias generation", () => {
  assert.deepEqual(buildReport(ROOT).representativeMissingFamilyCandidates, ["is", "teacher", "student"]);
});
