import test from "node:test";
import assert from "node:assert/strict";

import { createDictionaryRuntimeMetadata } from "../lib/dictionary-runtime-metadata.js";

test("runtime metadata starts with explicit unavailable coverage states", () => {
  assert.deepEqual(createDictionaryRuntimeMetadata(), {
    aliasStatus: "unavailable",
    aliasCount: 0,
    coverageStatus: "unavailable",
    textbookStatus: "unavailable",
    coverageMetadata: null,
    coverageIndex: null,
    schoolCoreStatus: "unavailable",
    schoolCoreCount: 0,
    schoolCoreElementaryCount: 0,
    schoolCoreMiddleCount: 0,
    schoolCoreMetadata: { total: 0, elementary: 0, middle: 0 }
  });
});
