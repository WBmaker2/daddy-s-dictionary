function requireElement(selector, root = document) {
  const element = root.querySelector(selector);

  if (!element) {
    throw new Error(`Missing required DOM element: ${selector}`);
  }

  return element;
}

const TOP_LEVEL_SELECTORS = {
  input: "#search-input",
  category: "#category-select",
  results: "#results",
  loadMoreButton: "#load-more-button",
  clearButton: "#clear-button",
  statusText: "#status-text",
  searchAnnouncer: "#search-announcer",
  resultCount: "#result-count",
  banner: "#pronunciation-banner",
  dataWarning: "#data-warning",
  template: "#result-card-template",
  statElementary: "#stat-elementary",
  statMiddle: "#stat-middle",
  statHigh: "#stat-high",
  statElementaryExpressions: "#stat-elementary-expressions",
  statMiddleExpressions: "#stat-middle-expressions",
  statSupplemental: "#stat-supplemental",
  statLearningExtension: "#stat-learning-extension",
  statSubjectReading: "#stat-subject-reading",
  statWordRelations: "#stat-word-relations",
  statTextbook: "#stat-textbook",
  statAlias: "#stat-alias",
  statManifest: "#stat-manifest",
  coverageTextbook: "#coverage-textbook",
  coverageManifest: "#coverage-manifest",
  coverageSchoolCore: "#coverage-school-core",
  heroTotalChip: "#hero-total-chip",
  offlineStatusChip: "#offline-status-chip",
  infoSummaryText: "#info-summary-text"
};

const TEMPLATE_SELECTORS = {
  card: ".result-card",
  title: ".word-title",
  ipa: ".word-ipa",
  forms: ".word-forms",
  badge: ".category-badge",
  provenanceBadges: ".provenance-badges",
  coverageDetail: ".coverage-detail",
  glossList: ".gloss-list",
  detailHeading: ".detail-heading",
  definitionList: ".definition-list",
  speakButton: ".speak-button",
  checkButton: ".check-button",
  feedback: ".feedback-text",
  relationDetails: ".relation-details",
  relationCount: ".relation-count",
  relationList: ".relation-list"
};

function createTemplateSubnodeRefs(templateRoot) {
  return Object.fromEntries(
    Object.entries(TEMPLATE_SELECTORS).map(([key, selector]) => [
      key,
      requireElement(selector, templateRoot)
    ])
  );
}

function createDomRefs(root = document) {
  const template = requireElement(TOP_LEVEL_SELECTORS.template, root);
  const templateSubnodes = createTemplateSubnodeRefs(template.content);

  return {
    input: requireElement(TOP_LEVEL_SELECTORS.input, root),
    category: requireElement(TOP_LEVEL_SELECTORS.category, root),
    results: requireElement(TOP_LEVEL_SELECTORS.results, root),
    loadMoreButton: requireElement(TOP_LEVEL_SELECTORS.loadMoreButton, root),
    clearButton: requireElement(TOP_LEVEL_SELECTORS.clearButton, root),
    statusText: requireElement(TOP_LEVEL_SELECTORS.statusText, root),
    searchAnnouncer: requireElement(TOP_LEVEL_SELECTORS.searchAnnouncer, root),
    resultCount: requireElement(TOP_LEVEL_SELECTORS.resultCount, root),
    banner: requireElement(TOP_LEVEL_SELECTORS.banner, root),
    dataWarning: requireElement(TOP_LEVEL_SELECTORS.dataWarning, root),
    template,
    templateSubnodes,
    stats: {
      elementary: requireElement(TOP_LEVEL_SELECTORS.statElementary, root),
      middle: requireElement(TOP_LEVEL_SELECTORS.statMiddle, root),
      high: requireElement(TOP_LEVEL_SELECTORS.statHigh, root),
      "elementary-expressions": requireElement(
        TOP_LEVEL_SELECTORS.statElementaryExpressions,
        root
      ),
      "middle-expressions": requireElement(
        TOP_LEVEL_SELECTORS.statMiddleExpressions,
        root
      ),
      supplemental: requireElement(TOP_LEVEL_SELECTORS.statSupplemental, root),
      "learning-extension": requireElement(TOP_LEVEL_SELECTORS.statLearningExtension, root),
      "subject-reading": requireElement(TOP_LEVEL_SELECTORS.statSubjectReading, root),
      wordRelations: requireElement(TOP_LEVEL_SELECTORS.statWordRelations, root),
      textbook: requireElement(TOP_LEVEL_SELECTORS.statTextbook, root),
      alias: requireElement(TOP_LEVEL_SELECTORS.statAlias, root),
      manifest: requireElement(TOP_LEVEL_SELECTORS.statManifest, root)
    },
    coverageTextbook: requireElement(TOP_LEVEL_SELECTORS.coverageTextbook, root),
    coverageManifest: requireElement(TOP_LEVEL_SELECTORS.coverageManifest, root),
    coverageSchoolCore: requireElement(TOP_LEVEL_SELECTORS.coverageSchoolCore, root),
    heroTotalChip: root.querySelector(TOP_LEVEL_SELECTORS.heroTotalChip),
    offlineStatusChip: requireElement(TOP_LEVEL_SELECTORS.offlineStatusChip, root),
    infoSummaryText: root.querySelector(TOP_LEVEL_SELECTORS.infoSummaryText)
  };
}

export { createDomRefs, createTemplateSubnodeRefs, requireElement, TOP_LEVEL_SELECTORS, TEMPLATE_SELECTORS };
