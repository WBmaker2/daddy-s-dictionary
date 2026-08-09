import { buildAliasIndex } from "./alias-index.js";
import { validateAliasPayload } from "./alias-payload-validation.js";
import { createDictionaryRuntimeMetadata } from "./dictionary-runtime-metadata.js";
import { getSearchMatchDetails } from "./search-match-details.js";
import { buildCoverageIndex } from "./coverage-index.js";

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
  const byTerm = new Map(words.map((word) => [normalizeEnglish(word.word), word]));
  for (const coreWord of coreDictionary.words) {
    const existing = byTerm.get(normalizeEnglish(coreWord.word));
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
    byTerm.set(normalizeEnglish(copy.word), copy);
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
      exampleSentence: exampleMap.get(word.id) ?? ""
    }))
  };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function hasRuntimeWordShape(word) {
  return (
    isRecord(word) &&
    Number.isInteger(word.id) &&
    word.id > 0 &&
    typeof word.word === "string" &&
    word.word.trim().length > 0 &&
    isStringArray(word.forms) &&
    word.forms.length > 0 &&
    typeof word.category === "string" &&
    word.category.trim().length > 0 &&
    typeof word.categoryLabel === "string" &&
    word.categoryLabel.trim().length > 0 &&
    typeof word.pronunciationIpa === "string" &&
    isStringArray(word.koreanGlosses) &&
    isStringArray(word.koreanDefinitions) &&
    isRecord(word.searchKeywords) &&
    isStringArray(word.searchKeywords.english) &&
    isStringArray(word.searchKeywords.korean) &&
    (!Object.hasOwn(word, "speakText") || typeof word.speakText === "string")
  );
}

function assertDictionaryPayload(payload, path) {
  if (
    !isRecord(payload) ||
    !isRecord(payload.stats) ||
    !Array.isArray(payload.words) ||
    (payload.sources !== undefined && !Array.isArray(payload.sources)) ||
    !payload.words.every(hasRuntimeWordShape)
  ) {
    throw new Error(`Invalid dictionary payload at ${path}.`);
  }

  return payload;
}

function assertExamplePayload(payload, path) {
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !payload.items.every(
      (item) =>
        isRecord(item) &&
        Number.isInteger(item.id) &&
        item.id > 0 &&
        typeof item.exampleSentence === "string"
    )
  ) {
    throw new Error(`Invalid example payload at ${path}.`);
  }

  return payload;
}

function assertCoverageManifestPayload(payload, path) {
  if (!isRecord(payload) || !Array.isArray(payload.scopes)) {
    throw new Error(`Invalid coverage manifest at ${path}.`);
  }
  return payload;
}

function assertSourceRegistryPayload(payload, path) {
  if (!isRecord(payload) || !Array.isArray(payload.sources) || !Array.isArray(payload.artifacts)) {
    throw new Error(`Invalid source registry at ${path}.`);
  }
  return payload;
}

const SCHOOL_CORE_DOMAINS = new Set([
  "calendar", "classroom", "family", "daily-life", "action", "state", "place", "transport", "number", "color", "weather"
]);
const SCHOOL_LEVELS = new Set(["elementary", "middle"]);
const SCHOOL_GRADES = new Set(["3", "4", "5", "6", "7", "8", "9"]);

function assertSchoolCorePayload(payload, path) {
  if (!isRecord(payload) || payload.schemaVersion !== 1 || payload.policyVersion !== "school-core-v1" || !isRecord(payload.stats) || !Array.isArray(payload.words)) {
    throw new Error(`Invalid school-core payload at ${path}.`);
  }
  for (const [index, word] of payload.words.entries()) {
    if (!hasRuntimeWordShape(word) || !Array.isArray(word.schoolCoreLevels) || word.schoolCoreLevels.length === 0 || word.schoolCoreLevels.some((level) => !SCHOOL_LEVELS.has(level))) {
      throw new Error(`Invalid school-core word #${index + 1} at ${path}.`);
    }
    if (!Array.isArray(word.gradeRefs) || word.gradeRefs.length === 0 || word.gradeRefs.some((grade) => !SCHOOL_GRADES.has(grade))) {
      throw new Error(`Invalid school-core gradeRefs at ${path}.`);
    }
    if (typeof word.domain !== "string" || !SCHOOL_CORE_DOMAINS.has(word.domain)) {
      throw new Error(`Invalid school-core domain at ${path}.`);
    }
    if (!Array.isArray(word.sourceRefs) || word.sourceRefs.length === 0 || word.sourceRefs.some((ref) => typeof ref !== "string" || !ref.trim())) {
      throw new Error(`Invalid school-core sourceRefs at ${path}.`);
    }
    for (const contentType of ["meaning", "pronunciation", "example"]) {
      const refs = word.contentSourceRefs?.[contentType];
      if (!Array.isArray(refs) || refs.length === 0 || refs.some((ref) => typeof ref !== "string" || !ref.trim())) {
        throw new Error(`Invalid school-core contentSourceRefs.${contentType} at ${path}.`);
      }
    }
  }
  const elementary = payload.words.filter((word) => word.schoolCoreLevels.includes("elementary")).length;
  const middle = payload.words.filter((word) => word.schoolCoreLevels.includes("middle")).length;
  if (payload.stats.total !== payload.words.length || payload.stats.elementary !== elementary || payload.stats.middle !== middle) {
    throw new Error(`Invalid school-core stats at ${path}.`);
  }
  return payload;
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
  const { base, aliases, supplemental, textbookExpressions, textbookWords, schoolCoreWords, sourceRegistry, coverageManifest, exampleSentences } = files;
  const optionalAlias = aliases
    ? loadManifestEntry(aliases, loadFile, onOptionalError, (payload) => payload)
    : Promise.resolve(null);
  const [baseDictionary, aliasPayload, supplementalDictionary, textbookExpressionsDictionary, textbookDictionary, schoolCoreDictionary, registryPayload, coveragePayload, examplePayload] =
    await Promise.all([
      loadManifestEntry(base, loadFile, onOptionalError, assertDictionaryPayload),
      optionalAlias,
      loadManifestEntry(supplemental, loadFile, onOptionalError, assertDictionaryPayload),
      loadManifestEntry(textbookExpressions, loadFile, onOptionalError, assertDictionaryPayload),
      textbookWords
        ? loadManifestEntry(textbookWords, loadFile, onOptionalError, assertDictionaryPayload)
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

  let validSchoolCoreDictionary = null;
  if (schoolCoreDictionary) {
    try {
      validSchoolCoreDictionary = assertSchoolCorePayload(schoolCoreDictionary, schoolCoreWords.path);
    } catch (error) {
      reportOptionalError(schoolCoreWords, error, onOptionalError);
    }
  }
  const dictionaryWithSchoolCore = applyOptionalPayload(
    dictionaryWithTextbookWords,
    schoolCoreWords,
    validSchoolCoreDictionary,
    mergeSchoolCoreWords,
    onOptionalError
  );

  const dictionary = applyOptionalPayload(
    dictionaryWithSchoolCore,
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
  if (coveragePayload) {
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
