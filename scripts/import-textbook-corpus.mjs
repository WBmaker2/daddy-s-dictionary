import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readJson, resolveFromRoot, validateArtifactBytes, validateRegistry } from "./source-registry-validation.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HELP = `Usage: node scripts/import-textbook-corpus.mjs --source <path> --registry <path> --output <path>`;

export function normalizeTerm(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--help") return { help: true };
    if (!argv[index].startsWith("--") || !argv[index + 1]) throw new Error(HELP);
    args[argv[index].slice(2)] = argv[index + 1];
    index += 1;
  }
  for (const key of ["source", "registry", "output"]) if (!args[key]) throw new Error(HELP);
  return args;
}

function loadExistingTerms(rootDir) {
  const files = ["data/words.json", "data/supplemental-words.json", "data/textbook-expressions.json", "data/textbook-words.json", "data/school-core-words.json"];
  const terms = [];
  for (const file of files) {
    const filePath = path.join(rootDir, file);
    if (fs.existsSync(filePath)) terms.push(...(readJson(filePath).words ?? []));
  }
  const aliases = readJson(path.join(rootDir, "data/word-aliases.json")).aliases ?? [];
  return { terms, aliases };
}

export function validateImportInput({ artifact, registry, sourcePath, rootDir = ROOT }) {
  if (typeof artifact.licenseStatus !== "string" || artifact.licenseStatus.trim() !== "verified") {
    throw new Error("artifact licenseStatus must be a non-empty verified string");
  }
  const registryIndex = validateRegistry(registry, { rootDir });
  if (!Array.isArray(artifact.terms) || artifact.terms.length === 0) throw new Error("artifact.terms must be non-empty");
  const extractedBytes = Buffer.from(JSON.stringify(artifact.terms), "utf8");
  const { metadata, source } = validateArtifactBytes({
    artifact,
    registry,
    sourceBytes: fs.readFileSync(sourcePath),
    extractedBytes,
    rootDir
  });
  validateAllocationOrders(artifact.terms);
  const seen = new Set();
  const terms = artifact.terms.map((term, index) => {
    const normalizedTerm = normalizeTerm(term.term);
    if (!normalizedTerm) throw new Error(`terms[${index}].term is required`);
    if (seen.has(normalizedTerm)) throw new Error(`duplicate imported term ${normalizedTerm}`);
    seen.add(normalizedTerm);
    if (!Number.isInteger(term.allocationOrder) || term.allocationOrder <= 0) throw new Error(`${normalizedTerm} allocationOrder must be positive`);
    if (typeof term.gloss !== "string" || !term.gloss.trim()) throw new Error(`${normalizedTerm} gloss is required`);
    if (typeof term.partOfSpeech !== "string" || !term.partOfSpeech.trim()) throw new Error(`${normalizedTerm} partOfSpeech is required`);
    for (const field of ["meaning", "pronunciation", "example"]) {
      if (!Array.isArray(term.contentSourceRefs?.[field]) || term.contentSourceRefs[field].length === 0) throw new Error(`${normalizedTerm} contentSourceRefs.${field} is required`);
      for (const ref of term.contentSourceRefs[field]) {
        if (!registryIndex.sourceIds.has(ref)) throw new Error(`${normalizedTerm} references unknown source ${ref}`);
        if (!registryIndex.sourceById.get(ref).approvedFor.includes(field)) throw new Error(`${ref} is not approved for ${field}`);
      }
    }
    return { ...term, normalizedTerm, source: source.registryId, artifactId: metadata.artifactId, scopeId: metadata.scopeId };
  }).sort((left, right) => left.allocationOrder - right.allocationOrder || left.normalizedTerm.localeCompare(right.normalizedTerm));
  const existing = loadExistingTerms(rootDir);
  const namespace = new Set();
  for (const term of existing.terms) {
    namespace.add(normalizeTerm(term.word));
    for (const form of term.forms ?? []) namespace.add(normalizeTerm(form));
  }
  for (const alias of existing.aliases) namespace.add(normalizeTerm(alias.alias));
  for (const term of terms) if (namespace.has(term.normalizedTerm)) throw new Error(`term collision: ${term.normalizedTerm}`);
  return { artifact, metadata, source, terms };
}

export function buildImportedPayload(validated, { maxId }) {
  if (!Number.isInteger(maxId) || maxId < 0) throw new Error("maxId must be a non-negative integer");
  return {
    schemaVersion: 1,
    generatedAt: validated.metadata.retrievedAt,
    sources: [validated.source.registryId],
    stats: { total: validated.terms.length, textbook: validated.terms.length },
    words: validated.terms.map((term, index) => ({
      id: maxId + index + 1,
      word: term.term.trim(),
      forms: [term.term.trim()],
      speakText: term.term.trim(),
      category: "textbook",
      categoryLabel: "교과서 확인 어휘",
      categoryDescription: "허가된 자료에서 확인한 교과서 어휘",
      partOfSpeech: term.partOfSpeech,
      pronunciationIpa: term.pronunciationIpa ?? "",
      koreanGlosses: [term.gloss.trim()],
      koreanDefinitions: [term.gloss.trim()],
      englishHints: [],
      matchedDictionaryForms: [],
      searchKeywords: { english: [term.term.trim()], korean: [term.gloss.trim()] },
      schoolLevels: term.schoolLevels ?? [],
      gradeRefs: term.gradeRefs ?? [],
      sourceRefs: [term.source],
      contentSourceRefs: term.contentSourceRefs,
      artifactId: term.artifactId,
      scopeId: term.scopeId,
      allocationOrder: term.allocationOrder
    }))
  };
}

export function validateAllocationOrders(terms) {
  const allocationOrders = new Set();
  for (const [index, term] of terms.entries()) {
    if (allocationOrders.has(term.allocationOrder)) throw new Error(`duplicate allocationOrder ${term.allocationOrder} at terms[${index}]`);
    allocationOrders.add(term.allocationOrder);
  }
}

export function maxExistingId(rootDir) {
  return loadExistingTerms(rootDir).terms.reduce((max, term) => Math.max(max, term.id ?? 0), 0);
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) return console.log(HELP);
  const sourcePath = resolveFromRoot(ROOT, args.source);
  const registry = readJson(resolveFromRoot(ROOT, args.registry));
  const artifact = readJson(sourcePath);
  const validated = validateImportInput({ artifact, registry, sourcePath, rootDir: ROOT });
  const payload = buildImportedPayload(validated, { maxId: maxExistingId(ROOT) });
  const outputPath = resolveFromRoot(ROOT, args.output);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const temporaryPath = `${outputPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  fs.renameSync(temporaryPath, outputPath);
  console.log(`Imported ${payload.words.length} textbook terms into ${outputPath}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
