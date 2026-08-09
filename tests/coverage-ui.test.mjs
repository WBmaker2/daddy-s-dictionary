import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { createCoverageSummary } from "../lib/coverage-summary.js";
import { loadDictionaryData } from "../lib/dictionary-logic.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const indexHtml = () => fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

test("search UI exposes one textbook category and textbook coverage stat", () => {
  const source = indexHtml();
  assert.match(source, /<option value="textbook">교과서 확인 어휘<\/option>/);
  assert.match(source, /id="stat-textbook"/);
  assert.match(source, /id="coverage-textbook"/);
});

test("search UI exposes the separate learning-extension category and stat", () => {
  const source = indexHtml();
  assert.match(source, /<option value="learning-extension">학습 확장 어휘<\/option>/);
  assert.match(source, /id="stat-learning-extension"/);
});

test("search UI exposes subject-reading coverage and relation-group stats", () => {
  const source = indexHtml();
  const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.match(source, /<option value="subject-reading">주제 독해 어휘<\/option>/);
  assert.match(source, /id="stat-subject-reading"/);
  assert.match(source, /id="stat-word-relations"/);
  assert.match(source, /class="relation-details"[^>]*hidden/);
  assert.match(appSource, /주제 독해/);
  assert.match(appSource, /학습 묶음/);
});

test("search UI keeps the speech actions discoverable", () => {
  const source = indexHtml();
  assert.match(source, /class="speak-button"[^>]*>발음 듣기</);
  assert.match(source, /class="check-button"[^>]*>말하기 점검</);
});

test("search UI exposes separate school-core and verified textbook provenance hooks", () => {
  const source = indexHtml();
  const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.match(source, /class="provenance-badges"[^>]*aria-label="어휘 근거"/);
  assert.match(source, /class="coverage-detail"[^>]*hidden/);
  assert.match(source, /id="coverage-school-core"/);
  assert.match(appSource, /초등 기초 보강/);
  assert.match(appSource, /중등 기초 보강/);
  assert.match(appSource, /교과서 확인/);
  assert.match(appSource, /학습 확장/);
});

test("coverage summary uses stable Korean labels and honest unavailable values", () => {
  assert.deepEqual(createCoverageSummary({
    aliasStatus: "ready",
    aliasCount: 17,
    textbookStatus: "ready",
    coverageStatus: "ready",
    coverageMetadata: { scopes: [{ status: "verified", coveredTermCount: 4 }] }
  }), {
    aliasLabel: "검증된 학교 어휘 별칭",
    aliasValue: "17개",
    textbookLabel: "교과서 확인 어휘",
    textbookValue: "0개",
    coverageLabel: "출처 커버리지",
    coverageValue: "4개 용어"
  });
  assert.equal(createCoverageSummary({}).coverageValue, "확인 불가");
  assert.equal(createCoverageSummary({}).textbookValue, "확인 불가");
});

test("coverage summary ignores pending, registered, and unavailable scopes", () => {
  const metadata = {
    coverageStatus: "ready",
    coverageMetadata: {
      scopes: [
        { status: "pending", coveredTermCount: 90 },
        { status: "registered", coveredTermCount: 80 },
        { status: "unavailable", coveredTermCount: 70 }
      ]
    }
  };

  assert.equal(createCoverageSummary(metadata).coverageValue, "확인 불가");
});

test("coverage summary aggregates verified scopes only", () => {
  const summary = createCoverageSummary({
    coverageStatus: "ready",
    coverageMetadata: {
      scopes: [
        { status: "verified", coveredTermCount: 4 },
        { status: "pending", coveredTermCount: 100 },
        { status: "registered", coveredTermCount: 200 }
      ]
    }
  });

  assert.equal(summary.coverageValue, "4개 용어");
});

test("manifest failure remains searchable while textbook status is understandable", async () => {
  const files = {
    base: { path: "./words.json" },
    aliases: { path: "./aliases.json", optional: true },
    supplemental: { path: "./supplemental.json", optional: true },
    textbookExpressions: { path: "./expressions.json", optional: true },
    textbookWords: { path: "./textbook-words.json", optional: true },
    coverageManifest: { path: "./coverage-manifest.json", optional: true },
    exampleSentences: { path: "./examples.json", optional: true }
  };
  const word = {
    id: 1, word: "teach", forms: ["teach"], category: "elementary",
    categoryLabel: "초등학교 필수 영단어", pronunciationIpa: "ti:tʃ",
    koreanGlosses: ["가르치다"], koreanDefinitions: ["가르치다"],
    searchKeywords: { english: ["teach"], korean: ["가르치다"] }
  };
  const result = await loadDictionaryData({
    files,
    loadFile: async (file) => {
      if (file === "./words.json") return { stats: { elementary: 1 }, words: [word] };
      if (file === "./textbook-words.json") throw new Error("textbook unavailable");
      if (file === "./coverage-manifest.json") throw new Error("manifest unavailable");
      return null;
    }
  });

  assert.equal(result.metadata.coverageStatus, "unavailable");
  assert.equal(result.metadata.textbookStatus, "unavailable");
  assert.equal(result.dictionary.words[0].word, "teach");
});

test("update history records the school vocabulary coverage release", () => {
  assert.match(indexHtml(), /<time datetime="2026-08-07">2026\.08\.07<\/time>/);
  assert.match(indexHtml(), /학교 어휘 alias|커버리지|커버리지 metadata/);
});
