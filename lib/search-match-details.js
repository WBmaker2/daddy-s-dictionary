import { normalizeAlias } from "./alias-index.js";

export const SEARCH_MATCH_SCORES = {
  canonical: 700,
  form: 600,
  relation: 580,
  alias: 500,
  korean: 460,
  prefix: 320,
  contains: 180
};

function detail(canonicalId, matchedTerm, source, score, relation = null) {
  return { canonicalId, matchedTerm, source, relation, score };
}

function findAliasMatch(aliasIndex, canonicalId, query, matcher) {
  let best = null;
  for (const { alias, metadata } of aliasIndex?.aliasesByCanonicalId?.get(canonicalId) ?? []) {
    if (!matcher(alias, query)) {
      continue;
    }

    if (!best || alias.length < best.alias.length || (alias.length === best.alias.length && alias < best.alias)) {
      best = { alias, metadata };
    }
  }
  return best;
}

export function getSearchMatchDetails(word, englishQuery, koreanQuery, aliasIndex) {
  const canonical = normalizeAlias(word.word);
  const forms = (word.forms ?? []).map(normalizeAlias);
  const englishKeywords = (word.searchKeywords?.english ?? []).map(normalizeAlias);
  const koreanKeywords = word.searchKeywords?.korean ?? [];
  const relationEnglishKeywords = (word.relationSearchKeywords?.english ?? []).map(normalizeAlias);
  const relationKoreanKeywords = word.relationSearchKeywords?.korean ?? [];
  const allowEnglishRelationPartials = englishQuery.length >= 4 || englishQuery.includes(" ");
  const allowKoreanRelationPartials = koreanQuery.length >= 2;

  if (canonical === englishQuery) {
    return detail(word.id, word.word, "canonical", SEARCH_MATCH_SCORES.canonical);
  }

  const alias = aliasIndex?.byAlias?.get(englishQuery);
  if (alias === word.id) {
    const metadata = aliasIndex.metadataByAlias.get(englishQuery);
    return detail(word.id, metadata.matchedTerm, "alias", SEARCH_MATCH_SCORES.alias, metadata.relation);
  }

  if (forms.includes(englishQuery) || englishKeywords.includes(englishQuery)) {
    return detail(word.id, englishQuery, "form", SEARCH_MATCH_SCORES.form);
  }

  if (relationEnglishKeywords.includes(englishQuery)) {
    return detail(word.id, englishQuery, "relation", SEARCH_MATCH_SCORES.relation);
  }

  if (koreanKeywords.some((value) => value === koreanQuery)) {
    return detail(word.id, koreanQuery, "korean", SEARCH_MATCH_SCORES.korean);
  }

  if (relationKoreanKeywords.some((value) => value === koreanQuery)) {
    return detail(word.id, koreanQuery, "relation", SEARCH_MATCH_SCORES.korean);
  }

  const aliasPrefix = findAliasMatch(aliasIndex, word.id, englishQuery, (alias, query) => alias.startsWith(query));
  if (aliasPrefix) {
    return detail(word.id, aliasPrefix.metadata.matchedTerm, "alias", SEARCH_MATCH_SCORES.prefix, aliasPrefix.metadata.relation);
  }

  if (englishKeywords.some((value) => value.startsWith(englishQuery))) {
    return detail(word.id, englishQuery, "prefix", SEARCH_MATCH_SCORES.prefix);
  }

  if (allowEnglishRelationPartials && relationEnglishKeywords.some((value) => value.startsWith(englishQuery))) {
    return detail(word.id, englishQuery, "relation", SEARCH_MATCH_SCORES.prefix);
  }

  if (koreanKeywords.some((value) => value.startsWith(koreanQuery))) {
    return detail(word.id, koreanQuery, "prefix", 300);
  }

  if (allowKoreanRelationPartials && relationKoreanKeywords.some((value) => value.startsWith(koreanQuery))) {
    return detail(word.id, koreanQuery, "relation", 300);
  }

  const aliasContains = findAliasMatch(aliasIndex, word.id, englishQuery, (alias, query) => alias.includes(query));
  if (aliasContains) {
    return detail(word.id, aliasContains.metadata.matchedTerm, "alias", SEARCH_MATCH_SCORES.contains, aliasContains.metadata.relation);
  }

  if (englishKeywords.some((value) => value.includes(englishQuery))) {
    return detail(word.id, englishQuery, "contains", SEARCH_MATCH_SCORES.contains);
  }

  if (allowEnglishRelationPartials && relationEnglishKeywords.some((value) => value.includes(englishQuery))) {
    return detail(word.id, englishQuery, "relation", SEARCH_MATCH_SCORES.contains);
  }

  if (koreanKeywords.some((value) => value.includes(koreanQuery))) {
    return detail(word.id, koreanQuery, "contains", 160);
  }

  if (allowKoreanRelationPartials && relationKoreanKeywords.some((value) => value.includes(koreanQuery))) {
    return detail(word.id, koreanQuery, "relation", 160);
  }

  return null;
}
