import test from "node:test";
import assert from "node:assert/strict";

import { loadDictionaryData } from "../lib/dictionary-logic.js";

function createWord(overrides = {}) {
  const id = overrides.id ?? 1;
  const word = overrides.word ?? `word-${id}`;

  return {
    id,
    word,
    category: overrides.category ?? "elementary",
    forms: overrides.forms ?? [word],
    categoryLabel: overrides.categoryLabel ?? "초등학교 필수 영단어",
    pronunciationIpa: overrides.pronunciationIpa ?? "",
    koreanGlosses: overrides.koreanGlosses ?? [`뜻-${id}`],
    koreanDefinitions: overrides.koreanDefinitions ?? [`뜻-${id}`],
    searchKeywords: overrides.searchKeywords ?? {
      english: [word.toLowerCase()],
      korean: [`뜻-${id}`]
    },
    ...(overrides.schoolCoreLevels ? { schoolCoreLevels: overrides.schoolCoreLevels } : {}),
    ...(overrides.gradeRefs ? { gradeRefs: overrides.gradeRefs } : {}),
    ...(overrides.domain ? { domain: overrides.domain } : {}),
    ...(overrides.sourceRefs ? { sourceRefs: overrides.sourceRefs } : {}),
    ...(overrides.contentSourceRefs ? { contentSourceRefs: overrides.contentSourceRefs } : {})
  };
}

const DICTIONARY_FILES = {
  base: { path: "./data/words.json" },
  supplemental: { path: "./data/supplemental-words.json", optional: true },
  textbookExpressions: { path: "./data/textbook-expressions.json", optional: true },
  exampleSentences: { path: "./data/example-sentences.json", optional: true }
};

const SCHOOL_CORE_FILES = {
  ...DICTIONARY_FILES,
  schoolCoreWords: { path: "./data/school-core-words.json", optional: true },
  sourceRegistry: { path: "./data/source-registry.json", optional: true },
  coverageManifest: { path: "./data/coverage-manifest.json", optional: true }
};

const SCHOOL_CORE_SOURCE_REGISTRY = {
  schemaVersion: 1,
  sources: [{
    registryId: "school-core-source",
    licenseStatus: "verified",
    approvedFor: ["word", "meaning", "pronunciation", "example"]
  }],
  artifacts: []
};

function createBaseDictionary() {
  return {
    generatedAt: "2026-01-01T00:00:00Z",
    sources: ["base"],
    stats: { elementary: 1 },
    words: [createWord({ id: 1, word: "Apple" })]
  };
}

test("loadDictionaryData merges dictionaries and example sentences with injected loaders", async () => {
  const calls = [];
  const payloads = new Map([
    ["./data/words.json", {
      generatedAt: "2026-01-01T00:00:00Z",
      sources: ["base"],
      stats: { elementary: 1, middle: 0 },
      words: [createWord({ id: 1, word: "Apple" })]
    }],
    ["./data/supplemental-words.json", {
      generatedAt: "2026-01-02T00:00:00Z",
      sources: ["supplemental"],
      stats: { supplemental: 1 },
      words: [createWord({ id: 3001, word: "after school", category: "supplemental" })]
    }],
    ["./data/textbook-expressions.json", {
      generatedAt: "2026-01-03T00:00:00Z",
      sources: ["expressions"],
      stats: { "elementary-expressions": 1 },
      words: [createWord({
        id: 3408,
        word: "How are you?",
        category: "elementary-expressions",
        forms: ["How are you?"]
      })]
    }],
    ["./data/example-sentences.json", {
      items: [
        { id: 1, exampleSentence: "An apple a day." },
        { id: 3408, exampleSentence: "How are you today?" }
      ]
    }]
  ]);

  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path, options = {}) => {
      calls.push({ path, optional: options.optional ?? false });
      return payloads.get(path) ?? null;
    }
  });

  assert.deepEqual(calls, [
    { path: "./data/words.json", optional: false },
    { path: "./data/supplemental-words.json", optional: true },
    { path: "./data/textbook-expressions.json", optional: true },
    { path: "./data/example-sentences.json", optional: true }
  ]);
  assert.equal(dictionary.generatedAt, "2026-01-03T00:00:00Z");
  assert.deepEqual(dictionary.sources, ["base", "supplemental", "expressions"]);
  assert.deepEqual(dictionary.stats, {
    elementary: 1,
    middle: 0,
    supplemental: 1,
    "elementary-expressions": 1
  });
  assert.deepEqual(
    dictionary.words.map((word) => [word.id, word.exampleSentence ?? ""]),
    [[1, "An apple a day."], [3001, ""], [3408, "How are you today?"]]
  );
});

