import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

import { normalizeEnglish } from "../lib/dictionary-logic.js";
import { buildRequiredSchoolCoreLookup } from "./school-core-vocabulary.mjs";

const DATA_FILES = {
  base: "data/words.json",
  supplemental: "data/supplemental-words.json",
  textbookExpressions: "data/textbook-expressions.json",
  examples: "data/example-sentences.json",
  schoolCore: "data/school-core-words.json"
};

const MISSING_FAMILY_CANDIDATES = ["is", "teacher", "student"];
const REPORT_INPUTS = [
  "data/words.json",
  "data/supplemental-words.json",
  "data/textbook-expressions.json",
  "data/example-sentences.json",
  "data/word-aliases.json",
  "data/textbook-words.json",
  "data/school-core-words.json",
  "data/coverage-manifest.json",
  "data/source-registry.json"
];
const GENERATED_TIMESTAMP_KEYS = new Set(["generatedAt", "generatedTimestamp", "generationTimestamp"]);

function readJson(rootDir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relativePath), "utf8"));
}

function getEntries(payload) {
  return Array.isArray(payload?.words) ? payload.words : [];
}

function normalizedWordKey(value) {
  return normalizeEnglish(String(value ?? ""));
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function normalizeReportInput(value) {
  if (Array.isArray(value)) return value.map(normalizeReportInput);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !GENERATED_TIMESTAMP_KEYS.has(key))
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, normalizeReportInput(item)])
    );
  }
  return value;
}

function fingerprintInputs(rootDir) {
  const inputs = REPORT_INPUTS.map((relativePath) => {
    const rawBytes = fs.readFileSync(path.join(rootDir, relativePath));
    const bytes = Buffer.from(JSON.stringify(normalizeReportInput(JSON.parse(rawBytes.toString("utf8")))));
    return { path: relativePath, sha256: sha256(bytes), bytes: bytes.length };
  });
  const inputFingerprint = sha256(Buffer.concat(inputs.map(({ path: relativePath, sha256: digest }) => Buffer.from(`${relativePath}\0${digest}\n`))));
  return { inputFingerprint, inputs };
}

function collectDuplicateKeys(datasets) {
  const locations = new Map();

  for (const [datasetName, entries] of Object.entries(datasets)) {
    for (const entry of entries) {
      const key = normalizedWordKey(entry.word);
      if (!key) continue;
      const current = locations.get(key) ?? [];
      current.push(datasetName);
      locations.set(key, current);
    }
  }

  return [...locations.entries()]
    .filter(([, datasetNames]) => datasetNames.length > 1)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, datasetNames]) => ({ key, datasets: [...new Set(datasetNames)].sort() }));
}

