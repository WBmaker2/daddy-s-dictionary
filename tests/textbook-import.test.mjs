import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { buildCoverageInput, buildImportedPayload, maxExistingId, normalizeTerm, validateAllocationOrders, validateImportInput, writeImportOutputs } from "../scripts/import-textbook-corpus.mjs";
import { buildManifest } from "../scripts/coverage-manifest.mjs";
import { validateRegistry } from "../scripts/source-registry-validation.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const verifiedSource = path.join(ROOT, "tests/fixtures/verified-textbook-artifact.json");
const verifiedRegistry = path.join(ROOT, "tests/fixtures/verified-source-registry.json");
const unverifiedSource = path.join(ROOT, "tests/fixtures/unverified-textbook-artifact.json");

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("verified fixture hashes cover the exact artifact and extracted input bytes", () => {
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  assert.equal(artifact.licenseStatus, "verified");
  const record = registry.artifacts.find((item) => item.artifactId === artifact.artifactId);
  assert.equal(sha256(fs.readFileSync(verifiedSource)), record.artifactSha256);
  assert.equal(record.extractedInputSha256, sha256(Buffer.from(JSON.stringify(artifact.terms), "utf8")));
});

test("validated fixture imports with append-only positive IDs and deterministic payload", () => {
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  const validated = validateImportInput({ artifact, registry, sourcePath: verifiedSource, rootDir: ROOT });
  const maxId = maxExistingId(ROOT);
  const first = buildImportedPayload(validated, { maxId });
  const second = buildImportedPayload(validated, { maxId });
  assert.deepEqual(first, second);
  assert.deepEqual(first.words.map(({ id, word }) => ({ id, word })), [{ id: maxId + 1, word: "lantern" }]);
  assert.equal(first.stats.total, 1);
  assert.equal(first.words[0].contentSourceRefs.meaning[0], "fixture-public-source");
  const inputWithCorruptCanonicalId = structuredClone(validated);
  inputWithCorruptCanonicalId.terms[0].canonicalId = 999999;
  const coverage = buildCoverageInput(inputWithCorruptCanonicalId, { importedPayload: first });
  assert.deepEqual(coverage.scopes[0].coverage.map(({ canonicalId, normalizedTerm, term, status }) => ({ canonicalId, normalizedTerm, term, status })), [
    { canonicalId: 3490, normalizedTerm: "january", term: "january", status: "verified" },
    { canonicalId: maxId + 1, normalizedTerm: "lantern", term: "lantern", status: "verified" }
  ]);
  assert.deepEqual(coverage.scopes[0].termInventory.map(({ normalizedTerm, status }) => ({ normalizedTerm, status })), [
    { normalizedTerm: "january", status: "expected" },
    { normalizedTerm: "lantern", status: "expected" }
  ]);
  assert.equal(buildManifest(coverage).scopes[0].termCoverageRatio, 1);
  assert.equal(first.words.some((word) => normalizeTerm(word.word) === "january"), false);
  assert.equal(normalizeTerm("  LANtern  "), "lantern");
});

test("coverage fails closed when the final payload ID mapping is missing, duplicated, or mismatched", () => {
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  const validated = validateImportInput({ artifact, registry, sourcePath: verifiedSource, rootDir: ROOT });
  const payload = buildImportedPayload(validated, { maxId: maxExistingId(ROOT) });
  for (const [label, corrupt] of [
    ["missing ID", (value) => { delete value.words[0].id; }],
    ["duplicate term", (value) => { value.words.push({ ...value.words[0], id: value.words[0].id + 1 }); }],
    ["duplicate ID", (value) => { value.words.push({ ...value.words[0], word: "lampshade" }); }],
    ["mismatched term", (value) => { value.words[0].word = "lampshade"; }]
  ]) {
    const corruptedPayload = structuredClone(payload);
    corrupt(corruptedPayload);
    assert.throws(() => buildCoverageInput(validated, { importedPayload: corruptedPayload }), /coverage|mapping|positive|duplicate/i, label);
  }
});

