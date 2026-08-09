import { buildAliasIndex } from "./alias-index.js";
import { validateAliasPayload } from "./alias-payload-validation.js";
import { createDictionaryRuntimeMetadata } from "./dictionary-runtime-metadata.js";
import { getSearchMatchDetails } from "./search-match-details.js";
import { buildCoverageIndex } from "./coverage-index.js";
import {
  assertCoverageManifestPayload,
  assertDictionaryPayload,
  assertExamplePayload,
  assertLearningExtensionPayload,
  assertSubjectReadingPayload,
  assertSubjectReadingSourceBindings,
  assertWordRelationsPayload,
  assertWordRelationsSourceBindings,
  assertSchoolCorePayload,
  assertSourceRegistryPayload
} from "./dictionary-payload-validation.js";

const RESULT_LIMIT = 60;

export function normalizeEnglish(value) {
  return value
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeKorean(value) {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeDisplayForm(value) {
  return normalizeEnglish(value.replace(/[?!.,]/g, " "));
}

export function getDetailHeading(word) {
  if (!word?.exampleSentence) {
    return "설명";
  }

  const isExpression =
    String(word.category ?? "").endsWith("expressions") || !/^[A-Za-z-]+$/.test(String(word.word ?? ""));

  return isExpression ? "활용 예문" : "예시 문장";
}

function levenshtein(a, b) {
  const rows = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));

  for (let i = 0; i <= a.length; i += 1) {
    rows[i][0] = i;
  }

  for (let j = 0; j <= b.length; j += 1) {
    rows[0][j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + cost
      );
    }
  }

  return rows[a.length][b.length];
}

export function comparePronunciation(targetForms, transcript) {
  const normalizedTranscript = normalizeEnglish(transcript.replace(/[^\w\s'-]/g, " "));
  const normalizedTargets = targetForms.map((value) => normalizeEnglish(value));

  let bestScore = 0;
  let bestTarget = normalizedTargets[0] ?? "";

  for (const target of normalizedTargets) {
    if (!target) {
      continue;
    }

    const distance = levenshtein(target, normalizedTranscript);
    const score = Math.max(
      0,
      Math.round((1 - distance / Math.max(target.length, normalizedTranscript.length || 1)) * 100)
    );

    if (score > bestScore) {
      bestScore = score;
      bestTarget = target;
    }
  }

  if (bestScore >= 92 || normalizedTargets.includes(normalizedTranscript)) {
    return {
      status: "excellent",
      text: `잘했어요. "${transcript}" 발음이 ${bestTarget}와 매우 가깝습니다.`
    };
  }

  if (bestScore >= 72) {
    return {
      status: "good",
      text: `거의 맞았어요. "${transcript}"로 들렸습니다. 한 번 더 또박또박 말해 보세요.`
    };
  }

  return {
    status: "retry",
    text: `지금은 "${transcript}"로 인식됐습니다. 입 모양과 강세를 조금 더 크게 말해 보세요.`
  };
}

function mergeStats(baseStats = {}, extraStats = {}) {
  const merged = { ...baseStats };

  for (const [key, value] of Object.entries(extraStats)) {
    if (typeof value !== "number") {
      continue;
    }

    merged[key] = (merged[key] ?? 0) + value;
  }

  return merged;
}

export function mergeDictionaries(baseDictionary, extraDictionary = null) {
  const hasDictionaryContribution =
    extraDictionary &&
    (extraDictionary.words.length > 0 ||
      Object.keys(extraDictionary.stats ?? {}).length > 0 ||
      (extraDictionary.sources?.length ?? 0) > 0 ||
      extraDictionary.generatedAt !== undefined);

  if (!hasDictionaryContribution) {
    return baseDictionary;
  }

  return {
    generatedAt: extraDictionary.generatedAt ?? baseDictionary.generatedAt,
    sources: [...(baseDictionary.sources ?? []), ...(extraDictionary.sources ?? [])],
    stats: mergeStats(baseDictionary.stats, extraDictionary.stats),
    words: [...baseDictionary.words, ...extraDictionary.words]
  };
}

function mergeSchoolCoreWords(dictionary, coreDictionary) {
  const words = dictionary.words.map((word) => ({ ...word }));
  const byId = new Map(words.map((word) => [word.id, word]));
  const byTerm = new Map(words.map((word) => [normalizeEnglish(word.word), word]));
  for (const coreWord of coreDictionary.words) {
    const existing = byId.get(coreWord.id) ?? byTerm.get(normalizeEnglish(coreWord.word));
    if (existing) {
      Object.assign(existing, {
        schoolCoreLevels: [...new Set([...(existing.schoolCoreLevels ?? []), ...(coreWord.schoolCoreLevels ?? [])])],
        gradeRefs: [...new Set([...(existing.gradeRefs ?? []), ...(coreWord.gradeRefs ?? [])])],
        domain: existing.domain ?? coreWord.domain,
        sourceTier: existing.sourceTier ?? coreWord.sourceTier,
        evidenceClass: [...new Set([...(existing.evidenceClass ?? []), ...(coreWord.evidenceClass ?? [])])],
        sourceRefs: [...new Set([...(existing.sourceRefs ?? []), ...(coreWord.sourceRefs ?? [])])]
      });
      continue;
    }
    const copy = { ...coreWord };
    words.push(copy);
    byId.set(copy.id, copy);
    byTerm.set(normalizeEnglish(copy.word), copy);
  }
  return { ...dictionary, words };
}

function uniqueStrings(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))];
}

