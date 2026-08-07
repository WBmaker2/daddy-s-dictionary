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

function findAliasMatch(aliasIndex, canonicalId, query, matcher) {
  let best = null;
  for (const [alias, targetId] of aliasIndex?.byAlias ?? []) {
    if (targetId !== canonicalId || !matcher(alias, query)) {
      continue;
    }

    if (!best || alias.length < best.alias.length || (alias.length === best.alias.length && alias < best.alias)) {
      best = { alias, metadata: aliasIndex.metadataByAlias.get(alias) };
    }
  }
  return best;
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

  const aliasPrefix = findAliasMatch(aliasIndex, word.id, englishQuery, (alias, query) => alias.startsWith(query));
  if (aliasPrefix) {
    return detail(word.id, aliasPrefix.metadata.matchedTerm, "alias", SEARCH_MATCH_SCORES.prefix, aliasPrefix.metadata.relation);
  }

  if (englishKeywords.some((value) => value.startsWith(englishQuery))) {
    return detail(word.id, englishQuery, "prefix", SEARCH_MATCH_SCORES.prefix);
  }

  if (koreanKeywords.some((value) => value.startsWith(koreanQuery))) {
    return detail(word.id, koreanQuery, "prefix", 300);
  }

  const aliasContains = findAliasMatch(aliasIndex, word.id, englishQuery, (alias, query) => alias.includes(query));
  if (aliasContains) {
    return detail(word.id, aliasContains.metadata.matchedTerm, "alias", SEARCH_MATCH_SCORES.contains, aliasContains.metadata.relation);
  }

  if (englishKeywords.some((value) => value.includes(englishQuery))) {
    return detail(word.id, englishQuery, "contains", SEARCH_MATCH_SCORES.contains);
  }

  if (koreanKeywords.some((value) => value.includes(koreanQuery))) {
    return detail(word.id, koreanQuery, "contains", 160);
  }

  return null;
}