test("school-core merge preserves one runtime record per canonical ID", async () => {
  const baseDictionary = {
    generatedAt: "2026-01-01T00:00:00Z",
    sources: ["base"],
    stats: { elementary: 2, middle: 1 },
    words: [
      createWord({ id: 1357, word: "hunger", forms: ["hunger", "hungry"] }),
      createWord({ id: 2570, word: "study", forms: ["study", "student"] }),
      createWord({ id: 2731, word: "tire", forms: ["tire", "tired"] })
    ]
  };
  const schoolCoreWords = [
    [1357, "hungry"],
    [2570, "student"],
    [2731, "tired"]
  ].map(([id, word]) => createWord({
    id,
    word,
    forms: ["hunger", "hungry"],
    schoolCoreLevels: ["elementary", "middle"],
    gradeRefs: ["3"],
    domain: "classroom",
    sourceRefs: ["school-core-policy-v1"],
    contentSourceRefs: {
      meaning: ["school-core-policy-v1"],
      pronunciation: ["school-core-policy-v1"],
      example: ["school-core-policy-v1"]
    }
  }));
  const corePayload = {
    schemaVersion: 1,
    policyVersion: "school-core-v1",
    stats: { total: schoolCoreWords.length, elementary: schoolCoreWords.length, middle: schoolCoreWords.length },
    words: schoolCoreWords
  };
  const { dictionary } = await loadDictionaryData({
    files: SCHOOL_CORE_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return baseDictionary;
      if (path === "./data/school-core-words.json") return corePayload;
      if (path === "./data/source-registry.json") return { sources: [], artifacts: [] };
      if (path === "./data/example-sentences.json") return { items: [] };
      return { stats: {}, words: [] };
    }
  });

  const recordsById = new Map();
  for (const word of dictionary.words) recordsById.set(word.id, (recordsById.get(word.id) ?? 0) + 1);
  assert.deepEqual([...recordsById.entries()], [[1357, 1], [2570, 1], [2731, 1]]);
  assert.deepEqual(dictionary.words.map((word) => word.word), ["hunger", "study", "tire"]);
  assert(dictionary.words.every((word) => word.schoolCoreLevels?.includes("elementary")));
});

test("loadDictionaryData propagates required base file load failure", async () => {
  await assert.rejects(
    loadDictionaryData({
      files: DICTIONARY_FILES,
      loadFile: async (path) => {
        if (path === "./data/words.json") throw new Error("base load failed");
        return null;
      }
    }),
    /base load failed/
  );
});

test("loadDictionaryData tolerates optional files returning null", async () => {
  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path) => (path === "./data/words.json" ? createBaseDictionary() : null)
  });

  assert.deepEqual(dictionary.sources, ["base"]);
  assert.deepEqual(dictionary.stats, { elementary: 1 });
  assert.deepEqual(dictionary.words.map((word) => word.id), [1]);
});

test("loadDictionaryData reports optional null payloads while preserving the base dictionary", async () => {
  const baseDictionary = createBaseDictionary();
  const reports = [];
  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path) => (path === "./data/words.json" ? baseDictionary : null),
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(dictionary, baseDictionary);
  assert.deepEqual(reports.map((report) => report.path), [
    "./data/supplemental-words.json",
    "./data/textbook-expressions.json",
    "./data/example-sentences.json"
  ]);
  assert(reports.every((report) => report.error instanceof Error));
});

