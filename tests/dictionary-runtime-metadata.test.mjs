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
    schoolCoreMetadata: { total: 0, elementary: 0, middle: 0 },
    learningExtensionStatus: "unavailable",
    learningExtensionCount: 0,
    learningExtensionMetadata: { total: 0 },
    subjectReadingStatus: "unavailable",
    subjectReadingCount: 0,
    subjectReadingMetadata: { total: 0, science: 0, society: 0, math: 0, arts: 0, digital: 0 },
    wordRelationsStatus: "unavailable",
    wordRelationsCount: 0,
    wordRelationsMetadata: { total: 0, idiom: 0, collocation: 0, derivative: 0, synonym: 0 }
  });
});
