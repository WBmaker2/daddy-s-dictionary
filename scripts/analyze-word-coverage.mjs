import fs from "node:fs";
import path from "node:path";

import { normalizeEnglish } from "../lib/dictionary-logic.js";

const DATA_FILES = {
  base: "data/words.json",
  supplemental: "data/supplemental-words.json",
  textbookExpressions: "data/textbook-expressions.json",
  examples: "data/example-sentences.json"
};

const MISSING_FAMILY_CANDIDATES = ["is", "teacher", "student"];

function readJson(rootDir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relativePath), "utf8"));
}

function getEntries(payload) {
  return Array.isArray(payload?.words) ? payload.words : [];
}

function normalizedWordKey(value) {
  return normalizeEnglish(String(value ?? ""));
}

function collectDuplicateKeys(datasets) {
  const locations = new Map();

  for (const [datasetName, entries] of Object.entries(datasets)) {
    for (const entry of entries) {
      const key = normalizedWordKey(entry.word);
      if (!key) continue;
      const current = locations.get(key) ?? [];
      current.push(datasetName);
      locations.set(key, current);
    }
  }

  return [...locations.entries()]
    .filter(([, datasetNames]) => new Set(datasetNames).size > 1)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, datasetNames]) => ({ key, datasets: [...new Set(datasetNames)].sort() }));
}

function buildReport(rootDir = process.cwd()) {
  const base = readJson(rootDir, DATA_FILES.base);
  const supplemental = readJson(rootDir, DATA_FILES.supplemental);
  const textbookExpressions = readJson(rootDir, DATA_FILES.textbookExpressions);
  const examples = readJson(rootDir, DATA_FILES.examples);
  const datasets = {
    base: getEntries(base),
    supplemental: getEntries(supplemental),
    textbookExpressions: getEntries(textbookExpressions)
  };
  const merged = Object.values(datasets).flat();
  const exampleIds = new Set(
    (examples.items ?? []).filter((item) => Number.isInteger(item?.id)).map((item) => item.id)
  );
  const canonicalTerms = new Set(merged.map((entry) => normalizedWordKey(entry.word)));
  const forms = merged.flatMap((entry) => entry.forms ?? []);
  const extraForms = merged.flatMap((entry) =>
    (entry.forms ?? []).filter((form) => normalizedWordKey(form) !== normalizedWordKey(entry.word))
  );

  return {
    files: {
      base: datasets.base.length,
      supplemental: datasets.supplemental.length,
      textbookExpressions: datasets.textbookExpressions.length,
      examples: examples.items?.length ?? 0
    },
    canonical: {
      total: datasets.base.length,
      elementary: datasets.base.filter((entry) => entry.category === "elementary").length,
      middle: datasets.base.filter((entry) => entry.category === "middle").length,
      high: datasets.base.filter((entry) => entry.category === "high").length
    },
    supplemental: datasets.supplemental.length,
    textbookExpressions: datasets.textbookExpressions.length,
    mergedUnique: new Set(merged.map((entry) => normalizedWordKey(entry.word))).size,
    examples: {
      covered: merged.filter((entry) => exampleIds.has(entry.id)).length,
      total: merged.length
    },
    forms: forms.length,
    entriesWithExtraForms: merged.filter((entry) =>
      (entry.forms ?? []).some((form) => normalizedWordKey(form) !== normalizedWordKey(entry.word))
    ).length,
    extraForms: extraForms.length,
    unmatchedBaseDictionaryEntries: datasets.base.filter(
      (entry) => (entry.matchedDictionaryForms ?? []).length === 0
    ).length,
    missingGlosses: datasets.base.filter((entry) => (entry.koreanGlosses ?? []).length === 0).length,
    normalizedDuplicateKeys: collectDuplicateKeys(datasets),
    representativeMissingFamilyCandidates: MISSING_FAMILY_CANDIDATES.filter(
      (candidate) => !canonicalTerms.has(candidate)
    )
  };
}

export { buildReport };

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(buildReport(), null, 2));
}
