import test from "node:test";
import assert from "node:assert/strict";

import {
  comparePronunciation,
  filterWords,
  mergeDictionaries,
  mergeExampleSentences,
  normalizeDisplayForm,
  normalizeEnglish,
  normalizeKorean,
  searchWords
} from "../lib/dictionary-logic.js";
import * as dictionaryLogic from "../lib/dictionary-logic.js";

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
    }
  };
}

test("normalization helpers keep search inputs consistent", () => {
  assert.equal(normalizeEnglish("  HeLLo  ’World`  "), "hello 'world'");
  assert.equal(normalizeKorean("  뜻   풀이  "), "뜻 풀이");
  assert.equal(normalizeDisplayForm(" What's, up?! "), "what's up");
});

test("detail heading describes expressions, words, and entries without examples", () => {
  const getDetailHeading = dictionaryLogic.getDetailHeading;

  assert.equal(getDetailHeading?.({
    category: "elementary-expressions",
    word: "How are you?",
    exampleSentence: "How are you today?"
  }), "활용 예문");
  assert.equal(getDetailHeading?.({
    category: "elementary",
    word: "bank",
    exampleSentence: "She deposited her allowance in the bank."
  }), "예시 문장");
  assert.equal(getDetailHeading?.({
    category: "elementary-expressions",
    word: "How are you?",
    exampleSentence: ""
  }), "설명");
});

test("merge helpers preserve base data when optional payloads are missing", () => {
  const baseDictionary = {
    generatedAt: "2026-01-01T00:00:00Z",
    sources: ["base"],
    stats: { elementary: 1 },
    words: [createWord({ id: 1 })]
  };

  assert.equal(mergeDictionaries(baseDictionary, null), baseDictionary);
  assert.equal(mergeExampleSentences(baseDictionary, null), baseDictionary);
});

test("filterWords keeps default ordering and ranks exact matches above partial matches", () => {
  const words = [
    createWord({
      id: 30,
      word: "Banana",
      searchKeywords: {
        english: ["banana"],
        korean: ["바나나"]
      }
    }),
    createWord({
      id: 10,
      word: "Bank",
      searchKeywords: {
        english: ["bank"],
        korean: ["은행"]
      }
    }),
    createWord({
      id: 20,
      word: "Banker",
      searchKeywords: {
        english: ["banker"],
        korean: ["은행원"]
      }
    }),
    createWord({
      id: 40,
      word: "after school",
      category: "supplemental",
      forms: ["after school"],
      searchKeywords: {
        english: ["after school"],
        korean: ["방과 후"]
      }
    })
  ];

  assert.deepEqual(
    filterWords({ words, rawQuery: "", category: "all" }).map((word) => word.id),
    [10, 20, 30, 40]
  );
  assert.deepEqual(
    filterWords({ words, rawQuery: "  BANK  ", category: "all" }).map((word) => word.id),
    [10, 20]
  );
  assert.deepEqual(
    filterWords({ words, rawQuery: "방과", category: "supplemental" }).map((word) => word.id),
    [40]
  );
});

test("searchWords returns paginated result metadata", () => {
  const words = [
    createWord({
      id: 3,
      word: "abort",
      searchKeywords: { english: ["abort"], korean: ["유산하다"] }
    }),
    createWord({
      id: 2,
      word: "asset",
      searchKeywords: { english: ["asset"], korean: ["유산"] }
    }),
    createWord({
      id: 1,
      word: "heritage",
      searchKeywords: { english: ["heritage"], korean: ["유산"] }
    })
  ];

  assert.deepEqual(searchWords({ words, rawQuery: "", category: "all", offset: 1, limit: 1 }), {
    items: [words[1]],
    matchDetails: [{
      canonicalId: words[1].id,
      matchedTerm: "",
      source: "browse",
      relation: null,
      score: 0
    }],
    total: 3,
    shown: 2,
    hasMore: true
  });
});

test("comparePronunciation returns graduated feedback based on transcript similarity", () => {
  assert.deepEqual(comparePronunciation(["teacher"], "Teacher!"), {
    status: "excellent",
    text: '잘했어요. "Teacher!" 발음이 teacher와 매우 가깝습니다.'
  });
  assert.deepEqual(comparePronunciation(["teacher"], "techer"), {
    status: "good",
    text: '거의 맞았어요. "techer"로 들렸습니다. 한 번 더 또박또박 말해 보세요.'
  });
  assert.deepEqual(comparePronunciation(["teacher"], "banana"), {
    status: "retry",
    text: '지금은 "banana"로 인식됐습니다. 입 모양과 강세를 조금 더 크게 말해 보세요.'
  });
});
