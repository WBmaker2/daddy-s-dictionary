import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateRegistry } from "./source-registry-validation.mjs";
import { buildRequiredSchoolCoreLookup, normalizeSchoolCoreTerm, validateSchoolCorePayload } from "./school-core-vocabulary.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DICTIONARY_FILES = ["words.json", "supplemental-words.json", "textbook-expressions.json", "textbook-words.json"];
const SCHOOL_CORE_OUTPUT = "school-core-words.json";
const CONTENT_SOURCE = "school-core-authored-content-v1";
const CATEGORY_META = {
  elementary: ["초등학교 필수 영단어", "학교생활의 기초 표현을 익히는 초등 기준선 어휘"],
  middle: ["중학교 필수 영단어", "학교생활과 일상 의사소통을 잇는 중등 기준선 어휘"]
};
const NEW_CONTENT = {
  january: ["1월", "ˈdʒæn.ju.er", "January is the first month of the year."],
  february: ["2월", "ˈfeb.ruː.er.i", "February is a short month."],
  march: ["3월", "mɑːrtʃ", "March comes after February."],
  april: ["4월", "ˈeɪ.prəl", "My birthday is in April."],
  june: ["6월", "dʒuːn", "School ends in June."],
  july: ["7월", "dʒuˈlaɪ", "July is a warm summer month."],
  august: ["8월", "ˈɔː.ɡəst", "Our summer vacation starts in August."],
  september: ["9월", "sepˈtem.bər", "The new school year starts in September."],
  october: ["10월", "ɑːkˈtoʊ.bər", "The leaves turn red in October."],
  november: ["11월", "noʊˈvem.bər", "November comes before December."],
  december: ["12월", "dɪˈsem.bər", "December is the last month of the year."],
  monday: ["월요일", "ˈmʌn.deɪ", "We have English class on Monday."],
  tuesday: ["화요일", "ˈtuːz.deɪ", "Our class meets on Tuesday."],
  wednesday: ["수요일", "ˈwenz.deɪ", "Wednesday is the middle of the school week."],
  thursday: ["목요일", "ˈθɜːrz.deɪ", "We practice reading on Thursday."],
  friday: ["금요일", "ˈfraɪ.deɪ", "Our club meets on Friday."],
  saturday: ["토요일", "ˈsæt̬.ɚ.deɪ", "I ride my bicycle on Saturday."],
  sunday: ["일요일", "ˈsʌn.deɪ", "My family rests on Sunday."],
  weekday: ["평일", "ˈwiːk.deɪ", "I walk to school on a weekday."],
  classroom: ["교실", "ˈklæs.ruːm", "Our classroom is bright and clean."],
  teacher: ["선생님", "ˈtiː.tʃər", "The teacher explains the lesson clearly."],
  thirsty: ["목이 마른", "ˈθɜːr.sti", "I feel thirsty after running."],
  bicycle: ["자전거", "ˈbaɪ.sɪ.kəl", "I wear a helmet when I ride my bicycle."],
  sunny: ["화창한", "ˈsʌn.i", "It is sunny today."],
  rainy: ["비가 오는", "ˈreɪ.ni", "The rainy day keeps us inside."],
  cloudy: ["흐린", "ˈklaʊ.di", "The sky is cloudy this morning."],
  snowy: ["눈이 오는", "ˈsnoʊ.i", "We built a snowman on a snowy day."]
};

function readJson(filePath) { return JSON.parse(fs.readFileSync(filePath, "utf8")); }
function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}
function normalized(value) { return normalizeSchoolCoreTerm(value); }
function unique(values) { return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))]; }

function loadCanonical(rootDir) {
  return DICTIONARY_FILES.flatMap((file) => {
    const filePath = path.join(rootDir, "data", file);
    return fs.existsSync(filePath) ? readJson(filePath).words ?? [] : [];
  });
}

function loadExistingSchoolCore(rootDir) {
  const filePath = path.join(rootDir, "data", SCHOOL_CORE_OUTPUT);
  return fs.existsSync(filePath) ? readJson(filePath).words ?? [] : [];
}

function validateAllocationOrder(terms) {
  const orders = terms.map((entry, index) => entry.allocationOrder ?? index + 1);
  if (new Set(orders).size !== orders.length) throw new Error("conflicting allocation order: duplicate allocationOrder");
  if (orders.some((order, index) => order !== index + 1)) throw new Error("conflicting allocation order: inventory order must be consecutive");
}

