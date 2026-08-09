import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readJson, resolveFromRoot, validateArtifactBytes, validateRegistry } from "./source-registry-validation.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HELP = `Usage: node scripts/import-textbook-corpus.mjs --source <path> --registry <path> --output <path> --coverage-output <path>`;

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
  for (const key of ["source", "registry", "output", "coverage-output"]) if (!args[key]) throw new Error(HELP);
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
  const namespace = new Map();
  for (const term of existing.terms) {
    const canonicalId = term.id;
    for (const value of [term.word, ...(term.forms ?? [])]) {
      const normalized = normalizeTerm(value);
      if (normalized && !namespace.has(normalized)) namespace.set(normalized, canonicalId);
    }
  }
  for (const alias of existing.aliases) {
    const normalized = normalizeTerm(alias.alias);
    if (normalized && alias.canonicalId && !namespace.has(normalized)) namespace.set(normalized, alias.canonicalId);
  }
  const matchedExistingTerms = [];
  const newTextbookTerms = [];
  for (const term of terms) {
    const canonicalId = namespace.get(term.normalizedTerm);
    if (canonicalId !== undefined) matchedExistingTerms.push({ ...term, canonicalId });
    else newTextbookTerms.push(term);
  }
  return {
    artifact,
    metadata,
    source,
    terms,
    matchedExistingTerms,
    newTextbookTerms,
    registry
  };
}