test("loadDictionaryData ignores malformed optional dictionary and example payloads", async () => {
  const baseDictionary = createBaseDictionary();
  const reports = [];
  const malformedPayloads = new Map([
    ["./data/supplemental-words.json", { stats: {}, words: null }],
    ["./data/textbook-expressions.json", { stats: {}, words: null }],
    ["./data/example-sentences.json", { items: null }]
  ]);
  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path) => (path === "./data/words.json" ? baseDictionary : malformedPayloads.get(path)),
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(dictionary, baseDictionary);
  assert.deepEqual(reports.map((report) => report.path), [
    "./data/supplemental-words.json",
    "./data/textbook-expressions.json",
    "./data/example-sentences.json"
  ]);
  assert(reports.every((report) => report.error instanceof Error));
});

test("loadDictionaryData rejects a malformed required base payload", async () => {
  await assert.rejects(
    loadDictionaryData({
      files: DICTIONARY_FILES,
      loadFile: async (path) => (path === "./data/words.json" ? { stats: {}, words: null } : null)
    }),
    /words|payload|data/i
  );
});

test("loadDictionaryData isolates an optional merge exception from the base dictionary", async () => {
  const baseDictionary = createBaseDictionary();
  const mergeError = new Error("optional merge failed");
  const reports = [];
  const optionalWords = new Proxy([], {
    get(target, property, receiver) {
      if (property === Symbol.iterator) throw mergeError;
      return Reflect.get(target, property, receiver);
    }
  });
  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return baseDictionary;
      if (path === "./data/supplemental-words.json") {
        return { stats: { supplemental: 1 }, words: optionalWords };
      }
      if (path === "./data/textbook-expressions.json") return { stats: {}, words: [] };
      return { items: [] };
    },
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(dictionary, baseDictionary);
  assert.deepEqual(reports, [{ path: "./data/supplemental-words.json", error: mergeError }]);
});

test("loadDictionaryData ignores loader exceptions for optional source files", async () => {
  const baseDictionary = createBaseDictionary();
  const optionalErrors = new Map([
    ["./data/supplemental-words.json", new Error("network unavailable")],
    ["./data/textbook-expressions.json", new Error("server returned 500")],
    ["./data/example-sentences.json", new SyntaxError("malformed JSON")]
  ]);
  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return baseDictionary;
      throw optionalErrors.get(path);
    }
  });

  assert.deepEqual(dictionary, baseDictionary);
});

test("loadDictionaryData reports optional loader exceptions while returning the base dictionary", async () => {
  const baseDictionary = createBaseDictionary();
  const supplementalError = new Error("network unavailable");
  const reportedErrors = [];
  const { dictionary } = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return baseDictionary;
      if (path === "./data/supplemental-words.json") throw supplementalError;
      if (path === "./data/textbook-expressions.json") return { stats: {}, words: [] };
      return { items: [] };
    },
    onOptionalError: (report) => reportedErrors.push(report)
  });

  assert.equal(dictionary, baseDictionary);
  assert.deepEqual(reportedErrors, [{
    path: "./data/supplemental-words.json",
    error: supplementalError
  }]);
});

test("loadDictionaryData forwards custom paths and optional flags from the file manifest", async () => {
  const seen = [];
  const customFiles = {
    base: { path: "/custom/base.json" },
    supplemental: { path: "/custom/supplemental.json", optional: true },
    textbookExpressions: { path: "/custom/expressions.json", optional: true },
    exampleSentences: { path: "/custom/examples.json", optional: true }
  };
  await loadDictionaryData({
    files: customFiles,
    loadFile: async (path, options = {}) => {
      seen.push([path, options.optional ?? false]);
      return path === "/custom/base.json" ? createBaseDictionary() : null;
    }
  });

  assert.deepEqual(seen, [
    ["/custom/base.json", false],
    ["/custom/supplemental.json", true],
    ["/custom/expressions.json", true],
    ["/custom/examples.json", true]
  ]);
});

