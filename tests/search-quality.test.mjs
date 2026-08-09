import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  filterWords,
  mergeDictionaries,
  mergeExampleSentences,
  searchWords
} from "../lib/dictionary-logic.js";
import { rankWordMatches } from "../scripts/word-family-rules.mjs";
import { buildAliasIndex } from "../lib/alias-index.js";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(TEST_DIR, "..");

function loadPayload(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, relativePath), "utf8"));
}

function loadCommittedWords() {
  const base = loadPayload("data/words.json");
  const supplemental = loadPayload("data/supplemental-words.json");
  const textbookExpressions = loadPayload("data/textbook-expressions.json");
  const exampleSentences = loadPayload("data/example-sentences.json");

  const mergedDictionary = mergeDictionaries(
    mergeDictionaries(base, supplemental),
    textbookExpressions
  );

  return mergeExampleSentences(mergedDictionary, exampleSentences).words;
}

const committedWords = loadCommittedWords();
const aliasPayload = loadPayload("data/word-aliases.json");
const schoolCoreWords = loadPayload("data/school-core-words.json").words;
const runtimeWords = [...committedWords, ...schoolCoreWords.filter((core) => !committedWords.some((word) => word.word === core.word))];

function search(query) {
  return filterWords({
    words: committedWords,
    rawQuery: query,
    category: "all"
  });
}

test("golden query: abandon should return abandon first", () => {
  assert.equal(search("abandon")[0]?.word, "abandon");
});

test("golden query: 버리다 should include abandon", () => {
  const results = search("버리다").map((word) => word.word);
  assert(results.includes("abandon"));
});

test("golden query: elementary expressions are discoverable in committed data", () => {
  const includesElementaryExpression = search("안녕").some(
    (word) => word.category === "elementary-expressions"
  );
  assert.equal(includesElementaryExpression, true);
});

test("golden query: textbook expressions include a usable example", () => {
  const helloExpression = committedWords.find((word) => word.word === "Hello, I'm ...");
  assert.equal(helloExpression?.exampleSentence, "Hello, I'm Minjun.");
});

test("golden query: formerly incomplete expressions have complete examples", () => {
  const expectedExamples = {
    "too ... to": "The box is too heavy to carry.",
    "It goes without saying that ...": "It goes without saying that practice is important.",
    "not ... at all": "This homework is not difficult at all.",
    "cannot ... without doing": "You cannot improve without practicing every day.",
    "cannot ... too": "You cannot be too careful when crossing the street."
  };

  for (const [expression, exampleSentence] of Object.entries(expectedExamples)) {
    const entry = committedWords.find((word) => word.word === expression);
    assert.equal(entry?.exampleSentence, exampleSentence);
  }
});

test("golden query: bank should return bank first", () => {
  assert.equal(search("bank")[0]?.word, "bank");
});

test("searchWords ranks exact Korean keyword matches and reports pagination metadata", () => {
  const result = searchWords({
    words: committedWords,
    rawQuery: "유산",
    category: "all",
    offset: 0,
    limit: 2
  });

  assert.equal(result.items[0].word, "asset");
  assert.equal(result.total, 3);
  assert.equal(result.shown, 2);
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.matchDetails[0], {
    canonicalId: result.items[0].id,
    matchedTerm: "유산",
    source: "korean",
    relation: null,
    score: 460
  });
});

test("searchWords returns one canonical item and alias match details", () => {
  const aliasIndex = buildAliasIndex(aliasPayload, { words: committedWords });
  const result = searchWords({ words: committedWords, aliasIndex, rawQuery: "teacher", category: "all" });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].word, "teach");
  assert.equal(Object.keys(result).includes("matchDetails"), true);
  assert.deepEqual(result.matchDetails[0], {
    canonicalId: result.items[0].id,
    matchedTerm: "teacher",
    source: "alias",
    relation: "derivation",
    score: 500
  });
});

test("verified aliases take precedence when the same term is also a dictionary form", () => {
  const aliasIndex = buildAliasIndex(aliasPayload, { words: committedWords });
  const result = searchWords({ words: committedWords, aliasIndex, rawQuery: "student", category: "all" });

  assert.equal(result.items[0].word, "study");
  assert.equal(result.matchDetails[0].source, "alias");
  assert.equal(result.matchDetails[0].matchedTerm, "student");
});

test("searchWords matches alias prefixes and contains without losing relation metadata", () => {
  const aliasIndex = buildAliasIndex(aliasPayload, { words: committedWords });
  for (const [query, source] of [["talle", "prefix"], ["ook", "contains"]]) {
    const result = searchWords({
      words: committedWords,
      aliasIndex,
      rawQuery: query,
      category: "all"
    });

    assert.equal(result.items[0].word, query === "talle" ? "tall" : "book", query);
    assert.deepEqual(result.matchDetails[0], {
      canonicalId: result.items[0].id,
      matchedTerm: query === "talle" ? "taller" : "books",
      source: "alias",
      relation: "inflection",
      score: source === "prefix" ? 320 : 180
    });
  }
});

