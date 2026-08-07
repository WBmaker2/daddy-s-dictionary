import test from "node:test";
import assert from "node:assert/strict";

import { createAppStartup } from "../lib/app-startup.js";
import { loadDictionaryData, searchWords } from "../lib/dictionary-logic.js";
import { renderLoadFailure } from "../lib/load-recovery.js";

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

function basePayload(words = [word()]) {
  return { generatedAt: "now", sources: [], stats: {}, words };
}

function aliasEntry(alias, canonicalId) {
  return {
    alias,
    normalizedAlias: alias.toLowerCase(),
    canonicalId,
    relation: "inflection",
    verificationClass: "official",
    partOfSpeech: ["verb"],
    senseRef: `fixture:${canonicalId}:${alias}`,
    sourceRefs: ["fixture"],
    verified: true
  };
}

function aliasPayload(aliases) {
  return {
    schemaVersion: 1,
    policyVersion: "kice-2022-word-family-v1",
    sources: [{
      id: "fixture",
      registryId: "fixture",
      name: "Fixture source",
      url: "https://example.com/fixture",
      sourceClass: "official-curriculum",
      licenseStatus: "verified",
      approvedFor: ["word"],
      permissionEvidence: { type: "public-url", ref: "https://example.com/fixture" }
    }],
    stats: {
      total: aliases.length,
      inflection: aliases.length,
      derivation: 0,
      "explicit-form": 0,
      "related-form": 0
    },
    aliases
  };
}

test("loadDictionaryData returns ready alias metadata without changing canonical words", async () => {
  const result = await loadDictionaryData({
    files,
    loadFile: async (path) => path === "./words.json"
      ? basePayload()
      : path === "./word-aliases.json"
        ? aliasPayload([aliasEntry("am", 1)])
        : null
  });

  assert.deepEqual(Object.keys(result), ["dictionary", "metadata"]);
  assert.equal(Object.hasOwn(result.dictionary, "dictionary"), false);
  assert.equal(Object.hasOwn(result, "dictionary"), true);
  assert.equal(Object.hasOwn(result, "metadata"), true);
  assert.equal(result.dictionary.words[0].searchKeywords.english.includes("am"), false);
  assert.equal(result.metadata.aliasStatus, "ready");
  assert.equal(result.metadata.aliasCount, 1);
  assert.equal(Object.keys(result.metadata).includes("aliasIndex"), true);
  assert.equal(result.metadata.coverageStatus, "unavailable");
  assert.equal(result.metadata.textbookStatus, "unavailable");
  assert.equal(result.metadata.coverageMetadata, null);
});

test("runtime validation accepts canonical shadows and identical duplicates before index filtering", async () => {
  const first = aliasEntry("am", 1);
  const result = await loadDictionaryData({
    files,
    loadFile: async (path) => path === "./words.json"
      ? basePayload()
      : path === "./word-aliases.json"
        ? aliasPayload([first, { ...first }, aliasEntry("be", 1)])
        : null
  });

  assert.equal(result.metadata.aliasStatus, "ready");
  assert.equal(result.metadata.aliasCount, 1);
  const search = searchWords({
    words: result.dictionary.words,
    aliasIndex: result.metadata.aliasIndex,
    rawQuery: "am",
    category: "all"
  });
  assert.equal(search.items[0].word, "be");
  assert.equal(search.matchDetails[0].source, "alias");
  assert.equal(result.metadata.aliasIndex.excluded[0].reason, "canonical-collision");
});

test("runtime validation disables aliases when one alias targets multiple canonical IDs", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files,
    loadFile: async (path) => path === "./words.json"
      ? basePayload([word(), word({ id: 2, word: "teach" })])
      : path === "./word-aliases.json"
        ? aliasPayload([aliasEntry("shared", 1), aliasEntry("shared", 2)])
        : null,
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(result.metadata.aliasStatus, "unavailable");
  assert.equal(result.metadata.aliasCount, 0);
  assert.equal(reports.some((report) => report.error.message.includes("multiple canonical IDs")), true);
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

test("loadDictionaryData rejects malformed alias schema and policy as unavailable", async () => {
  for (const aliasPayload of [
    { aliases: [] },
    { schemaVersion: 1, policyVersion: "wrong", aliases: [] }
  ]) {
    const reports = [];
    const result = await loadDictionaryData({
      files,
      loadFile: async (path) => path === "./words.json" ? basePayload() : path === "./word-aliases.json" ? aliasPayload : null,
      onOptionalError: (report) => reports.push(report)
    });

    assert.equal(result.dictionary.words[0].word, "be");
    assert.equal(result.metadata.aliasStatus, "unavailable");
    assert.equal(result.metadata.aliasCount, 0);
    assert.equal(reports.some((report) => report.path === "./word-aliases.json"), true);
  }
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

test("app startup invokes the recovery handler when canonical loading fails", async () => {
  const container = {
    children: [],
    ownerDocument: { createElement: () => ({ setAttribute() {}, addEventListener() {}, append() {} }) },
    replaceChildren(...children) { this.children = children; }
  };
  let recoveryError = null;
  const startup = createAppStartup({
    startOfflineReadiness() {},
    loadDictionary: () => loadDictionaryData({
      files,
      loadFile: async (path) => {
        if (path === "./words.json") throw new Error("canonical failed");
        return null;
      }
    }),
    onLoadFailure(error) {
      recoveryError = error;
      renderLoadFailure({ container, message: "복구", onRetry: () => {} });
    }
  });

  await assert.rejects(startup.loadDictionary(), /canonical failed/);
  assert.match(recoveryError.message, /canonical failed/);
  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].className, "load-failure");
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