export function mergeWordRelations(dictionary, relationPayload) {
  const words = dictionary.words.map((word) => ({
    ...word,
    searchKeywords: {
      english: [...(word.searchKeywords?.english ?? [])],
      korean: [...(word.searchKeywords?.korean ?? [])]
    },
    relationSearchKeywords: {
      english: [...(word.relationSearchKeywords?.english ?? [])],
      korean: [...(word.relationSearchKeywords?.korean ?? [])]
    }
  }));
  const byId = new Map(words.map((word) => [word.id, word]));
  for (const group of relationPayload.groups) {
    const relation = {
      groupId: group.groupId,
      relationType: group.relationType,
      terms: [...group.terms],
      koreanGloss: group.koreanGloss,
      learningNote: group.learningNote,
      exampleSentence: group.exampleSentence
    };
    for (const memberId of group.memberIds) {
      const word = byId.get(memberId);
      if (!word) throw new Error(`Relation ${group.groupId} references unknown runtime word ${memberId}.`);
      word.relationGroups = [...(word.relationGroups ?? []), relation];
      const relationSearchTerms = group.searchTerms ?? group.terms;
      word.relationSearchKeywords.english = uniqueStrings([...word.relationSearchKeywords.english, ...relationSearchTerms]);
      word.relationSearchKeywords.korean = uniqueStrings([...word.relationSearchKeywords.korean, group.koreanGloss]);
    }
  }
  return { ...dictionary, words };
}

export function mergeExampleSentences(dictionary, examplePayload = null) {
  if (!examplePayload || examplePayload.items.length === 0) {
    return dictionary;
  }

  const exampleMap = new Map(examplePayload.items.map((item) => [item.id, item.exampleSentence]));

  return {
    ...dictionary,
    words: dictionary.words.map((word) => ({
      ...word,
      exampleSentence: exampleMap.has(word.id) ? exampleMap.get(word.id) : (word.exampleSentence ?? "")
    }))
  };
}

function reportOptionalError(entry, error, onOptionalError) {
  try {
    onOptionalError?.({ path: entry.path, error });
  } catch {
    // A telemetry callback must not make optional data fatal.
  }
}

async function loadManifestEntry(entry, loadFile, onOptionalError, validatePayload) {
  try {
    const payload = await loadFile(entry.path, { optional: entry.optional ?? false });

    if (payload === null || payload === undefined) {
      throw new Error(`No data returned for ${entry.path}.`);
    }

    return validatePayload(payload, entry.path);
  } catch (error) {
    if (!entry.optional) {
      throw error;
    }

    reportOptionalError(entry, error, onOptionalError);
    return null;
  }
}

