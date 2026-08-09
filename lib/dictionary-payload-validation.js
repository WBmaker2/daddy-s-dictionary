const SCHOOL_CORE_DOMAINS = new Set([
  "calendar", "classroom", "family", "daily-life", "action", "state", "place", "transport", "number", "color", "weather"
]);
const SCHOOL_LEVELS = new Set(["elementary", "middle"]);
const SCHOOL_GRADES = new Set(["3", "4", "5", "6", "7", "8", "9"]);
const SUBJECT_READING_DOMAINS = new Set(["science", "society", "math", "arts", "digital"]);
const SUBJECT_READING_BANDS = new Set(["기초 독해", "중급 독해", "심화 독해"]);
const WORD_RELATION_TYPES = new Set(["idiom", "collocation", "derivative", "synonym"]);

export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function buildSourceIndex(registry, path) {
  if (!isRecord(registry) || !Array.isArray(registry.sources)) {
    throw new Error(`Invalid source registry for ${path}.`);
  }

  const sourceById = new Map();
  for (const source of registry.sources) {
    if (!isRecord(source) || typeof source.id !== "string" || !source.id.trim()) {
      throw new Error(`Invalid source registry entry for ${path}.`);
    }
    sourceById.set(source.id, source);
  }
  return sourceById;
}

function assertApprovedSourceRefs(refs, sourceById, declaredSources, approvedFor, label) {
  if (!isStringArray(refs) || refs.length === 0) {
    throw new Error(`${label} must be a non-empty source reference array.`);
  }

  for (const sourceId of refs) {
    const source = sourceById.get(sourceId);
    if (!source || source.licenseStatus !== "verified" || !source.approvedFor?.includes(approvedFor)) {
      throw new Error(`${label} references a source not approved for ${approvedFor}: ${sourceId}.`);
    }
    if (!declaredSources.has(sourceId)) {
      throw new Error(`${label} references an undeclared payload source: ${sourceId}.`);
    }
  }
}

export function assertSubjectReadingSourceBindings(payload, registry, path) {
  const sourceById = buildSourceIndex(registry, path);
  if (!isStringArray(payload.sources) || payload.sources.length === 0) {
    throw new Error(`Invalid subject-reading sources at ${path}.`);
  }
  const declaredSources = new Set(payload.sources);

  for (const [index, word] of payload.words.entries()) {
    const label = `subject-reading word #${index + 1}`;
    assertApprovedSourceRefs(word.candidateSourceRefs, sourceById, declaredSources, "candidate", `${label}.candidateSourceRefs`);
    for (const field of ["meaning", "pronunciation", "example", "metadata"]) {
      assertApprovedSourceRefs(word.contentSourceRefs[field], sourceById, declaredSources, field, `${label}.contentSourceRefs.${field}`);
    }
  }
  return payload;
}

export function assertWordRelationsSourceBindings(payload, registry, path) {
  const sourceById = buildSourceIndex(registry, path);
  if (!isStringArray(payload.sources) || payload.sources.length === 0) {
    throw new Error(`Invalid word-relations sources at ${path}.`);
  }
  const declaredSources = new Set(payload.sources);

  for (const [index, group] of payload.groups.entries()) {
    const label = `word-relations group #${index + 1}`;
    assertApprovedSourceRefs(group.sourceRefs, sourceById, declaredSources, "relation", `${label}.sourceRefs`);
    for (const field of ["meaning", "example", "metadata"]) {
      assertApprovedSourceRefs(group.contentSourceRefs[field], sourceById, declaredSources, field, `${label}.contentSourceRefs.${field}`);
    }
  }
  return payload;
}

