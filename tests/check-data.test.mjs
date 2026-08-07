import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS, validateDataSet } from "../scripts/data-validation.mjs";
import { createDictionary, createExamplePayload, createWord } from "./helpers/check-data-fixtures.mjs";

test("validateDataSet returns errors instead of throwing for malformed word payloads", () => {
  assert.doesNotThrow(() => {
    const result = validateDataSet({
      mode: "partial",
      base: createDictionary({}, { total: 0, elementary: 0, middle: 0, high: 0, dictUnmatched: 0, missingGlosses: 0 }),
      supplemental: null,
      textbookExpressions: null,
      exampleSentences: null
    });
    assert.equal(result.ok, false);
    assert(result.errors.some((error) => error.includes("base words must be an array")));
  });
});

test("validateDataSet reports merged word shape, id integrity, and example join issues", () => {
  const result = validateDataSet({
    mode: "strict",
    base: createDictionary(
      [
        createWord({ id: 1, category: "elementary", forms: "not-an-array" }),
        createWord({ id: 1, category: "middle", searchKeywords: { english: [], korean: "뜻" } })
      ],
      { total: 3000, elementary: 800, middle: 1200, high: 1000 }
    ),
    supplemental: createDictionary(
      [createWord({ id: 3001, category: "supplemental", speakText: 123 })],
      { total: 1, supplemental: 1 }
    ),
    textbookExpressions: createDictionary(
      [createWord({ id: 3408, category: "elementary-expressions", speakText: "Hello" })],
      { total: 1, "elementary-expressions": 1 }
    ),
    exampleSentences: createExamplePayload(
      [
        { id: 1, exampleSentence: 123 },
        { id: 9999, exampleSentence: "missing reference" },
        { id: 9999, exampleSentence: "duplicate reference" }
      ],
      { total: 3, elementary: 1, supplemental: 2 }
    )
  });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => error.includes("base: entry 1 forms must be a non-empty array")));
  assert(result.errors.some((error) => error.includes("duplicate word id 1")));
  assert(result.errors.some((error) => error.includes("base: entry 1 searchKeywords.korean must be an array of strings")));
  assert(result.errors.some((error) => error.includes("supplemental: entry 3001 speakText must be a string when present")));
  assert(result.errors.some((error) => error.includes("example-sentences: duplicate example id 9999")));
  assert(result.errors.some((error) => error.includes("example-sentences: item 9999 does not reference any known word id")));
  assert(result.errors.some((error) => error.includes("merged: entry 1 exampleSentence must be a string")));
});

test("validateDataSet checks stats against actual contents without requiring full example coverage", () => {
  const baseWords = [
    createWord({ id: 1, category: "elementary" }),
    createWord({ id: 2, category: "middle" }),
    createWord({ id: 3, category: "high" })
  ];
  const supplementalWords = [createWord({ id: 3001, category: "supplemental", speakText: "use up" })];
  const expressionWords = [createWord({ id: 3408, category: "elementary-expressions", speakText: "Hello" })];

  const result = validateDataSet({
    mode: "strict",
    base: createDictionary(baseWords, {
      total: 2,
      elementary: 2,
      middle: 1,
      high: 1
    }),
    supplemental: createDictionary(supplementalWords, {
      total: 2,
      supplemental: 1
    }),
    textbookExpressions: createDictionary(expressionWords, {
      total: 1,
      "elementary-expressions": 2
    }),
    exampleSentences: createExamplePayload(
      [
        { id: 1, exampleSentence: "base example" },
        { id: 3001, exampleSentence: "supplemental example" }
      ],
      {
        total: 3,
        elementary: 1,
        supplemental: 2
      }
    )
  });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => error.includes("base stats.total expected 3, got 2")));
  assert(result.errors.some((error) => error.includes("base stats.elementary expected 1, got 2")));
  assert(result.errors.some((error) => error.includes("supplemental stats.total expected 1, got 2")));
  assert(
    result.errors.some((error) =>
      error.includes("textbook-expressions stats.elementary-expressions expected 1, got 2")
    )
  );
  assert(result.errors.some((error) => error.includes("example-sentences stats.total expected 2, got 3")));
  assert(result.errors.some((error) => error.includes("example-sentences stats.supplemental expected 1, got 2")));
});