function applyOptionalPayload(dictionary, entry, payload, applyPayload, onOptionalError) {
  if (!payload) {
    return dictionary;
  }

  try {
    return applyPayload(dictionary, payload);
  } catch (error) {
    reportOptionalError(entry, error, onOptionalError);
    return dictionary;
  }
}

export async function loadDictionaryData({ files, loadFile, onOptionalError }) {
  const { base, aliases, supplemental, textbookExpressions, textbookWords, learningExtensionWords, subjectReadingWords, wordRelations, schoolCoreWords, sourceRegistry, coverageManifest, exampleSentences } = files;
  const optionalAlias = aliases
    ? loadManifestEntry(aliases, loadFile, onOptionalError, (payload) => payload)
    : Promise.resolve(null);
  const [baseDictionary, aliasPayload, supplementalDictionary, textbookExpressionsDictionary, textbookDictionary, learningExtensionDictionary, subjectReadingDictionary, wordRelationsDictionary, schoolCoreDictionary, registryPayload, coveragePayload, examplePayload] =
    await Promise.all([
      loadManifestEntry(base, loadFile, onOptionalError, assertDictionaryPayload),
      optionalAlias,
      loadManifestEntry(supplemental, loadFile, onOptionalError, assertDictionaryPayload),
      loadManifestEntry(textbookExpressions, loadFile, onOptionalError, assertDictionaryPayload),
      textbookWords
        ? loadManifestEntry(textbookWords, loadFile, onOptionalError, assertDictionaryPayload)
        : Promise.resolve(null),
      learningExtensionWords
        ? loadManifestEntry(learningExtensionWords, loadFile, onOptionalError, assertLearningExtensionPayload)
        : Promise.resolve(null),
      subjectReadingWords
        ? loadManifestEntry(subjectReadingWords, loadFile, onOptionalError, assertSubjectReadingPayload)
        : Promise.resolve(null),
      wordRelations
        ? loadManifestEntry(wordRelations, loadFile, onOptionalError, assertWordRelationsPayload)
        : Promise.resolve(null),
      schoolCoreWords
        ? loadManifestEntry(schoolCoreWords, loadFile, onOptionalError, assertDictionaryPayload)
        : Promise.resolve(null),
      sourceRegistry
        ? loadManifestEntry(sourceRegistry, loadFile, onOptionalError, assertSourceRegistryPayload)
        : Promise.resolve(null),
      coverageManifest
        ? loadManifestEntry(coverageManifest, loadFile, onOptionalError, assertCoverageManifestPayload)
        : Promise.resolve(null),
      loadManifestEntry(exampleSentences, loadFile, onOptionalError, assertExamplePayload)
    ]);

  const dictionaryWithSupplemental = applyOptionalPayload(
    baseDictionary,
    supplemental,
    supplementalDictionary,
    mergeDictionaries,
    onOptionalError
  );
  const dictionaryWithExpressions = applyOptionalPayload(
    dictionaryWithSupplemental,
    textbookExpressions,
    textbookExpressionsDictionary,
    mergeDictionaries,
    onOptionalError
  );
  const dictionaryWithTextbookWords = applyOptionalPayload(
    dictionaryWithExpressions,
    textbookWords,
    textbookDictionary,
    mergeDictionaries,
    onOptionalError
  );
  const dictionaryWithLearningExtension = applyOptionalPayload(
    dictionaryWithTextbookWords,
    learningExtensionWords,
    learningExtensionDictionary,
    mergeDictionaries,
    onOptionalError
  );

  const validSubjectReadingDictionary = (() => {
    if (!subjectReadingDictionary) return null;
    try {
      return assertSubjectReadingSourceBindings(subjectReadingDictionary, registryPayload, subjectReadingWords.path);
    } catch (error) {
      reportOptionalError(subjectReadingWords, error, onOptionalError);
      return null;
    }
  })();
  const dictionaryWithSubjectReading = applyOptionalPayload(
    dictionaryWithLearningExtension,
    subjectReadingWords,
    validSubjectReadingDictionary,
    mergeDictionaries,
    onOptionalError
  );
  let validSchoolCoreDictionary = null;
  if (schoolCoreDictionary) {
    try {
      validSchoolCoreDictionary = assertSchoolCorePayload(schoolCoreDictionary, schoolCoreWords.path);
    } catch (error) {
      reportOptionalError(schoolCoreWords, error, onOptionalError);
    }
  }
  const dictionaryWithSchoolCore = applyOptionalPayload(
    dictionaryWithSubjectReading,
    schoolCoreWords,
    validSchoolCoreDictionary,
    mergeSchoolCoreWords,
    onOptionalError
  );

  const validWordRelationsDictionary = (() => {
    if (!wordRelationsDictionary) return null;
    try {
      return assertWordRelationsSourceBindings(wordRelationsDictionary, registryPayload, wordRelations.path);
    } catch (error) {
      reportOptionalError(wordRelations, error, onOptionalError);
      return null;
    }
  })();

  const dictionaryWithWordRelations = applyOptionalPayload(
    dictionaryWithSchoolCore,
    wordRelations,
    validWordRelationsDictionary,
    mergeWordRelations,
    onOptionalError
  );

  const dictionary = applyOptionalPayload(
    dictionaryWithWordRelations,
    exampleSentences,
    examplePayload,
    mergeExampleSentences,
    onOptionalError
  );
  const metadata = createDictionaryRuntimeMetadata();

  if (textbookDictionary) {
    metadata.textbookStatus = textbookDictionary.availability === "unavailable" ? "unavailable" : "ready";
    metadata.textbookCount = textbookDictionary.words.length;
  }
  if (learningExtensionDictionary) {
    metadata.learningExtensionStatus = "ready";
    metadata.learningExtensionCount = learningExtensionDictionary.words.length;
    metadata.learningExtensionMetadata = { total: learningExtensionDictionary.words.length };
  }
  if (validSubjectReadingDictionary) {
    metadata.subjectReadingStatus = "ready";
    metadata.subjectReadingCount = validSubjectReadingDictionary.words.length;
    metadata.subjectReadingMetadata = {
      total: validSubjectReadingDictionary.words.length,
      science: validSubjectReadingDictionary.stats?.science ?? 0,
      society: validSubjectReadingDictionary.stats?.society ?? 0,
      math: validSubjectReadingDictionary.stats?.math ?? 0,
      arts: validSubjectReadingDictionary.stats?.arts ?? 0,
      digital: validSubjectReadingDictionary.stats?.digital ?? 0
    };
  }
  if (validWordRelationsDictionary) {
    metadata.wordRelationsStatus = "ready";
    metadata.wordRelationsCount = validWordRelationsDictionary.groups.length;
    metadata.wordRelationsMetadata = {
      total: validWordRelationsDictionary.groups.length,
      idiom: validWordRelationsDictionary.stats?.idiom ?? 0,
      collocation: validWordRelationsDictionary.stats?.collocation ?? 0,
      derivative: validWordRelationsDictionary.stats?.derivative ?? 0,
      synonym: validWordRelationsDictionary.stats?.synonym ?? 0
    };
  }
  if (coveragePayload) {
    const hasVerifiedScope = coveragePayload.scopes.some((scope) => scope?.status === "verified");
    const isExplicitlyUnavailable = coveragePayload.scopes.length > 0 &&
      coveragePayload.scopes.every((scope) => scope?.status === "unavailable");

    if (isExplicitlyUnavailable && !hasVerifiedScope) {
      metadata.coverageMetadata = coveragePayload;
    } else {
      try {
        const coverageIndex = buildCoverageIndex({ manifest: coveragePayload, registry: registryPayload, words: dictionary.words });
        if (!coverageIndex.valid) throw new Error(`Invalid coverage index: ${coverageIndex.errors.join("; ")}`);
        metadata.coverageStatus = "ready";
        metadata.coverageMetadata = coveragePayload;
        metadata.coverageIndex = coverageIndex;
      } catch (error) {
        reportOptionalError(coverageManifest, error, onOptionalError);
      }
    }
  }
  if (validSchoolCoreDictionary) {
    metadata.schoolCoreStatus = "ready";
    metadata.schoolCoreCount = validSchoolCoreDictionary.words.length;
    metadata.schoolCoreElementaryCount = validSchoolCoreDictionary.words.filter((word) => word.schoolCoreLevels?.includes("elementary")).length;
    metadata.schoolCoreMiddleCount = validSchoolCoreDictionary.words.filter((word) => word.schoolCoreLevels?.includes("middle")).length;
    metadata.schoolCoreMetadata = {
      total: metadata.schoolCoreCount,
      elementary: metadata.schoolCoreElementaryCount,
      middle: metadata.schoolCoreMiddleCount
    };
  }

  if (aliasPayload) {
    try {
      const validation = validateAliasPayload(aliasPayload, {
        words: baseDictionary.words,
        allowRuntimeCollisions: true
      });
      if (validation.errors.length > 0) {
        throw new Error(`Invalid alias payload: ${validation.errors.join("; ")}`);
      }
      const aliasIndex = buildAliasIndex(aliasPayload, { words: baseDictionary.words });
      metadata.aliasStatus = "ready";
      metadata.aliasCount = aliasIndex.byAlias.size;
      metadata.aliasIndex = aliasIndex;
    } catch (error) {
      reportOptionalError(aliases, error, onOptionalError);
    }
  }

  return { dictionary, metadata };
}