test("canonical and form exact matches still outrank alias partial matches", () => {
  const aliasIndex = buildAliasIndex(aliasPayload, { words: committedWords });
  const canonical = searchWords({ words: committedWords, aliasIndex, rawQuery: "tall", category: "all" });
  const form = searchWords({ words: committedWords, aliasIndex, rawQuery: "data", category: "all" });

  assert.equal(canonical.items[0].word, "tall");
  assert.equal(canonical.matchDetails[0].source, "canonical");
  assert.equal(form.items[0].word, "datum");
  assert.equal(form.matchDetails[0].source, "form");
});

test("searchWords counts all matches before limiting results", () => {
  const result = searchWords({
    words: committedWords,
    rawQuery: "a",
    category: "all",
    offset: 0,
    limit: 6
  });

  assert(result.total > 60);
  assert.equal(result.items.length, 6);
});

test("runtime school core resolves January spelling variants to one canonical card", () => {
  for (const query of ["january", "January", "JANUARY"]) {
    const result = searchWords({ words: runtimeWords, rawQuery: query, category: "all" });
    assert.equal(result.items.length, 1, query);
    assert.equal(result.items[0].word, "january");
  }
});

test("school core category filters include shared levels but exclude elementary-only records", () => {
  const shared = { id: 9001, word: "shared-core", forms: ["shared-core"], searchKeywords: { english: ["shared-core"], korean: [] }, schoolCoreLevels: ["elementary", "middle"], category: "middle" };
  const elementaryOnly = { id: 9002, word: "elementary-core", forms: ["elementary-core"], searchKeywords: { english: ["elementary-core"], korean: [] }, schoolCoreLevels: ["elementary"], category: "elementary" };
  const words = [...runtimeWords, shared, elementaryOnly];
  assert.equal(searchWords({ words, rawQuery: "shared-core", category: "elementary" }).items.some((word) => word.word === "shared-core"), true);
  assert.equal(searchWords({ words, rawQuery: "shared-core", category: "middle" }).items.some((word) => word.word === "shared-core"), true);
  assert.equal(searchWords({ words, rawQuery: "elementary-core", category: "middle" }).items.some((word) => word.word === "elementary-core"), false);
});

test("filterWords preserves the legacy default limit of 60 results", () => {
  const words = Array.from({ length: 61 }, (_, index) => ({
    id: index + 1,
    word: `match-${index + 1}`,
    category: "elementary",
    forms: [`match-${index + 1}`],
    searchKeywords: { english: ["match"], korean: [] }
  }));

  const result = filterWords({ words, rawQuery: "match", category: "all" });

  assert.equal(result.length, 60);
  assert.equal(result[0].id, 1);
  assert.equal(result.at(-1).id, 60);
});

test("searchWords ranks exact alternate English forms above prefix-only matches", () => {
  for (const [query, expectedWord] of [
    ["data", "datum"],
    ["lab", "laboratory"],
    ["media", "medium"],
    ["mom", "mother"]
  ]) {
    const result = searchWords({
      words: committedWords,
      rawQuery: query,
      category: "all",
      offset: 0,
      limit: 6
    });

    assert.equal(result.items[0]?.word, expectedWord, query);
  }
});

test("pure alias ranking keeps one canonical result and exposes match metadata", () => {
  const search = (query) => rankWordMatches({ words: committedWords, aliases: aliasPayload.aliases, query });
  const requiredFamilyAliases = {
    is: "be",
    has: "have",
    wrote: "write",
    books: "book",
    feet: "foot",
    taller: "tall",
    teacher: "teach",
    student: "study"
  };

  for (const [alias, canonical] of Object.entries(requiredFamilyAliases)) {
    const results = search(alias);
    assert.equal(results.length, 1, alias);
    assert.equal(results[0].word.word, canonical, alias);
  }

  assert.equal(search("be")[0].word.word, "be");
  assert.equal(search("data")[0].word.word, "datum");
  assert.equal(search("teacher")[0].word.word, "teach");
  assert.equal(search("유산")[0].word.word, "asset");
  assert.equal(search("teacher").filter((item) => item.word.word === "teach").length, 1);
  assert.deepEqual(search("teacher")[0].match, {
    matchedTerm: "teacher",
    source: "alias",
    score: 500,
    relation: "derivation",
    verificationClass: "dictionary-verified"
  });
  assert.equal(search("teac")[0].match.source, "prefix");
  assert.equal(search("ook")[0].match.source, "contains");
  assert(search("book").some((item) => item.word.word === "book"));
});