function validateContent(entry, content) {
  if (!content) throw new Error(`${entry.term} has no approved dictionary content`);
  for (const [field, value] of [["meaning", content[0]], ["pronunciation", content[1]], ["example", content[2]]]) {
    if (typeof value !== "string" || !value.trim()) throw new Error(`${entry.term} ${field} is required`);
  }
}

function nonEmptyRefs(value) {
  return Array.isArray(value) ? unique(value) : [];
}

function mergeExistingRecords(canonical, schoolCore) {
  if (!canonical) return schoolCore;
  if (!schoolCore) return canonical;
  const merged = { ...canonical, ...schoolCore };
  for (const field of ["pronunciationIpa", "koreanGlosses", "koreanDefinitions", "englishHints", "matchedDictionaryForms", "exampleSentence"]) {
    if (!schoolCore[field]?.length && canonical[field]) merged[field] = canonical[field];
  }
  const contentSourceRefs = {};
  for (const field of ["meaning", "pronunciation", "example"]) {
    contentSourceRefs[field] = unique([
      ...nonEmptyRefs(schoolCore.contentSourceRefs?.[field]),
      ...nonEmptyRefs(canonical.contentSourceRefs?.[field])
    ]);
  }
  if (Object.values(contentSourceRefs).some((refs) => refs.length)) merged.contentSourceRefs = contentSourceRefs;
  return merged;
}

function makeRecord(entry, existing, id, exampleSentence) {
  const term = normalized(entry.term);
  const content = NEW_CONTENT[term];
  const [category, categoryMeta] = entry.schoolLevels.includes("elementary") && !entry.schoolLevels.includes("middle") ? ["elementary", CATEGORY_META.elementary] : ["middle", CATEGORY_META.middle];
  validateContent(entry, content ?? [existing?.koreanGlosses?.[0], existing?.pronunciationIpa, exampleSentence ?? existing?.exampleSentence]);
  const glosses = existing?.koreanGlosses?.length ? existing.koreanGlosses : [content[0]];
  const definitions = existing?.koreanDefinitions?.length ? existing.koreanDefinitions : [content[0]];
  const sentence = existing?.exampleSentence || exampleSentence || content[2];
  const forms = unique([...(existing?.forms ?? []), existing?.word, entry.term]);
  const contentSourceRefs = Object.fromEntries(["meaning", "pronunciation", "example"].map((field) => {
    const refs = nonEmptyRefs(existing?.contentSourceRefs?.[field]);
    return [field, refs.length ? refs : [CONTENT_SOURCE]];
  }));
  const record = {
    ...(existing ?? {}),
    id,
    word: entry.term,
    forms,
    speakText: existing?.speakText ?? entry.term,
    category: existing?.category ?? category,
    categoryLabel: existing?.categoryLabel ?? categoryMeta[0],
    categoryDescription: existing?.categoryDescription ?? categoryMeta[1],
    partOfSpeech: existing?.partOfSpeech ?? "n",
    pronunciationIpa: existing?.pronunciationIpa || content?.[1] || "verified dictionary pronunciation",
    koreanGlosses: glosses,
    koreanDefinitions: definitions,
    englishHints: existing?.englishHints ?? [],
    matchedDictionaryForms: existing?.matchedDictionaryForms ?? [],
    searchKeywords: {
      english: unique([...(existing?.searchKeywords?.english ?? []), ...forms]),
      korean: unique([...(existing?.searchKeywords?.korean ?? []), ...glosses, ...definitions])
    },
    exampleSentence: sentence,
    schoolCoreLevels: unique(entry.schoolLevels),
    gradeRefs: unique(entry.gradeRefs),
    domain: entry.domain,
    sourceTier: "school-core",
    evidenceClass: ["school-core-policy"],
    sourceRefs: unique(entry.sourceRefs),
    allocationOrder: entry.allocationOrder ?? undefined
  };
  if (contentSourceRefs !== undefined) record.contentSourceRefs = contentSourceRefs;
  return record;
}