export function scoreMatch(word, englishQuery, koreanQuery) {
  if (!englishQuery && !koreanQuery) {
    return 0;
  }

  return getSearchMatchDetails(word, englishQuery, koreanQuery)?.score ?? 0;
}

export function searchWords({ words, rawQuery, category, aliasIndex, offset = 0, limit = RESULT_LIMIT }) {
  const englishQuery = normalizeEnglish(rawQuery.trim());
  const koreanQuery = normalizeKorean(rawQuery.trim());

  let visibleWords = words;

  if (category !== "all") {
    visibleWords = visibleWords.filter((word) =>
      word.category === category ||
      (category === "elementary" && word.schoolCoreLevels?.includes("elementary")) ||
      (category === "middle" && word.schoolCoreLevels?.includes("middle"))
    );
  }

  if (!rawQuery.trim()) {
    const rankedWords = [...visibleWords].sort((left, right) => left.id - right.id);

    const result = {
      items: rankedWords.slice(offset, offset + limit),
      matchDetails: rankedWords.slice(offset, offset + limit).map((word) => ({
        canonicalId: word.id,
        matchedTerm: "",
        source: "browse",
        relation: null,
        score: 0
      })),
      total: rankedWords.length,
      shown: Math.min(offset + limit, rankedWords.length),
      hasMore: offset + limit < rankedWords.length
    };
    return result;
  }

  const rankedMatches = visibleWords
    .map((word) => ({
      word,
      match: getSearchMatchDetails(word, englishQuery, koreanQuery, aliasIndex)
    }))
    .filter((item) => item.match)
    .sort((left, right) => right.match.score - left.match.score || left.word.id - right.word.id);
  const page = rankedMatches.slice(offset, offset + limit);

  const result = {
    items: page.map((item) => item.word),
    matchDetails: page.map((item) => item.match),
    total: rankedMatches.length,
    shown: Math.min(offset + limit, rankedMatches.length),
    hasMore: offset + limit < rankedMatches.length
  };
  return result;
}

export function filterWords({ words, rawQuery, category, limit = RESULT_LIMIT }) {
  return searchWords({ words, rawQuery, category, offset: 0, limit }).items;
}