export function hasRuntimeWordShape(word) {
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

export function assertDictionaryPayload(payload, path) {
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

export function assertExamplePayload(payload, path) {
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

export function assertCoverageManifestPayload(payload, path) {
  if (!isRecord(payload) || !Array.isArray(payload.scopes)) {
    throw new Error(`Invalid coverage manifest at ${path}.`);
  }
  return payload;
}

export function assertSourceRegistryPayload(payload, path) {
  if (!isRecord(payload) || !Array.isArray(payload.sources) || !Array.isArray(payload.artifacts)) {
    throw new Error(`Invalid source registry at ${path}.`);
  }
  return payload;
}

export function assertSchoolCorePayload(payload, path) {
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

export function assertLearningExtensionPayload(payload, path) {
  if (
    !isRecord(payload) ||
    payload.schemaVersion !== 1 ||
    payload.dataset !== "learning-extension" ||
    payload.policyVersion !== "learning-extension-v1" ||
    !isRecord(payload.stats) ||
    !Array.isArray(payload.words) ||
    !payload.words.every(hasRuntimeWordShape)
  ) {
    throw new Error(`Invalid learning-extension payload at ${path}.`);
  }
  for (const [index, word] of payload.words.entries()) {
    if (
      word.category !== "learning-extension" ||
      word.learningExtension !== true ||
      typeof word.learningExtensionStatus !== "string" ||
      typeof word.learningBand !== "string" ||
      !isStringArray(word.learningDomains) ||
      word.learningDomains.length === 0 ||
      !isStringArray(word.candidateSourceRefs) ||
      word.candidateSourceRefs.length === 0 ||
      !isRecord(word.contentSourceRefs) ||
      !["meaning", "pronunciation", "example"].every((field) => isStringArray(word.contentSourceRefs[field]) && word.contentSourceRefs[field].length > 0) ||
      typeof word.exampleSentence !== "string" ||
      word.exampleSentence.trim().length === 0
    ) {
      throw new Error(`Invalid learning-extension word #${index + 1} at ${path}.`);
    }
  }
  const categoryCount = payload.words.filter((word) => word.category === "learning-extension").length;
  if (payload.stats.total !== payload.words.length || payload.stats["learning-extension"] !== categoryCount) {
    throw new Error(`Invalid learning-extension stats at ${path}.`);
  }
  return payload;
}

export function assertSubjectReadingPayload(payload, path) {
  if (
    !isRecord(payload) ||
    payload.schemaVersion !== 1 ||
    payload.dataset !== "subject-reading" ||
    payload.policyVersion !== "subject-reading-v1" ||
    !isRecord(payload.stats) ||
    !Array.isArray(payload.words) ||
    !payload.words.every(hasRuntimeWordShape)
  ) {
    throw new Error(`Invalid subject-reading payload at ${path}.`);
  }

  for (const [index, word] of payload.words.entries()) {
    if (
      word.category !== "subject-reading" ||
      word.subjectReading !== true ||
      typeof word.subjectDomain !== "string" ||
      !SUBJECT_READING_DOMAINS.has(word.subjectDomain) ||
      typeof word.readingBand !== "string" ||
      !SUBJECT_READING_BANDS.has(word.readingBand) ||
      !isStringArray(word.candidateSourceRefs) ||
      word.candidateSourceRefs.length === 0 ||
      !isRecord(word.contentSourceRefs) ||
      !["meaning", "pronunciation", "example", "metadata"].every(
        (field) => isStringArray(word.contentSourceRefs[field]) && word.contentSourceRefs[field].length > 0
      ) ||
      typeof word.exampleSentence !== "string" ||
      word.exampleSentence.trim().length === 0
    ) {
      throw new Error(`Invalid subject-reading word #${index + 1} at ${path}.`);
    }
  }

  const counts = Object.fromEntries([...SUBJECT_READING_DOMAINS].map((domain) => [domain, 0]));
  for (const word of payload.words) counts[word.subjectDomain] += 1;
  if (payload.stats.total !== payload.words.length || payload.stats["subject-reading"] !== payload.words.length) {
    throw new Error(`Invalid subject-reading total stats at ${path}.`);
  }
  for (const domain of SUBJECT_READING_DOMAINS) {
    if (payload.stats[domain] !== counts[domain]) throw new Error(`Invalid subject-reading ${domain} stats at ${path}.`);
  }
  return payload;
}

export function assertWordRelationsPayload(payload, path) {
  if (
    !isRecord(payload) ||
    payload.schemaVersion !== 1 ||
    payload.dataset !== "word-relations" ||
    payload.policyVersion !== "word-relations-v1" ||
    !isRecord(payload.stats) ||
    !Array.isArray(payload.groups)
  ) {
    throw new Error(`Invalid word-relations payload at ${path}.`);
  }
  for (const [index, group] of payload.groups.entries()) {
    if (
      !isRecord(group) ||
      typeof group.groupId !== "string" ||
      !WORD_RELATION_TYPES.has(group.relationType) ||
      !Array.isArray(group.memberIds) ||
      group.memberIds.length === 0 ||
      group.memberIds.some((id) => !Number.isInteger(id) || id <= 0) ||
      !isStringArray(group.terms, { allowEmpty: false }) ||
      (Object.hasOwn(group, "searchTerms") && !isStringArray(group.searchTerms, { allowEmpty: false })) ||
      typeof group.koreanGloss !== "string" ||
      !group.koreanGloss.trim() ||
      typeof group.learningNote !== "string" ||
      !group.learningNote.trim() ||
      typeof group.exampleSentence !== "string" ||
      !group.exampleSentence.trim()
    ) {
      throw new Error(`Invalid word-relations group #${index + 1} at ${path}.`);
    }
  }
  if (payload.stats.total !== payload.groups.length) throw new Error(`Invalid word-relations total stats at ${path}.`);
  return payload;
}
