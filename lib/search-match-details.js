import { normalizeAlias } from "./alias-index.js";

export const SEARCH_MATCH_SCORES = {
  canonical: 700,
  form: 600,
  alias: 500,
  korean: 460,
  prefix: 320,
  contains: 180
};

function detail(canonicalId, matchedTerm, source, score, relation = null) {
  return { canonicalId, matchedTerm, source, relation, score };
}

export function getSearchMatchDetails(word, englishQuery, koreanQuery, aliasIndex) {
  const canonical = normalizeAlias(word.word);
  const forms = (word.forms ?? []).map(normalizeAlias);
  const englishKeywords = (word.searchKeywords?.english ?? []).map(normalizeAlias);
  const koreanKeywords = word.searchKeywords?.korean ?? [];

  if (canonical === englishQuery) {
    return detail(word.id, word.word, "canonical", SEARCH_MATCH_SCORES.canonical);
  }

  if (forms.includes(englishQuery) || englishKeywords.includes(englishQuery)) {
    return detail(word.id, englishQuery, "form", SEARCH_MATCH_SCORES.form);
  }

  const alias = aliasIndex?.byAlias?.get(englishQuery);
  if (alias === word.id) {
    const metadata = aliasIndex.metadataByAlias.get(englishQuery);
    return detail(word.id, metadata.matchedTerm, "alias", SEARCH_MATCH_SCORES.alias, metadata.relation);
  }

  if (koreanKeywords.some((value) => value === koreanQuery)) {
    return detail(word.id, koreanQuery, "korean", SEARCH_MATCH_SCORES.korean);
  }

  if (englishKeywords.some((value) => value.startsWith(englishQuery))) {
    return detail(word.id, englishQuery, "prefix", SEARCH_MATCH_SCORES.prefix);
  }

  if (koreanKeywords.some((value) => value.startsWith(koreanQuery))) {
    return detail(word.id, koreanQuery, "prefix", 300);
  }

  if (englishKeywords.some((value) => value.includes(englishQuery))) {
    return detail(word.id, englishQuery, "contains", SEARCH_MATCH_SCORES.contains);
  }

  if (koreanKeywords.some((value) => value.includes(koreanQuery))) {
    return detail(word.id, koreanQuery, "contains", 160);
  }

  return null;
}
