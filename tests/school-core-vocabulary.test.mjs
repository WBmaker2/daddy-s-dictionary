import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildRequiredSchoolCoreLookup,
  getSchoolCoreLevels,
  normalizeSchoolCoreTerm,
  validateSchoolCorePayload
} from "../scripts/school-core-vocabulary.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const payload = readJson("data/school-core-vocabulary.json");
const registry = readJson("data/source-registry.json");

test("production school-core inventory satisfies the fixed contract", () => {
  const result = validateSchoolCorePayload(payload, { registry });
  assert.deepEqual(result.errors, []);
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.policyVersion, "school-core-v1");
  assert.equal(payload.stats.total, 90);
  assert.equal(payload.stats.elementary, 90);
  assert.equal(payload.stats.middle, 90);
  assert.equal(buildRequiredSchoolCoreLookup(payload).get("january").term, "january");
  assert.deepEqual(getSchoolCoreLevels(payload.terms[0]), ["elementary", "middle"]);
});

test("calendar smoke set is complete and case variants cannot duplicate", () => {
  const terms = new Set(payload.terms.map((entry) => normalizeSchoolCoreTerm(entry.term)));
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  const seasons = ["spring", "summer", "fall", "winter"];
  const calendarTerms = [...months, ...weekdays, ...seasons, "month", "weekday", "date", "day", "week", "year", "today", "tomorrow", "yesterday"];
  for (const term of calendarTerms) assert(terms.has(term), `missing calendar term: ${term}`);
  assert.equal(terms.size, payload.terms.length);
  assert.equal(terms.has("January".toLowerCase()), true);
});

test("validator rejects malformed entries, unknown sources, and stats drift", () => {
  const invalid = structuredClone(payload);
  invalid.terms[0].term = "January";
  invalid.terms[1].sourceRefs = ["missing-source"];
  invalid.terms[2].domain = "sports";
  invalid.stats.total -= 1;
  const result = validateSchoolCorePayload(invalid, { registry });
  assert(result.errors.some((error) => /lowercase and normalized/.test(error)));
  assert(result.errors.some((error) => /unknown source/.test(error)));
  assert(result.errors.some((error) => /domain is unsupported/.test(error)));
  assert(result.errors.some((error) => /stats.total mismatch/.test(error)));
});

test("validator keeps source verification and school-level stats strict", () => {
  const invalid = structuredClone(payload);
  invalid.terms[0].schoolLevels = ["high"];
  invalid.terms[1].gradeRefs = ["10"];
  invalid.terms[2].sourceRefs = ["krdict-reader"];
  invalid.stats.elementary -= 2;
  const result = validateSchoolCorePayload(invalid, { registry });
  assert(result.errors.some((error) => /schoolLevels/.test(error)));
  assert(result.errors.some((error) => /gradeRefs/.test(error)));
  assert.equal(result.errors.some((error) => /not approved for word/.test(error)), false);
  assert(result.errors.some((error) => /stats.elementary mismatch/.test(error)));
});