function buildReport(rootDir = process.cwd()) {
  const base = readJson(rootDir, DATA_FILES.base);
  const supplemental = readJson(rootDir, DATA_FILES.supplemental);
  const textbookExpressions = readJson(rootDir, DATA_FILES.textbookExpressions);
  const schoolCore = readJson(rootDir, DATA_FILES.schoolCore);
  const examples = readJson(rootDir, DATA_FILES.examples);
  const aliases = readJson(rootDir, "data/word-aliases.json");
  const textbook = readJson(rootDir, "data/textbook-words.json");
  const manifest = readJson(rootDir, "data/coverage-manifest.json");
  const registry = readJson(rootDir, "data/source-registry.json");
  const inventory = readJson(rootDir, "data/school-core-vocabulary.json");
  const datasets = {
    base: getEntries(base),
    supplemental: getEntries(supplemental),
    textbookExpressions: getEntries(textbookExpressions)
  };
  const merged = [...Object.values(datasets).flat(), ...getEntries(schoolCore).filter((entry) => !new Set(Object.values(datasets).flat().map((item) => item.id)).has(entry.id))];
  const exampleIds = new Set(
    (examples.items ?? []).filter((item) => Number.isInteger(item?.id)).map((item) => item.id)
  );
  const canonicalTerms = new Set(merged.flatMap((entry) => [entry.word, ...(entry.forms ?? [])].map(normalizedWordKey)));
  const requiredSchoolCore = buildRequiredSchoolCoreLookup(inventory);
  const missingRequiredTerms = [...requiredSchoolCore.entries()]
    .filter(([term]) => !canonicalTerms.has(term))
    .map(([term]) => term)
    .sort();
  const missingRequiredTermsByLevel = Object.fromEntries(["elementary", "middle"].map((level) => [
    level,
    [...requiredSchoolCore.entries()]
      .filter(([term, entry]) => entry.schoolLevels.includes(level) && !canonicalTerms.has(term))
      .map(([term]) => term)
      .sort()
  ]));
  const schoolCoreSearchableTerms = new Set(getEntries(schoolCore).flatMap((entry) => {
    const canonicalTerm = normalizedWordKey(entry.word);
    if (!requiredSchoolCore.has(canonicalTerm)) return [];
    const keywords = new Set((entry.searchKeywords?.english ?? []).map(normalizedWordKey));
    return keywords.has(canonicalTerm) && (entry.forms ?? []).every((form) => keywords.has(normalizedWordKey(form))) ? [canonicalTerm] : [];
  }));
  const forms = merged.flatMap((entry) => entry.forms ?? []);
  const extraForms = merged.flatMap((entry) =>
    (entry.forms ?? []).filter((form) => normalizedWordKey(form) !== normalizedWordKey(entry.word))
  );

  const inputData = fingerprintInputs(rootDir);
  const aliasesByClass = Object.fromEntries(["official", "dictionary-verified", "product-policy"].map((verificationClass) => [
    verificationClass,
    aliases.aliases.filter((entry) => entry.verificationClass === verificationClass).length
  ]));
  return {
    inputFingerprint: inputData.inputFingerprint,
    inputs: inputData.inputs,
    sourceList: registry.sources.map(({ id, registryId, name, url, sourceClass }) => ({ id, registryId, name, url, sourceClass })),
    files: {
      base: datasets.base.length,
      supplemental: datasets.supplemental.length,
      textbookExpressions: datasets.textbookExpressions.length,
      examples: examples.items?.length ?? 0,
      schoolCore: getEntries(schoolCore).length
    },
    canonical: {
      total: datasets.base.length,
      elementary: datasets.base.filter((entry) => entry.category === "elementary").length,
      middle: datasets.base.filter((entry) => entry.category === "middle").length,
      high: datasets.base.filter((entry) => entry.category === "high").length
    },
    supplemental: datasets.supplemental.length,
    textbookExpressions: datasets.textbookExpressions.length,
    schoolCore: {
      total: getEntries(schoolCore).length,
      elementary: getEntries(schoolCore).filter((entry) => entry.schoolCoreLevels?.includes("elementary")).length,
      middle: getEntries(schoolCore).filter((entry) => entry.schoolCoreLevels?.includes("middle")).length,
      newRecords: getEntries(schoolCore).filter((entry) => entry.id > Math.max(...Object.values(datasets).flat().map((item) => item.id))).length,
      domains: Object.fromEntries([...new Set(getEntries(schoolCore).map((entry) => entry.domain))].sort().map((domain) => [domain, getEntries(schoolCore).filter((entry) => entry.domain === domain).length])),
      missingRequiredTerms,
      missingRequiredTermsByLevel,
      duplicateTerms: collectDuplicateKeys({ schoolCore: getEntries(schoolCore) })
    },
    schoolCoreCoverage: {
      requiredTotal: requiredSchoolCore.size,
      searchableTotal: schoolCoreSearchableTerms.size,
      termCoverageRatio: requiredSchoolCore.size ? schoolCoreSearchableTerms.size / requiredSchoolCore.size : 0,
      status: schoolCoreSearchableTerms.size === requiredSchoolCore.size ? "ready" : "incomplete",
      elementary: {
        required: [...requiredSchoolCore.values()].filter((entry) => entry.schoolLevels.includes("elementary")).length,
        searchable: [...schoolCoreSearchableTerms].filter((term) => requiredSchoolCore.get(term)?.schoolLevels.includes("elementary")).length
      },
      middle: {
        required: [...requiredSchoolCore.values()].filter((entry) => entry.schoolLevels.includes("middle")).length,
        searchable: [...schoolCoreSearchableTerms].filter((term) => requiredSchoolCore.get(term)?.schoolLevels.includes("middle")).length
      }
    },
    mergedUnique: new Set(merged.map((entry) => normalizedWordKey(entry.word))).size,
    examples: {
      covered: merged.filter((entry) => exampleIds.has(entry.id)).length,
      total: merged.length
    },
    forms: forms.length,
    entriesWithExtraForms: merged.filter((entry) =>
      (entry.forms ?? []).some((form) => normalizedWordKey(form) !== normalizedWordKey(entry.word))
    ).length,
    extraForms: extraForms.length,
    unmatchedBaseDictionaryEntries: datasets.base.filter(
      (entry) => (entry.matchedDictionaryForms ?? []).length === 0
    ).length,
    missingGlosses: datasets.base.filter((entry) => (entry.koreanGlosses ?? []).length === 0).length,
    normalizedDuplicateKeys: collectDuplicateKeys({ ...datasets, schoolCore: getEntries(schoolCore) }),
    representativeMissingFamilyCandidates: MISSING_FAMILY_CANDIDATES.filter(
      (candidate) => !canonicalTerms.has(candidate)
    ),
    aliasCoverage: {
      total: aliases.aliases.length,
      added: aliases.aliases.length,
      byVerificationClass: aliasesByClass,
      byRelation: aliases.stats
    },
    textbookScope: {
      status: manifest.scopes.some((scope) => scope.status === "unavailable") ? "unavailable" : "available",
      scopes: manifest.scopes.map(({ scopeId, status, expectedArtifacts, coveredArtifacts, coverageRatio, expectedTermCount, coveredTermCount, termCoverageRatio }) => ({
        scopeId, status: status ?? "registered", expectedArtifacts, coveredArtifacts, coverageRatio, expectedTermCount, coveredTermCount, termCoverageRatio
      })),
      total: textbook.words?.length ?? 0
    },
    textbookScopeCoverage: {
      status: manifest.scopes.some((scope) => scope.status === "unavailable") ? "unavailable" : "available",
      artifactCount: manifest.scopes.reduce((sum, scope) => sum + (scope.coveredArtifacts ?? 0), 0),
      expectedArtifactCount: manifest.scopes.reduce((sum, scope) => sum + (scope.expectedArtifacts ?? 0), 0),
      termCount: manifest.scopes.reduce((sum, scope) => sum + (scope.coveredTermCount ?? 0), 0),
      expectedTermCount: manifest.scopes.reduce((sum, scope) => sum + (scope.expectedTermCount ?? 0), 0),
      termCoverageRatio: manifest.scopes.length ? manifest.scopes.reduce((sum, scope) => sum + (scope.termCoverageRatio ?? 0), 0) / manifest.scopes.length : 0,
      unavailableReason: manifest.scopes.find((scope) => scope.status === "unavailable")?.note ?? null
    },
    unavailableSourceCaveat: "교과서 원문과 승인된 artifact가 등록되지 않아 현재 교과서 범위는 확인 불가입니다.",
    coverageBasis: "커버리지는 등록된 artifact 범위만 계산하며 모든 출판사 교과서의 완전성을 의미하지 않습니다.",
    nextImportableScope: {
      required: ["승인된 공개 또는 사용 허가 artifact", "source registry 승인 근거", "artifactSha256", "extractedInputSha256", "학년·출판사·교과서·개정연도 scope"],
      status: "awaiting-verified-source"
    }
  };
}

