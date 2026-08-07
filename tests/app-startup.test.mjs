import test from "node:test";
import assert from "node:assert/strict";

import { createAppStartup } from "../lib/app-startup.js";
import { loadDictionaryData } from "../lib/dictionary-logic.js";

function word(overrides = {}) {
  const value = overrides.word ?? "be";
  return {
    id: overrides.id ?? 1,
    word: value,
    forms: [value],
    category: "elementary",
    categoryLabel: "초등학교 필수 영단어",
    pronunciationIpa: "",
    koreanGlosses: ["뜻"],
    koreanDefinitions: ["뜻"],
    searchKeywords: { english: [value], korean: ["뜻"] }
  };
}

const files = {
  base: { path: "./words.json" },
  aliases: { path: "./word-aliases.json", optional: true },
  supplemental: { path: "./supplemental.json", optional: true },
  textbookExpressions: { path: "./expressions.json", optional: true },
  exampleSentences: { path: "./examples.json", optional: true }
};

function basePayload() {
  return { generatedAt: "now", sources: [], stats: {}, words: [word()] };
}

test("loadDictionaryData returns ready alias metadata without changing canonical words", async () => {
  const result = await loadDictionaryData({
    files,
    loadFile: async (path) => path === "./words.json"
      ? basePayload()
      : path === "./word-aliases.json"
        ? { schemaVersion: 1, aliases: [{ alias: "am", canonicalId: 1, relation: "inflection" }] }
        : null
  });

  assert.equal(result.dictionary.words[0].searchKeywords.english.includes("am"), false);
  assert.equal(result.metadata.aliasStatus, "ready");
  assert.equal(result.metadata.aliasCount, 1);
  assert.equal(result.metadata.coverageStatus, "unavailable");
  assert.equal(result.metadata.textbookStatus, "unavailable");
  assert.equal(result.metadata.coverageMetadata, null);
});

test("loadDictionaryData degrades invalid alias data while keeping canonical search data", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files,
    loadFile: async (path) => path === "./words.json" ? basePayload() : path === "./word-aliases.json" ? { aliases: "invalid" } : null,
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(result.dictionary.words[0].word, "be");
  assert.equal(result.metadata.aliasStatus, "unavailable");
  assert.equal(result.metadata.aliasCount, 0);
  assert.deepEqual(reports.filter((report) => report.path === "./word-aliases.json").map((report) => report.path), ["./word-aliases.json"]);
});

test("loadDictionaryData still rejects required canonical failures", async () => {
  await assert.rejects(
    loadDictionaryData({
      files,
      loadFile: async (path) => {
        if (path === "./words.json") throw new Error("canonical failed");
        return null;
      }
    }),
    /canonical failed/
  );
});

test("app startup begins offline readiness synchronously before loading the dictionary", async () => {
  const calls = [];
  const startup = createAppStartup({
    startOfflineReadiness() {
      calls.push("offline");
    },
    loadDictionary() {
      calls.push("dictionary");
      return Promise.resolve({ words: [] });
    }
  });

  await startup.loadDictionary();

  assert.deepEqual(calls, ["offline", "dictionary"]);
});

test("app startup only begins offline readiness once across a failed load and retry", async () => {
  const calls = [];
  let attempts = 0;
  const startup = createAppStartup({
    startOfflineReadiness() {
      calls.push("offline");
    },
    loadDictionary() {
      attempts += 1;
      calls.push(`dictionary-${attempts}`);

      if (attempts === 1) {
        return Promise.reject(new Error("network unavailable"));
      }

      return Promise.resolve({ words: [] });
    }
  });

  await assert.rejects(startup.loadDictionary(), /network unavailable/);
  await startup.loadDictionary();

  assert.deepEqual(calls, ["offline", "dictionary-1", "dictionary-2"]);
});