test("validateDataSet enforces search keyword invariants on merged words", () => {
  const result = validateDataSet({
    mode: "strict",
    base: createDictionary(
      [
        createWord({
          id: 1,
          category: "elementary",
          word: "run",
          forms: ["run", "jog"],
          searchKeywords: {
            english: ["run"],
            korean: ["달리다"]
          }
        })
      ],
      {
        total: 1,
        elementary: 1,
        middle: 0,
        high: 0,
        dictUnmatched: 1,
        missingGlosses: 0
      }
    ),
    supplemental: createDictionary([], {
      total: 0,
      supplemental: 0
    }),
    textbookExpressions: createDictionary([], {
      total: 0,
      "elementary-expressions": 0,
      "middle-expressions": 0
    }),
    exampleSentences: createExamplePayload(
      [{ id: 1, exampleSentence: "I run every day." }],
      { total: 1, elementary: 1 }
    )
  });

  assert.equal(result.ok, false);
  assert(
    result.errors.some((error) =>
      error.includes("merged: entry 1 searchKeywords.english must include normalized word and each form")
    )
  );
  assert(
    result.errors.some((error) =>
      error.includes("merged: entry 1 searchKeywords.korean must include at least one normalized Korean gloss or definition")
    )
  );
});

test("strict mode requires complete example coverage for every committed source", () => {
  assert.deepEqual(DEFAULT_EXAMPLE_COVERAGE_THRESHOLDS, {
    base: 1,
    supplemental: 1,
    textbookExpressions: 1
  });
});

test("validateDataSet applies default strict example coverage thresholds", () => {
  const baseWords = [
    createWord({ id: 1, category: "elementary" }),
    createWord({ id: 2, category: "middle" }),
    createWord({ id: 3, category: "high" })
  ];
  const supplementalWords = [
    createWord({ id: 3001, category: "supplemental", speakText: "run up" }),
    createWord({ id: 3002, category: "supplemental", speakText: "run out" })
  ];
  const expressionWords = [
    createWord({ id: 3408, category: "elementary-expressions", speakText: "Good morning" })
  ];

  const result = validateDataSet({
    mode: "strict",
    base: createDictionary(baseWords, {
      total: 3,
      elementary: 1,
      middle: 1,
      high: 1,
      dictUnmatched: 3,
      missingGlosses: 0
    }),
    supplemental: createDictionary(supplementalWords, {
      total: 2,
      supplemental: 2
    }),
    textbookExpressions: createDictionary(expressionWords, {
      total: 1,
      "elementary-expressions": 1
    }),
    exampleSentences: createExamplePayload(
      [
        { id: 1, exampleSentence: "word-1 is first." },
        { id: 2, exampleSentence: "word-2 is second." },
        { id: 3, exampleSentence: "word-3 is third." },
        { id: 3001, exampleSentence: "word-3001 is fourth." },
        { id: 3002, exampleSentence: "word-3002 is fifth." },
        { id: 3408, exampleSentence: "word-3408 is sixth." }
      ],
      {
        total: 6,
        elementary: 1,
        middle: 1,
        high: 1,
        supplemental: 2,
        "elementary-expressions": 1
      }
    ),
    wordAliases: {
      schemaVersion: 1,
      policyVersion: "kice-2022-word-family-v1",
      sources: [],
      stats: { total: 0, inflection: 0, derivation: 0, "explicit-form": 0, "related-form": 0 },
      aliases: []
    },
    coverageManifest: {
      schemaVersion: 1,
      scopes: [{ scopeId: "unavailable", status: "unavailable", artifacts: [], termInventory: [], coverage: [], expectedArtifacts: 0, coveredArtifacts: 0, coverageRatio: 0, expectedTermCount: 0, coveredTermCount: 0, termCoverageRatio: 0 }]
    },
    sourceRegistry: { schemaVersion: 1, sources: [] },
    textbookWords: { schemaVersion: 1, stats: { total: 0, textbook: 0 }, words: [] },
    canonicalSnapshot: {
      records: [
        ...baseWords,
        ...supplementalWords,
        ...expressionWords
      ].map(({ word, category, id }) => ({ term: word, category, id }))
    }
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.summary.exampleCoverage.base.ratio, 1);
  assert.equal(result.summary.exampleCoverage.supplemental.ratio, 1);
  assert.equal(result.summary.exampleCoverage.textbookExpressions.ratio, 1);
});

test("validateDataSet does not enforce example coverage in partial mode when optional files are missing", () => {
  const result = validateDataSet({
    mode: "partial",
    base: createDictionary(
      [createWord({ id: 1, category: "elementary", matchedDictionaryForms: [] })],
      {
        total: 1,
        elementary: 1,
        middle: 0,
        high: 0,
        dictUnmatched: 1,
        missingGlosses: 0
      }
    ),
    supplemental: null,
    textbookExpressions: null,
    exampleSentences: null
  });

  assert.equal(result.ok, true);
  assert.equal(result.summary.exampleCoverage.base.total, 1);
  assert.equal(result.summary.exampleCoverage.base.covered, 0);
  assert.equal(result.summary.exampleCoverage.base.ratio, 0);
  assert.equal(result.summary.exampleCoverage.supplemental.total, 0);
});

test("validateDataSet rejects strict example coverage misses", () => {
  const result = validateDataSet({
    mode: "strict",
    base: createDictionary(
      [createWord({ id: 1, category: "elementary" }), createWord({ id: 2, category: "middle" })],
      {
        total: 2,
        elementary: 1,
        middle: 1,
        high: 0,
        dictUnmatched: 2,
        missingGlosses: 0
      }
    ),
    supplemental: createDictionary([], {
      total: 0,
      supplemental: 0
    }),
    textbookExpressions: createDictionary([], {
      total: 0,
      "elementary-expressions": 0,
      "middle-expressions": 0
    }),
    exampleSentences: createExamplePayload(
      [{ id: 1, exampleSentence: "base example" }],
      {
        total: 1,
        elementary: 1
      }
    )
  });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => error.includes("base example coverage ratio")));
  assert(result.errors.some((error) => error.includes("below threshold 100.0%")));
});