export { buildReport };

export function renderBaselineMarkdown(report) {
  const scope = report.textbookScope.scopes[0];
  return [
    "# 학교 어휘 기준선 보고서",
    "",
    `- 기준선 입력 fingerprint: ${report.inputFingerprint}`,
    `- 기본 어휘: ${report.canonical.total}개 (초등 ${report.canonical.elementary}, 중등 ${report.canonical.middle}, 고등 ${report.canonical.high})`,
    `- 보강 어휘: ${report.supplemental}개`,
    `- 교과서 표현: ${report.textbookExpressions}개`,
    `- school-core 기준선: ${report.schoolCoreCoverage.requiredTotal}개 (검색 가능 ${report.schoolCoreCoverage.searchableTotal}, 초등 ${report.schoolCoreCoverage.elementary.searchable}/${report.schoolCoreCoverage.elementary.required}, 중등 ${report.schoolCoreCoverage.middle.searchable}/${report.schoolCoreCoverage.middle.required}, ${report.schoolCoreCoverage.status})`,
    `- alias coverage added: ${report.aliasCoverage.total}개 (official ${report.aliasCoverage.byVerificationClass.official}, dictionary-verified ${report.aliasCoverage.byVerificationClass["dictionary-verified"]}, product-policy ${report.aliasCoverage.byVerificationClass["product-policy"]})`,
    `- 교과서 scope: ${report.textbookScope.status} (${scope?.expectedArtifacts ?? 0} artifact, ${scope?.expectedTermCount ?? 0} term)`,
    "",
    report.coverageBasis,
    "",
    report.unavailableSourceCaveat,
    "",
    "## 다음 import 가능 범위",
    "",
    ...report.nextImportableScope.required.map((item) => `- ${item}`),
    "",
    "입력 파일 목록과 SHA-256은 JSON 보고서의 inputs와 sourceList에서 확인할 수 있습니다.",
    ""
  ].join("\n");
}

export function writeBaselineReports(rootDir = process.cwd()) {
  const report = buildReport(rootDir);
  fs.mkdirSync(path.join(rootDir, "reports"), { recursive: true });
  fs.mkdirSync(path.join(rootDir, "docs", "reports"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "reports", "school-vocabulary-baseline.json"), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(rootDir, "docs", "reports", "2026-08-07-school-vocabulary-baseline.md"), renderBaselineMarkdown(report));
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(writeBaselineReports(), null, 2));
}
