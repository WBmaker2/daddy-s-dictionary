export function createDictionaryRuntimeMetadata(overrides = {}) {
  return {
    aliasStatus: "unavailable",
    aliasCount: 0,
    coverageStatus: "unavailable",
    textbookStatus: "unavailable",
    coverageMetadata: null,
    ...overrides
  };
}