test("school core is optional, keeps official stats unchanged, and exposes counts", async () => {
  const core = { schemaVersion: 1, policyVersion: "school-core-v1", stats: { total: 1, elementary: 1, middle: 1 }, words: [createWord({
    id: 2,
    word: "january",
    category: "middle",
    schoolCoreLevels: ["elementary", "middle"],
    gradeRefs: ["3"],
    domain: "calendar",
    sourceRefs: ["school-core-source"],
    contentSourceRefs: {
      meaning: ["school-core-source"],
      pronunciation: ["school-core-source"],
      example: ["school-core-source"]
    }
  })] };
  const result = await loadDictionaryData({
    files: SCHOOL_CORE_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return createBaseDictionary();
      if (path === "./data/school-core-words.json") return core;
      if (path === "./data/source-registry.json") return SCHOOL_CORE_SOURCE_REGISTRY;
      return null;
    }
  });

  assert.equal(result.metadata.schoolCoreStatus, "ready");
  assert.deepEqual(result.metadata.schoolCoreMetadata, { total: 1, elementary: 1, middle: 1 });
  assert.deepEqual(result.dictionary.stats, { elementary: 1 });
  assert.equal(result.dictionary.words.some((word) => word.word === "january"), true);
});

test("malformed school core reports an optional error without breaking search data", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: SCHOOL_CORE_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return createBaseDictionary();
      if (path === "./data/school-core-words.json") return { words: null };
      return null;
    },
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(result.metadata.schoolCoreStatus, "unavailable");
  assert.equal(result.dictionary.words[0].word, "Apple");
  assert(reports.some((report) => report.path === "./data/school-core-words.json"));
});

test("school core with generic word shape but invalid policy fields is unavailable", async () => {
  const reports = [];
  const malformed = {
    schemaVersion: 1,
    policyVersion: "school-core-v1",
    stats: { total: 1, elementary: 1, middle: 0 },
    words: [createWord({
      id: 2,
      word: "january",
      schoolCoreLevels: ["elementary"],
      gradeRefs: ["3"],
      domain: "not-approved",
      sourceRefs: ["school-core-source"],
      contentSourceRefs: {
        meaning: ["school-core-source"],
        pronunciation: ["school-core-source"],
        example: ["school-core-source"]
      }
    })]
  };
  const result = await loadDictionaryData({
    files: SCHOOL_CORE_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return createBaseDictionary();
      if (path === "./data/school-core-words.json") return malformed;
      if (path === "./data/source-registry.json") return SCHOOL_CORE_SOURCE_REGISTRY;
      return null;
    },
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(result.metadata.schoolCoreStatus, "unavailable");
  assert.equal(result.dictionary.words.length, 1);
  assert(reports.some((report) => report.path === "./data/school-core-words.json"));
});

test("malformed supplied source registry is optional-invalid and keeps coverage unavailable", async () => {
  const reports = [];
  const result = await loadDictionaryData({
    files: SCHOOL_CORE_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return createBaseDictionary();
      if (path === "./data/source-registry.json") return { schemaVersion: 1, sources: [] };
      if (path === "./data/coverage-manifest.json") return { schemaVersion: 1, scopes: [] };
      return null;
    },
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(result.metadata.coverageStatus, "unavailable");
  assert(reports.some((report) => report.path === "./data/source-registry.json"));
});

test("explicitly unavailable coverage does not look like a failed optional load", async () => {
  const reports = [];
  const unavailableCoverage = {
    schemaVersion: 1,
    scopes: [{ status: "unavailable", artifacts: [], coverage: [], termInventory: [] }]
  };
  const emptySchoolCore = {
    schemaVersion: 1,
    policyVersion: "school-core-v1",
    stats: { total: 0, elementary: 0, middle: 0 },
    words: []
  };
  const result = await loadDictionaryData({
    files: SCHOOL_CORE_FILES,
    loadFile: async (path) => {
      if (path === "./data/words.json") return createBaseDictionary();
      if (path === "./data/supplemental-words.json" || path === "./data/textbook-expressions.json") return { stats: {}, words: [] };
      if (path === "./data/example-sentences.json") return { items: [] };
      if (path === "./data/school-core-words.json") return emptySchoolCore;
      if (path === "./data/source-registry.json") return { schemaVersion: 1, sources: [], artifacts: [] };
      if (path === "./data/coverage-manifest.json") return unavailableCoverage;
      return null;
    },
    onOptionalError: (report) => reports.push(report)
  });

  assert.equal(result.metadata.coverageStatus, "unavailable");
  assert.equal(reports.some((report) => report.path === "./data/coverage-manifest.json"), false);
});
