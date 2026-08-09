const SCHOOL_CORE_DOMAINS = new Set([
  "calendar", "classroom", "family", "daily-life", "action", "state", "place", "transport", "number", "color", "weather"
]);
const SCHOOL_LEVELS = new Set(["elementary", "middle"]);
const SCHOOL_GRADES = new Set(["3", "4", "5", "6", "7", "8", "9"]);

export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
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