test("validateDataSet checks base derived stats fields against actual payload contents", () => {
  const baseWords = [
    createWord({ id: 1, category: "elementary", matchedDictionaryForms: ["word-1"] }),
    createWord({ id: 2, category: "middle" }),
    createWord({ id: 3, category: "high", matchedDictionaryForms: ["word-3"] })
  ];

  const result = validateDataSet({
    mode: "partial",
    base: createDictionary(baseWords, {
      total: 3,
      elementary: 1,
      middle: 1,
      high: 1,
      dictUnmatched: 0,
      missingGlosses: 2
    }),
    supplemental: null,
    textbookExpressions: null,
    exampleSentences: null
  });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => error.includes("base stats.dictUnmatched expected 1, got 0")));
  assert(result.errors.some((error) => error.includes("base stats.missingGlosses expected 0, got 2")));
});

test("validateDataSet requires committed base derived stats keys to be present", () => {
  const baseWords = [
    createWord({ id: 1, category: "elementary" }),
    createWord({ id: 2, category: "middle", matchedDictionaryForms: ["word-2"] }),
    createWord({ id: 3, category: "high", matchedDictionaryForms: ["word-3"] })
  ];

  const result = validateDataSet({
    mode: "partial",
    base: createDictionary(baseWords, {
      total: 3,
      elementary: 1,
      middle: 1,
      high: 1
    }),
    supplemental: null,
    textbookExpressions: null,
    exampleSentences: null
  });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => error.includes("base stats.dictUnmatched is required")));
  assert(result.errors.some((error) => error.includes("base stats.missingGlosses is required")));
});

test("validateDataSet reports malformed example payload structure with items wording", () => {
  const result = validateDataSet({
    mode: "strict",
    base: createDictionary(
      [createWord({ id: 1, category: "elementary" })],
      {
        total: 1,
        elementary: 1,
        middle: 0,
        high: 0,
        dictUnmatched: 1,
        missingGlosses: 0
      }
    ),
    supplemental: createDictionary([], {
      total: 0,
      supplemental: 0
    }),
    textbookExpressions: createDictionary([], {
      total: 0,
      "elementary-expressions": 0,
      "middle-expressions": 0
    }),
    exampleSentences: {
      stats: {},
      words: []
    }
  });

  assert.equal(result.ok, false);
  assert(result.errors.some((error) => error.includes("example-sentences items must be an array")));
  assert(result.errors.every((error) => !error.includes("example-sentences words must be an array")));
});
