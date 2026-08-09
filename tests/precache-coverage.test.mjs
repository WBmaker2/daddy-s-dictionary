import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectRuntimeModulePaths } from "../scripts/runtime-module-graph.mjs";
import { generateCacheVersion } from "../scripts/generate-cache-version.mjs";
import {
  readPrecacheAssetPaths,
  readPrecacheAssetRequests
} from "../scripts/check-performance-budgets.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

function assetWithoutQuery(asset) {
  return asset.split(/[?#]/, 1)[0];
}

test("service worker required precache covers offline dictionary data and runtime closure", () => {
  const source = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const required = readPrecacheAssetPaths({ outputDirectory: ROOT }).required;
  const requiredSet = new Set(required.map(assetWithoutQuery));

  for (const asset of [
    "./data/words.json",
    "./data/word-aliases.json",
    "./data/coverage-manifest.json",
    "./data/school-core-words.json",
    "./data/source-registry.json",
    "./styles/coverage.css"
  ]) {
    assert.equal(requiredSet.has(asset), true, `${asset} must be required for offline use`);
  }

  for (const modulePath of collectRuntimeModulePaths({ rootDirectory: ROOT }).filter((item) => item !== "sw.js")) {
    assert.equal(requiredSet.has(`./${modulePath}`), true, `${modulePath} must be precached`);
  }
  assert.match(source, /OPTIONAL_ASSET_SOURCE_PATHS/);
  assert.equal(requiredSet.has("./data/textbook-words.json"), false);
  assert.equal(requiredSet.has("./data/school-core-words.json"), true);
  assert.equal(requiredSet.has("./data/source-registry.json"), true);
});

test("built precache assets are copied and pinned to one release version", () => {
  execFileSync("node", ["scripts/build-pages.mjs"], { cwd: ROOT, encoding: "utf8" });
  const outputDirectory = path.join(ROOT, "dist-pages");
  const version = generateCacheVersion(ROOT);
  const { required, optional } = readPrecacheAssetRequests({ outputDirectory });

  for (const asset of required) {
    const relativePath = assetWithoutQuery(asset).replace(/^\.\//, "");
    assert.equal(fs.existsSync(path.join(outputDirectory, relativePath)), true, relativePath);
    assert.equal(asset.endsWith(`?v=${version}`), true, `${asset} must use ${version}`);
  }
  for (const asset of optional) {
    const relativePath = assetWithoutQuery(asset).replace(/^\.\//, "");
    if (fs.existsSync(path.join(outputDirectory, relativePath))) {
      assert.equal(asset.endsWith(`?v=${version}`), true, `${asset} must use ${version}`);
    }
  }
  assert.equal(fs.existsSync(path.join(outputDirectory, "data/textbook-words.json")), true);
  assert.equal(fs.existsSync(path.join(outputDirectory, "data/school-core-words.json")), true);
  assert.equal(fs.existsSync(path.join(outputDirectory, "data/source-registry.json")), true);
  assert.equal(fs.existsSync(path.join(outputDirectory, "styles/coverage.css")), true);
});
