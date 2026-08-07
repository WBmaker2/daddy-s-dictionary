const UNAVAILABLE = "확인 불가";

function formatCount(value, suffix = "개") {
  return Number.isFinite(value) ? `${value.toLocaleString("ko-KR")}${suffix}` : UNAVAILABLE;
}

function getCoveredTermCount(coverageMetadata) {
  const scopes = Array.isArray(coverageMetadata?.scopes) ? coverageMetadata.scopes : [];
  const verifiedScopes = scopes.filter((scope) => scope.status === "verified");
  if (verifiedScopes.length === 0) {
    return null;
  }
  return verifiedScopes.reduce(
    (total, scope) => total + (Number.isFinite(scope.coveredTermCount) ? scope.coveredTermCount : 0),
    0
  );
}

function createCoverageSummary(metadata = {}) {
  const textbookReady = metadata.textbookStatus === "ready";
  const coverageReady = metadata.coverageStatus === "ready";
  const coveredTermCount = getCoveredTermCount(metadata.coverageMetadata);

  return {
    aliasLabel: "검증된 학교 어휘 별칭",
    aliasValue: metadata.aliasStatus === "ready" ? formatCount(metadata.aliasCount) : UNAVAILABLE,
    textbookLabel: "교과서 확인 어휘",
    textbookValue: textbookReady ? formatCount(metadata.textbookCount ?? 0) : UNAVAILABLE,
    coverageLabel: "출처 커버리지",
    coverageValue: coverageReady && coveredTermCount !== null
      ? formatCount(coveredTermCount, "개 용어")
      : UNAVAILABLE
  };
}

export { createCoverageSummary, UNAVAILABLE };
