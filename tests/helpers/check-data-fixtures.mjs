import fs from "node:fs";
import path from "node:path";

export function createWord(overrides = {}) {
  const id = overrides.id ?? 1;
  const word = overrides.word ?? `word-${id}`;
  return {
    id, word, forms: overrides.forms ?? [word], category: overrides.category ?? "elementary",
    categoryLabel: overrides.categoryLabel ?? "Elementary", categoryDescription: overrides.categoryDescription ?? "Elementary words",
    pronunciationIpa: overrides.pronunciationIpa ?? "", koreanGlosses: overrides.koreanGlosses ?? ["뜻"],
    koreanDefinitions: overrides.koreanDefinitions ?? ["뜻"], englishHints: overrides.englishHints ?? [],
    matchedDictionaryForms: overrides.matchedDictionaryForms ?? [],
    searchKeywords: overrides.searchKeywords ?? { english: [word.toLowerCase()], korean: ["뜻"] },
    ...(Object.hasOwn(overrides, "speakText") ? { speakText: overrides.speakText } : {})
  };
}
export function createDictionary(words, stats) { return { stats, words }; }
export function createExamplePayload(items, stats) { return { stats, items }; }
export function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2));
}