export function buildImportedPayload(validated, { maxId }) {
  if (!Number.isInteger(maxId) || maxId < 0) throw new Error("maxId must be a non-negative integer");
  return {
    schemaVersion: 1,
    generatedAt: validated.metadata.retrievedAt,
    sources: [validated.source.registryId],
    stats: { total: validated.newTextbookTerms.length, textbook: validated.newTextbookTerms.length },
    words: validated.newTextbookTerms.map((term, index) => ({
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

export function buildCoverageInput(validated, { importedPayload } = {}) {
  const metadata = validated.metadata;
  if (!importedPayload || !Array.isArray(importedPayload.words)) {
    throw new Error("importedPayload with assigned textbook IDs is required for coverage input");
  }
  const assignedIds = new Map();
  for (const [index, word] of importedPayload.words.entries()) {
    const normalized = normalizeTerm(word?.word);
    if (!normalized) throw new Error(`importedPayload.words[${index}].word is required for coverage`);
    if (!Number.isInteger(word.id) || word.id <= 0) throw new Error(`importedPayload.words[${index}].id must be a positive integer for coverage`);
    if (assignedIds.has(normalized)) throw new Error(`duplicate payload term mapping ${normalized}`);
    assignedIds.set(normalized, { id: word.id, word: word.word });
  }
  const matchedIds = new Map();
  const idOwners = new Map();
  for (const [normalized, mapping] of assignedIds) {
    if (idOwners.has(mapping.id)) throw new Error(`duplicate payload ID mapping ${mapping.id}`);
    idOwners.set(mapping.id, normalized);
  }
  for (const term of validated.matchedExistingTerms) {
    if (!Number.isInteger(term.canonicalId) || term.canonicalId <= 0) throw new Error(`matched canonical ID must be a positive integer for ${term.normalizedTerm}`);
    if (matchedIds.has(term.normalizedTerm)) throw new Error(`duplicate matched term mapping ${term.normalizedTerm}`);
    if (idOwners.has(term.canonicalId)) throw new Error(`duplicate canonical ID mapping ${term.canonicalId}`);
    idOwners.set(term.canonicalId, term.normalizedTerm);
    matchedIds.set(term.normalizedTerm, { id: term.canonicalId, word: term.canonicalWord ?? term.term });
  }
  const artifact = {
    ...metadata,
    sourceId: metadata.registryId,
    status: "verified"
  };
  const termInventory = validated.terms.map((term) => ({
    term: term.term.trim(),
    normalizedTerm: term.normalizedTerm,
    scopeId: metadata.scopeId,
    artifactId: metadata.artifactId,
    status: "expected"
  }));
  const coverage = validated.terms.map((term) => {
    const mapping = matchedIds.get(term.normalizedTerm) ?? assignedIds.get(term.normalizedTerm);
    if (!mapping) throw new Error(`coverage term ${term.normalizedTerm} has no payload or canonical ID mapping`);
    if (normalizeTerm(mapping.word) !== term.normalizedTerm) throw new Error(`coverage term ${term.normalizedTerm} does not match mapped word`);
    return {
      canonicalId: mapping.id,
      term: term.term.trim(),
      normalizedTerm: term.normalizedTerm,
      scopeId: metadata.scopeId,
      artifactId: metadata.artifactId,
      registryId: metadata.registryId,
      sourceId: metadata.registryId,
      artifactSha256: metadata.artifactSha256,
      extractedInputSha256: metadata.extractedInputSha256,
      status: "verified"
    };
  });
  return {
    schemaVersion: 1,
    generatedAt: validated.metadata.retrievedAt,
    sources: [validated.source],
    scopes: [{
      scopeId: metadata.scopeId,
      status: "verified",
      artifacts: [artifact],
      termInventory,
      coverage
    }]
  };
}

export function writeImportOutputs(outputs, { fsImpl = fs, processId = process.pid } = {}) {
  const temporaryPaths = [];
  const backupPaths = [];
  const replacedTargets = [];
  const uniqueTargets = new Set(outputs.map(([targetPath]) => targetPath));
  if (uniqueTargets.size !== outputs.length) throw new Error("import output paths must be distinct");
  try {
    for (const [targetPath, value] of outputs) {
      fsImpl.mkdirSync(path.dirname(targetPath), { recursive: true });
      const temporaryPath = `${targetPath}.tmp-${processId}-${temporaryPaths.length}`;
      fsImpl.writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
      temporaryPaths.push(temporaryPath);
    }
    for (const [targetPath] of outputs) {
      if (!fsImpl.existsSync(targetPath)) continue;
      const backupPath = `${targetPath}.bak-${processId}-${backupPaths.length}`;
      fsImpl.renameSync(targetPath, backupPath);
      backupPaths.push([backupPath, targetPath]);
    }
    for (let index = 0; index < outputs.length; index += 1) {
      fsImpl.renameSync(temporaryPaths[index], outputs[index][0]);
      replacedTargets.push(outputs[index][0]);
    }
    for (const [backupPath] of backupPaths) if (fsImpl.existsSync(backupPath)) fsImpl.unlinkSync(backupPath);
  } catch (error) {
    for (const targetPath of replacedTargets) if (fsImpl.existsSync(targetPath)) fsImpl.unlinkSync(targetPath);
    for (const [backupPath, targetPath] of [...backupPaths].reverse()) {
      if (fsImpl.existsSync(backupPath)) fsImpl.renameSync(backupPath, targetPath);
    }
    for (const temporaryPath of temporaryPaths) if (fsImpl.existsSync(temporaryPath)) fsImpl.unlinkSync(temporaryPath);
    for (const [backupPath] of backupPaths) if (fsImpl.existsSync(backupPath)) fsImpl.unlinkSync(backupPath);
    throw error;
  } finally {
    for (const temporaryPath of temporaryPaths) if (fsImpl.existsSync(temporaryPath)) fsImpl.unlinkSync(temporaryPath);
  }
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
  const coverage = buildCoverageInput(validated, { importedPayload: payload });
  const outputPath = resolveFromRoot(ROOT, args.output);
  const coverageOutputPath = resolveFromRoot(ROOT, args["coverage-output"]);
  const outputs = [
    [outputPath, payload],
    [coverageOutputPath, coverage]
  ];
  writeImportOutputs(outputs);
  console.log(`Imported ${payload.words.length} new textbook terms and ${coverage.scopes[0].coverage.length} verified coverage terms`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
