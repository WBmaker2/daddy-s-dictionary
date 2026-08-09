import fs from "node:fs";
import path from "node:path";
import pdf from "pdf-parse";

import { buildExampleSentence } from "./example-sentence-builders.mjs";
import { parseWordbookEntries } from "./example-sentence-helpers.mjs";

const ROOT = process.cwd();
const WORDBOOK_PDF = path.join(ROOT, "curriculum-wordbook.pdf");
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT_FILE = path.join(DATA_DIR, "example-sentences.json");

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

async function main() {
  const wordbook = await pdf(fs.readFileSync(WORDBOOK_PDF));
  const wordbookIndex = parseWordbookEntries(wordbook.text);
  const basePayload = loadJson(path.join(DATA_DIR, "words.json"));
  const supplementalPayload = loadJson(path.join(DATA_DIR, "supplemental-words.json"));
  const textbookExpressionsPayload = loadJson(path.join(DATA_DIR, "textbook-expressions.json"));
  const schoolCorePath = path.join(DATA_DIR, "school-core-words.json");
  const schoolCorePayload = fs.existsSync(schoolCorePath) ? loadJson(schoolCorePath) : { words: [] };
  const existingIds = new Set([
    ...basePayload.words,
    ...supplementalPayload.words,
    ...textbookExpressionsPayload.words
  ].map((entry) => entry.id));
  const targets = [
    ...basePayload.words,
    ...supplementalPayload.words,
    ...textbookExpressionsPayload.words,
    ...schoolCorePayload.words.filter((entry) => !existingIds.has(entry.id))
  ];
  const items = targets.map((entry) => ({ id: entry.id, exampleSentence: buildExampleSentence(entry, wordbookIndex) }));
  const categoryCounts = targets.reduce((acc, entry) => {
    acc[entry.category] = (acc[entry.category] ?? 0) + 1;
    return acc;
  }, {});
  const payload = {
    generatedAt: new Date().toISOString(),
    stats: { total: items.length, ...categoryCounts },
    items
  };

  fs.writeFileSync(OUTPUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({
    output: path.relative(ROOT, OUTPUT_FILE),
    stats: payload.stats,
    sample: items.slice(0, 8)
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
