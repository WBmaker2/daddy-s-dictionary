export function createDictionaryRuntimeMetadata(overrides = {}) {
  return {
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
    ...overrides
  };
}
