import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { buildImportedPayload, maxExistingId, normalizeTerm, validateAllocationOrders, validateImportInput } from "../scripts/import-textbook-corpus.mjs";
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
  const first = buildImportedPayload(validated, { maxId: 3489 });
  const second = buildImportedPayload(validated, { maxId: 3489 });
  assert.deepEqual(first, second);
  assert.deepEqual(first.words.map(({ id, word }) => ({ id, word })), [
    { id: 3490, word: "lantern" },
    { id: 3491, word: "meadow" }
  ]);
  assert.equal(first.stats.total, 2);
  assert.equal(first.words[0].contentSourceRefs.meaning[0], "fixture-public-source");
  assert.equal(normalizeTerm("  LANtern  "), "lantern");
});

test("unverified artifact is rejected before output creation", () => {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-import-")), "output.json");
  assert.throws(() => execFileSync("node", ["scripts/import-textbook-corpus.mjs", "--source", unverifiedSource, "--registry", verifiedRegistry, "--output", output], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: "pipe"
  }), /verified|permission|license/i);
  assert.equal(fs.existsSync(output), false);
});

test("CLI documents required import paths", () => {
  const output = execFileSync("node", ["scripts/import-textbook-corpus.mjs", "--help"], { cwd: ROOT, encoding: "utf8" });
  assert.match(output, /--source/);
  assert.match(output, /--registry/);
  assert.match(output, /--output/);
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

test("import rejects duplicate allocation orders", () => {
  const artifact = JSON.parse(fs.readFileSync(verifiedSource, "utf8"));
  artifact.terms[1].allocationOrder = artifact.terms[0].allocationOrder;
  assert.throws(() => validateAllocationOrders(artifact.terms), /duplicate allocationOrder/i);
});

test("re-import namespace includes textbook words and IDs", () => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "daddys-dictionary-existing-"));
  fs.mkdirSync(path.join(rootDir, "data"));
  for (const file of ["words.json", "supplemental-words.json", "textbook-expressions.json", "word-aliases.json"]) {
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
  assert.throws(() => validateImportInput({ artifact, registry, sourcePath: verifiedSource, rootDir }), /term collision: lantern/i);
});
