import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkPerformanceBudgets,
  measurePerformanceBudgets,
  readPrecacheAssetPaths
} from "../scripts/check-performance-budgets.mjs";

function writeFixture(root, {
  oversized = false,
  oversizedPrecache = false,
  missingWords = false,
  missingRequiredAsset = false
} = {}) {
  const output = path.join(root, "dist-pages");
  fs.mkdirSync(path.join(output, "data"), { recursive: true });
  fs.writeFileSync(path.join(output, "sw.js"), `const REQUIRED_ASSET_PATHS = ["./data/words.json?v=test", "./data/word-aliases.json?v=test", "./app.js?v=test"];\nconst OPTIONAL_ASSET_SOURCE_PATHS = ["./data/textbook-words.json?v=test"];`);
  if (!missingWords) fs.writeFileSync(path.join(output, "data/words.json"), oversized ? "x".repeat(6 * 1024 * 1024 + 1) : "{}");
  fs.writeFileSync(path.join(output, "data/word-aliases.json"), "{}");
  if (!missingRequiredAsset) {
    fs.writeFileSync(path.join(output, "app.js"), oversizedPrecache ? "x".repeat(8 * 1024 * 1024 + 1) : "{}");
  }
}

test("performance budget checker measures built payload and precache bytes", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "performance-budget-"));
  writeFixture(root);
  const result = measurePerformanceBudgets({ rootDirectory: root });
  assert.equal(result.payload.bytes, 4);
  assert.equal(result.precache.bytes, 6);
  assert.deepEqual(readPrecacheAssetPaths({ outputDirectory: path.join(root, "dist-pages") }).required, [
    "./data/words.json?v=test",
    "./data/word-aliases.json?v=test",
    "./app.js?v=test"
  ]);
  assert.doesNotThrow(() => checkPerformanceBudgets({ rootDirectory: root }));
});

test("performance budget checker fails on oversized data", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "performance-budget-"));
  writeFixture(root, { oversized: true });
  assert.throws(() => checkPerformanceBudgets({ rootDirectory: root }), /exceeds 6 MiB/);
});

test("performance budget checker fails on missing required built data", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "performance-budget-"));
  writeFixture(root, { missingWords: true });
  assert.throws(() => checkPerformanceBudgets({ rootDirectory: root }), /Missing required precache assets/);
});

test("performance budget checker fails on oversized non-data precache assets", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "performance-budget-"));
  writeFixture(root, { oversizedPrecache: true });
  assert.throws(() => checkPerformanceBudgets({ rootDirectory: root }), /Service-worker precache exceeds 8 MiB/);
});

test("performance budget checker fails on missing required non-data assets", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "performance-budget-"));
  writeFixture(root, { missingRequiredAsset: true });
  assert.throws(() => checkPerformanceBudgets({ rootDirectory: root }), /Missing required precache assets/);
});