test("unverified artifact is rejected before output creation", () => {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-import-")), "output.json");
  const coverageOutput = `${output}.coverage.json`;
  assert.throws(() => execFileSync("node", ["scripts/import-textbook-corpus.mjs", "--source", unverifiedSource, "--registry", verifiedRegistry, "--output", output, "--coverage-output", coverageOutput], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: "pipe"
  }), /verified|permission|license/i);
  assert.equal(fs.existsSync(output), false);
  assert.equal(fs.existsSync(coverageOutput), false);
});

test("CLI documents required import paths", () => {
  const output = execFileSync("node", ["scripts/import-textbook-corpus.mjs", "--help"], { cwd: ROOT, encoding: "utf8" });
  assert.match(output, /--source/);
  assert.match(output, /--registry/);
  assert.match(output, /--output/);
  assert.match(output, /--coverage-output/);
});

test("registry validation rejects missing permission evidence", () => {
  const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  registry.sources[0].permissionEvidence = null;
  assert.throws(() => validateRegistry(registry), /permission/i);
});

test("registry validation accepts only public-url or repository-record permission evidence", () => {
  for (const type of ["", "inferred", "search-result", "retailer-page"]) {
    const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
    registry.sources[0].permissionEvidence = { type, ref: "https://example.invalid/evidence" };
    assert.throws(() => validateRegistry(registry), /permissionEvidence|unsupported/i, type || "blank type");
  }
});

test("registry validation rejects a missing repository permission record", () => {
  const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  registry.sources[0].permissionEvidence = { type: "repository-record", ref: "missing/permission-record.md" };
  assert.throws(() => validateRegistry(registry, { rootDir: ROOT }), /repository permission evidence is missing/i);
});

test("registry validation rejects ID mismatches and invalid source classes", () => {
  const idMismatch = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  idMismatch.sources[0].registryId = "different-id";
  assert.throws(() => validateRegistry(idMismatch), /id must match registryId/i);

  const invalidClass = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  invalidClass.sources[0].sourceClass = "unverified-web";
  assert.throws(() => validateRegistry(invalidClass), /sourceClass must be one of/i);
});

test("registry validation accepts the synthetic textbook source class", () => {
  assert.doesNotThrow(() => validateRegistry(JSON.parse(fs.readFileSync(verifiedRegistry, "utf8")), { rootDir: ROOT }));
});

test("import rejects a missing artifact license before hash validation or writing", () => {
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  delete artifact.licenseStatus;
  assert.throws(() => validateImportInput({
    artifact,
    registry: JSON.parse(fs.readFileSync(verifiedRegistry, "utf8")),
    sourcePath: verifiedSource,
    rootDir: ROOT
}), /licenseStatus/i);
});

for (const [label, field] of [["artifact", "artifactSha256"], ["extracted input", "extractedInputSha256"]]) {
  test(`import rejects a stale ${label} hash without mutating outputs`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-hash-"));
    const sourcePath = path.join(dir, "artifact.json");
    const output = path.join(dir, "words.json");
    const coverageOutput = path.join(dir, "coverage.json");
    fs.copyFileSync(verifiedSource, sourcePath);
    fs.writeFileSync(output, "old words\n");
    fs.writeFileSync(coverageOutput, "old coverage\n");
    const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
    registry.artifacts[0][field] = "f".repeat(64);
    assert.throws(() => validateImportInput({ artifact: JSON.parse(fs.readFileSync(sourcePath, "utf8")), registry, sourcePath, rootDir: ROOT }), /mismatch/i);
    assert.equal(fs.readFileSync(output, "utf8"), "old words\n");
    assert.equal(fs.readFileSync(coverageOutput, "utf8"), "old coverage\n");
  });
}

