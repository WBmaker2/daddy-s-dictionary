import {
  COMMON_ADVERBS,
  EXPRESSION_COMPLETIONS,
  FUNCTION_WORD_EXAMPLES,
  POS_HEADER,
  POS_OVERRIDES,
  SIMPLE_WORD
} from "./example-sentence-catalog.mjs";

export function normalizeEnglish(value) {
  return String(value)
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseWordbookEntries(text) {
  const cleanedText = text.replace(/\r/g, "");
  const regex =
    /^([A-Za-z][A-Za-z0-9 ./'-]*?)\s+\[([^\]]+)\]\s*:\s*([\s\S]*?)(?=^[A-Za-z][A-Za-z0-9 ./'-]*?\s+\[[^\]]+\]\s*:|\Z)/gm;
  const index = new Map();

  for (const match of cleanedText.matchAll(regex)) {
    const word = match[1].trim();
    const body = match[3].replace(/\s+/g, " ").trim();
    const glossChunk = body.split("•")[0].trim();
    const headerMatch = glossChunk.match(POS_HEADER);
    const posList = headerMatch ? headerMatch[0].trim().split(/\s*,\s*|\s+/).filter(Boolean) : [];
    const glossText = headerMatch ? glossChunk.slice(headerMatch[0].length).trim() : glossChunk;

    index.set(normalizeEnglish(word), { posList, glossText });
  }

  return index;
}

export function isExpressionEntry(entry) {
  return entry.category.endsWith("expressions") || !SIMPLE_WORD.test(entry.word);
}

function isAdjectiveGloss(gloss) {
  return /(한|적인|로운|스러운|있는|없는|같은|다운)$/.test(gloss);
}

function isVerbGloss(gloss) {
  return /다$/.test(gloss) && !isAdjectiveGloss(gloss);
}

function isPrepositionGloss(gloss) {
  return /^~/.test(gloss) || /(에|에서|으로|보다|처럼|동안|까지|부터)$/.test(gloss);
}

function isAdverbGloss(gloss, word) {
  return COMMON_ADVERBS.has(normalizeEnglish(word)) || /(게|히|도록|쯤)$/.test(gloss);
}

export function inferPos(entry, wordbookIndex) {
  const info = wordbookIndex.get(normalizeEnglish(entry.word));
  const firstGloss = entry.koreanGlosses?.[0] ?? "";
  const posList = info?.posList ?? [];
  const normalizedWord = normalizeEnglish(entry.word);

  if (POS_OVERRIDES[normalizedWord]) return POS_OVERRIDES[normalizedWord];
  if (FUNCTION_WORD_EXAMPLES[normalizedWord]) return "function";
  if (isAdjectiveGloss(firstGloss)) return "adj";
  if (isAdverbGloss(firstGloss, entry.word)) return "adv";
  if (isPrepositionGloss(firstGloss)) return "function";
  if (isVerbGloss(firstGloss)) return "v";
  if (posList.includes("n") && posList.length === 1) return "n";
  if (posList.includes("adj") && posList.length === 1) return "adj";
  if (posList.includes("adv") && posList.length === 1) return "adv";
  if (posList.includes("v") && posList.length === 1) return "v";
  if (posList.some((pos) => ["prep", "conj", "pron", "det", "num", "aux", "art", "int"].includes(pos))) {
    return "function";
  }
  return "n";
}

export function isStateLikeVerb(entry) {
  const firstGloss = entry.koreanGlosses?.[0] ?? "";
  return /(많다|풍부하다|없다|있다|같다|늘다|줄다|남다)/.test(firstGloss);
}

export function pickLevel(category) {
  if (category === "elementary") return "elementary";
  if (category === "middle") return "middle";
  return "high";
}

export function firstGloss(entry) {
  return entry.koreanGlosses?.[0] ?? "";
}

export function buildFallbackSentence(entry, templates) {
  return templates[entry.id % templates.length].replace("{word}", entry.word);
}

export function buildExpressionSentence(entry) {
  if (EXPRESSION_COMPLETIONS[entry.word]) return EXPRESSION_COMPLETIONS[entry.word];
  if (/\.\.\.|…/.test(entry.word)) {
    throw new Error(`Missing completion for expression placeholder: ${entry.word}`);
  }
  const ending = /[.!?]$/.test(entry.word) ? "" : ".";
  return `During class, a student said, “${entry.word}${ending}”`;
}

export function chooseArticle(word) {
  const normalized = normalizeEnglish(word);
  return /^(a|e|i|o|u)/.test(normalized) && !/^(one|uni|use|user|euro)/.test(normalized) ? "an" : "a";
}

export function isAbstractNounGloss(gloss) {
  return /(주의|관심|합의|방법|접근법|방식|원인|요인|이유|기회|문제|결과|영향|효과|정보|계획|관계|변화|상태|가치|역할|소식|사실|과정|의견|질문|대답|경험|규칙|실수|목표|부분|분야|이익|손해|차이|위험|균형|주제|증거|자료|연구|지식|접속|접근|입장|공기|농업|생물학|미술|아름다움|습득|남용|원조|지원|의제|전진|발전|진전|모험|조언|나이|산$)/.test(gloss);
}
