import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { buildImportedPayload, normalizeTerm, validateImportInput } from "../scripts/import-textbook-corpus.mjs";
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