test("import rejects duplicate allocation orders", () => {
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  artifact.terms[1].allocationOrder = artifact.terms[0].allocationOrder;
  assert.throws(() => validateAllocationOrders(artifact.terms), /duplicate allocationOrder/i);
});

test("re-import namespace includes textbook words and IDs", () => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-existing-"));
  fs.mkdirSync(path.join(rootDir, "data"));
  for (const file of ["words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json", "word-aliases.json"]) {
    fs.copyFileSync(path.join(ROOT, "data", file), path.join(rootDir, "data", file));
  }
  fs.writeFileSync(path.join(rootDir, "data", "textbook-words.json"), JSON.stringify({ words: [{ id: 4000, word: "already-there", forms: ["already-there"] }] }));
  assert.equal(maxExistingId(rootDir), 4000);
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  const registry = JSON.parse(fs.readFileSync(verifiedRegistry, "utf8"));
  const validated = validateImportInput({ artifact, registry, sourcePath: verifiedSource, rootDir });
  const payload = buildImportedPayload(validated, { maxId: maxExistingId(rootDir) });
  assert.equal(payload.words[0].id, 4001);
  fs.writeFileSync(path.join(rootDir, "data", "textbook-words.json"), JSON.stringify({ words: [{ id: 4000, word: "lantern", forms: ["lantern"] }] }));
  const reimport = validateImportInput({ artifact, registry, sourcePath: verifiedSource, rootDir });
  assert.deepEqual(reimport.newTextbookTerms.map((term) => term.normalizedTerm), []);
  assert.deepEqual(reimport.matchedExistingTerms.map(({ normalizedTerm, canonicalId }) => ({ normalizedTerm, canonicalId })), [
    { normalizedTerm: "january", canonicalId: 3490 },
    { normalizedTerm: "lantern", canonicalId: 4000 }
  ]);
});

test("CLI requires coverage output and preserves existing outputs on validation failure", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-atomic-"));
  const output = path.join(dir, "words.json");
  const coverageOutput = path.join(dir, "coverage.json");
  fs.writeFileSync(output, "old words\n");
  fs.writeFileSync(coverageOutput, "old coverage\n");
  assert.throws(() => execFileSync("node", ["scripts/import-textbook-corpus.mjs", "--source", unverifiedSource, "--registry", verifiedRegistry, "--output", output, "--coverage-output", coverageOutput], { cwd: ROOT, encoding: "utf8", stdio: "pipe" }));
  assert.equal(fs.readFileSync(output, "utf8"), "old words\n");
  assert.equal(fs.readFileSync(coverageOutput, "utf8"), "old coverage\n");
  assert.throws(() => execFileSync("node", ["scripts/import-textbook-corpus.mjs", "--source", verifiedSource, "--registry", verifiedRegistry, "--output", output], { cwd: ROOT, encoding: "utf8", stdio: "pipe" }), /coverage-output/);
});

test("output replacement rolls back both existing files when the second rename fails", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-rollback-"));
  const output = path.join(dir, "words.json");
  const coverageOutput = path.join(dir, "coverage.json");
  fs.writeFileSync(output, "old words\n");
  fs.writeFileSync(coverageOutput, "old coverage\n");
  const realRename = fs.renameSync.bind(fs);
  const fsImpl = {
    ...fs,
    renameSync(source, target) {
      if (source.includes(".tmp-") && target === coverageOutput) throw new Error("simulated second rename failure");
      return realRename(source, target);
    }
  };
  assert.throws(() => writeImportOutputs([[output, { version: 2 }], [coverageOutput, { version: 2 }]], { fsImpl, processId: "rollback-test" }), /second rename failure/);
  assert.equal(fs.readFileSync(output, "utf8"), "old words\n");
  assert.equal(fs.readFileSync(coverageOutput, "utf8"), "old coverage\n");
  assert.deepEqual(fs.readdirSync(dir).sort(), ["coverage.json", "words.json"]);
});