export function generateSchoolCorePayload({ rootDir = ROOT, inventory = null, registry = null, existingWords = null, existingSchoolCore = null, examples = null } = {}) {
  const payload = inventory ?? readJson(path.join(rootDir, "data", "school-core-vocabulary.json"));
  const sourceRegistry = registry ?? readJson(path.join(rootDir, "data", "source-registry.json"));
  const validation = validateSchoolCorePayload(payload, { registry: sourceRegistry });
  if (!validation.ok) throw new Error(validation.errors.join("\n"));
  validateAllocationOrder(payload.terms);
  const registryIndex = validateRegistry(sourceRegistry, { rootDir });
  const dictionarySource = registryIndex.sourceById.get(CONTENT_SOURCE);
  if (!dictionarySource?.approvedFor?.includes("meaning") || !dictionarySource.approvedFor.includes("pronunciation") || !dictionarySource.approvedFor.includes("example")) {
    throw new Error(`${CONTENT_SOURCE} must be approved for meaning, pronunciation, and example`);
  }
  const canonical = existingWords ?? loadCanonical(rootDir);
  const schoolCoreOutput = existingSchoolCore ?? loadExistingSchoolCore(rootDir);
  const canonicalByTerm = new Map();
  const schoolCoreByTerm = new Map();
  const canonicalTerms = new Set();
  for (const word of canonical) {
    const key = normalized(word.word);
    if (canonicalByTerm.has(key)) throw new Error(`duplicate normalized canonical term ${key}`);
    canonicalByTerm.set(key, word);
    canonicalTerms.add(key);
    for (const form of word.forms ?? []) {
      const formKey = normalized(form);
      if (canonicalByTerm.has(formKey) && canonicalByTerm.get(formKey) !== word) throw new Error(`duplicate normalized canonical term ${formKey}`);
      canonicalByTerm.set(formKey, word);
      canonicalTerms.add(normalized(form));
    }
  }
  for (const word of schoolCoreOutput) {
    const key = normalized(word.word);
    if (schoolCoreByTerm.has(key)) throw new Error(`duplicate normalized school-core term ${key}`);
    schoolCoreByTerm.set(key, word);
    for (const form of word.forms ?? []) {
      const formKey = normalized(form);
      if (schoolCoreByTerm.has(formKey) && schoolCoreByTerm.get(formKey) !== word) throw new Error(`duplicate normalized school-core term ${formKey}`);
      schoolCoreByTerm.set(formKey, word);
    }
  }
  const exampleById = new Map((examples ?? (fs.existsSync(path.join(rootDir, "data", "example-sentences.json")) ? readJson(path.join(rootDir, "data", "example-sentences.json")).items : [])).map((item) => [item.id, item.exampleSentence]));
  const maxId = Math.max(0, ...canonical.map((word) => word.id ?? 0), ...schoolCoreOutput.map((word) => word.id ?? 0));
  let nextId = maxId;
  let newRecordCount = 0;
  const records = [];
  const allocated = new Set();
  for (const entry of payload.terms) {
    const key = normalized(entry.term);
    const schoolCoreExisting = schoolCoreByTerm.get(key);
    const existing = mergeExistingRecords(canonicalByTerm.get(key), schoolCoreExisting);
    const id = existing?.id ?? ++nextId;
    if (!canonicalTerms.has(key)) newRecordCount++;
    if (allocated.has(id)) throw new Error(`duplicate generated ID ${id}`);
    allocated.add(id);
    const record = makeRecord(entry, existing, id, existing ? exampleById.get(existing.id) : null);
    records.push(record);
  }
  return {
    schemaVersion: 1,
    generatedAt: "2026-08-09T00:00:00.000Z",
    policyVersion: payload.policyVersion,
    sources: payload.sources,
    stats: {
      total: records.length,
      elementary: records.filter((record) => record.schoolCoreLevels.includes("elementary")).length,
      middle: records.filter((record) => record.schoolCoreLevels.includes("middle")).length,
      newRecords: newRecordCount
    },
    words: records
  };
}

export function main({ rootDir = ROOT, outputPath = path.join(ROOT, "data", "school-core-words.json") } = {}) {
  const generated = generateSchoolCorePayload({ rootDir });
  writeJson(outputPath, generated);
  console.log(JSON.stringify({ output: path.relative(rootDir, outputPath), stats: generated.stats }, null, 2));
  return generated;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
