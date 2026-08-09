import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";

import { generateSchoolCorePayload } from "../scripts/generate-school-core-words.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function fixtureInputs() {
  const base = [{ id: 10, word: "summer", forms: ["summer"], category: "elementary", koreanGlosses: ["여름"], koreanDefinitions: ["여름"], pronunciationIpa: "ˈsʌmər", searchKeywords: { english: ["summer"], korean: ["여름"] } }];
  return { inventory: read("tests/fixtures/school-core-minimal.json"), registry: read("data/source-registry.json"), existingWords: base, existingSchoolCore: [], examples: [{ id: 10, exampleSentence: "Summer is warm." }] };
}

test("preserves existing IDs, appends after the complete namespace, and emits evidence", () => {
  const input = fixtureInputs();
  const result = generateSchoolCorePayload(input);
  assert.deepEqual(result.words.map(({ word, id }) => ({ word, id })), [{ word: "january", id: 11 }, { word: "summer", id: 10 }]);
  const january = result.words.find((word) => word.word === "january");
  assert.equal(january.sourceTier, "school-core");
  assert.deepEqual(january.evidenceClass, ["school-core-policy"]);
  assert.deepEqual(january.schoolCoreLevels, ["elementary"]);
  assert.deepEqual(january.gradeRefs, ["3"]);
  assert.equal(january.domain, "calendar");
  assert.deepEqual(january.sourceRefs, ["school-core-policy-v1"]);
  for (const type of ["meaning", "pronunciation", "example"]) assert.deepEqual(january.contentSourceRefs[type], ["school-core-authored-content-v1"]);
  assert.equal(result.words.filter((word) => word.word === "summer").length, 1);
});

test("preserves existing canonical content provenance while authoring only new fallback content", () => {
  const input = fixtureInputs();
  input.existingWords[0].contentSourceRefs = {
    meaning: ["krdict-reader"],
    pronunciation: ["krdict-reader"],
    example: ["krdict-reader"]
  };
  const result = generateSchoolCorePayload(input);
  const existing = result.words.find((word) => word.word === "summer");
  const created = result.words.find((word) => word.word === "january");
  assert.deepEqual(existing.contentSourceRefs, input.existingWords[0].contentSourceRefs);
  for (const type of ["meaning", "pronunciation", "example"]) assert.deepEqual(created.contentSourceRefs[type], ["school-core-authored-content-v1"]);
});

test("allocates after an existing school-core output ID even when canonical data is smaller", () => {
  const input = fixtureInputs();
  const result = generateSchoolCorePayload({ ...input, existingSchoolCore: [{ id: 42 }] });
  assert.equal(result.words.find((word) => word.word === "january").id, 43);
});

test("rejects duplicate terms, unknown or missing content, and conflicting allocation order", () => {
  const input = fixtureInputs();
  const duplicate = structuredClone(input);
  duplicate.inventory.terms[1].term = "january";
  assert.throws(() => generateSchoolCorePayload(duplicate), /duplicate normalized term/i);
  const unknownSource = structuredClone(input);
  unknownSource.inventory.terms[0].sourceRefs = ["missing-source"];
  assert.throws(() => generateSchoolCorePayload(unknownSource), /unknown source/i);
  const missingGloss = structuredClone(input);
  missingGloss.inventory.terms[0].term = "not-in-content-map";
  assert.throws(() => generateSchoolCorePayload(missingGloss), /unsupported|no approved dictionary content|meaning is required/i);
  const conflictingOrder = structuredClone(input);
  conflictingOrder.inventory.terms[0].allocationOrder = 2;
  assert.throws(() => generateSchoolCorePayload(conflictingOrder), /conflicting allocation order/i);
});

test("produces byte-stable output across consecutive runs", () => {
  const input = fixtureInputs();
  assert.equal(hash(generateSchoolCorePayload(input)), hash(generateSchoolCorePayload(input)));
});

test("regenerates the checked-in production payload byte-for-byte", () => {
  const expected = fs.readFileSync(path.join(ROOT, "data/school-core-words.json"), "utf8");
  const generated = generateSchoolCorePayload({ rootDir: ROOT });
  assert.equal(`${JSON.stringify(generated, null, 2)}\n`, expected);
});

test("prefers existing school-core terms and keeps canonical content with field-level provenance fallback", () => {
  const input = fixtureInputs();
  input.inventory.terms = [{
    term: "student",
    schoolLevels: ["elementary", "middle"],
    gradeRefs: ["3", "7"],
    domain: "classroom",
    required: true,
    sourceRefs: ["school-core-policy-v1"],
    reason: "fixture overlap"
  }];
  input.inventory.stats = { total: 1, elementary: 1, middle: 1 };
  input.existingWords = [{
    ...read("data/words.json").words.find((word) => word.word === "study"),
    exampleSentence: "A student studies every day.",
    contentSourceRefs: {
      meaning: ["dictionary-verified"],
      pronunciation: [],
      example: ["dictionary-verified"]
    }
  }];
  input.existingSchoolCore = [{
    ...input.existingWords[0],
    word: "study",
    contentSourceRefs: {
      meaning: ["school-core-reviewed-meaning"],
      pronunciation: [],
      example: ["school-core-reviewed-example"]
    }
  }];
  const student = generateSchoolCorePayload(input).words[0];
  assert.equal(student.word, "student");
  assert.equal(student.id, 2570);
  assert.deepEqual(student.koreanGlosses, input.existingWords[0].koreanGlosses);
  assert.deepEqual(student.contentSourceRefs, {
    meaning: ["school-core-reviewed-meaning", "dictionary-verified"],
    pronunciation: ["school-core-authored-content-v1"],
    example: ["school-core-reviewed-example", "dictionary-verified"]
  });
  assert.ok(student.forms.includes("study"));
  assert.ok(student.forms.includes("student"));
  assert.ok(student.searchKeywords.english.includes("student"));
});

test("production output contains the approved 90-entry inventory and 27 new records", () => {
  const payload = read("data/school-core-words.json");
  assert.equal(payload.stats.total, 90);
  assert.equal(payload.stats.newRecords, 27);
  assert.equal(payload.words.find((word) => word.word === "january").id, 3490);
  assert.equal(new Set(payload.words.map((word) => word.word)).size, 90);
  for (const term of ["student", "tired", "hungry"]) {
    const record = payload.words.find((word) => word.word === term);
    assert.ok(record);
    assert.ok(record.forms.includes(term));
    for (const field of ["meaning", "pronunciation", "example"]) {
      assert.ok(record.contentSourceRefs[field]?.length);
      assert.deepEqual(record.contentSourceRefs[field], ["school-core-authored-content-v1"]);
    }
  }
});
