import {
  comparePronunciation,
  getDetailHeading,
  loadDictionaryData,
  normalizeDisplayForm,
  searchWords
} from "./lib/dictionary-logic.js";
import { createPronunciationController } from "./lib/pronunciation-controls.js";
import { createDomRefs } from "./lib/dom-contract.js";
import { createSearchViewState } from "./lib/search-view-state.js";
import { renderLoadFailure } from "./lib/load-recovery.js";
import { renderDataWarning, updateBanner } from "./lib/status-regions.js";
import { trackOfflineReadiness } from "./lib/offline-status.js";
import { createAppStartup } from "./lib/app-startup.js";
import { createLiveAnnouncer } from "./lib/live-announcer.js";
import { createCoverageSummary, UNAVAILABLE } from "./lib/coverage-summary.js";
import { findCoverageForWord } from "./lib/coverage-index.js";

const state = {
  dictionary: null,
  words: [],
  searchResult: null,
  aliasIndex: null,
  metadata: null
};

const CATEGORY_ORDER = [
  "elementary",
  "middle",
  "high",
  "elementary-expressions",
  "middle-expressions",
  "supplemental",
  "learning-extension",
  "subject-reading",
  "textbook"
];
const CATEGORY_LABELS = {
  all: "전체 단어·표현",
  elementary: "초등학교 필수 영단어",
  middle: "중학교 필수 영단어",
  high: "고등학교 필수 영단어",
  "elementary-expressions": "초등 표현·숙어",
  "middle-expressions": "중학 표현·숙어",
  supplemental: "확장 어휘·표현",
  "learning-extension": "학습 확장 어휘",
  "subject-reading": "주제 독해 어휘",
  textbook: "교과서 확인 어휘"
};
const DICTIONARY_FILES = {
  base: { path: "./data/words.json" },
  aliases: { path: "./data/word-aliases.json", optional: true },
  supplemental: { path: "./data/supplemental-words.json", optional: true },
  textbookExpressions: { path: "./data/textbook-expressions.json", optional: true },
  textbookWords: { path: "./data/textbook-words.json", optional: true },
  learningExtensionWords: { path: "./data/learning-extension-words.json", optional: true },
  subjectReadingWords: { path: "./data/subject-reading-words.json", optional: true },
  wordRelations: { path: "./data/word-relations.json", optional: true },
  coverageManifest: { path: "./data/coverage-manifest.json", optional: true },
  schoolCoreWords: { path: "./data/school-core-words.json", optional: true },
  sourceRegistry: { path: "./data/source-registry.json", optional: true },
  exampleSentences: { path: "./data/example-sentences.json", optional: true }
};
const MOBILE_COMPACT_MEDIA = "(max-width: 540px)";
const OPTIONAL_DATA_WARNING = "일부 확장 자료를 불러오지 못했지만 기본 영단어 검색은 사용할 수 있습니다.";
const RELATION_TYPE_LABELS = {
  idiom: "숙어",
  collocation: "연어",
  derivative: "파생어",
  synonym: "유의어"
};
const LOAD_FAILURE_MESSAGE = "사전 데이터를 불러오지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.";
const OFFLINE_STATUS_LABELS = {
  preparing: "오프라인 준비 중",
  ready: "오프라인 사용 준비됨",
  unsupported: "온라인에서 사용 가능",
  failed: "오프라인 준비 실패"
};
const searchViewState = createSearchViewState({ initialLimit: 6, pageSize: 12 });

const refs = createDomRefs();
let eventsBound = false;
let isRetrying = false;
let searchRenderSequence = 0;
const announceSearchStatus = createLiveAnnouncer({
  onAnnounce: (message) => {
    refs.searchAnnouncer.textContent = message;
  }
});

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function updateStatus(text) {
  refs.statusText.textContent = text;
  announceSearchStatus(text);
}

function clearPronunciationBanner() {
  if (refs.banner.dataset.source === "pronunciation") {
    updateBanner({ container: refs.banner, text: "" });
  }
}

const pronunciationController = createPronunciationController({
  browserWindow: window,
  comparePronunciation,
  createUtterance: (text) => new SpeechSynthesisUtterance(text),
  updateBanner: (text, tone, source) => updateBanner({ container: refs.banner, text, tone, source }),
  logError: console.error
});

async function fetchDictionaryFile(path) {
  const response = await fetch(path);

  if (!response.ok) {
    throw new Error(`사전 데이터를 불러오지 못했습니다. (${response.status})`);
  }

  return response.json();
}

async function loadDictionary() {
  const optionalErrors = [];
  const result = await loadDictionaryData({
    files: DICTIONARY_FILES,
    loadFile: fetchDictionaryFile,
    onOptionalError: (warning) => optionalErrors.push(warning)
  });

  return {
    dictionary: result.dictionary,
    metadata: result.metadata,
    optionalErrors
  };
}

function setSearchControlsDisabled(disabled) {
  for (const control of [refs.input, refs.category, refs.clearButton, refs.loadMoreButton]) {
    control.disabled = disabled;
  }
}

function renderOptionalDataWarning(optionalErrors) {
  renderDataWarning({
    container: refs.dataWarning,
    message: optionalErrors.length > 0 ? OPTIONAL_DATA_WARNING : ""
  });
}

async function retryDictionaryLoad() {
  if (isRetrying) {
    return;
  }

  isRetrying = true;
  setSearchControlsDisabled(true);

  try {
    await bootstrap();
  } finally {
    setSearchControlsDisabled(false);
    isRetrying = false;
  }
}

function prefersCompactResultLayout() {
  return window.matchMedia?.(MOBILE_COMPACT_MEDIA).matches ?? false;
}

function renderList(result, rawQuery) {
  const { items, matchDetails, total, shown, hasMore } = result;

  refs.results.innerHTML = "";
  refs.resultCount.textContent = `총 ${total.toLocaleString("ko-KR")}개 중 ${shown.toLocaleString("ko-KR")}개 표시`;
  refs.loadMoreButton.hidden = !hasMore;
  refs.loadMoreButton.textContent = "결과 12개 더 보기";

  if (items.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = rawQuery
      ? `<strong>${escapeHtml(rawQuery)}</strong>에 맞는 단어를 찾지 못했습니다. 철자를 다시 확인하거나 카테고리를 바꿔 보세요.`
      : "검색어를 입력하면 영어와 한국어로 단어를 찾을 수 있습니다.";
    refs.results.append(empty);
    return;
  }

  for (const [index, word] of items.entries()) {
    const compactLayout = prefersCompactResultLayout();
    const fragment = refs.template.content.cloneNode(true);
    const card = fragment.querySelector(".result-card");
    const title = fragment.querySelector(".word-title");
    const ipa = fragment.querySelector(".word-ipa");
    const forms = fragment.querySelector(".word-forms");
    const badge = fragment.querySelector(".category-badge");
    const provenanceBadges = fragment.querySelector(".provenance-badges");
    const coverageDetail = fragment.querySelector(".coverage-detail");
    const relationDetails = fragment.querySelector(".relation-details");
    const relationCount = fragment.querySelector(".relation-count");
    const relationList = fragment.querySelector(".relation-list");
    const glossList = fragment.querySelector(".gloss-list");
    const detailHeading = fragment.querySelector(".detail-heading");
    const definitionList = fragment.querySelector(".definition-list");
    const speakButton = fragment.querySelector(".speak-button");
    const checkButton = fragment.querySelector(".check-button");
    const feedback = fragment.querySelector(".feedback-text");
    const alternativeForms = word.forms.filter(
      (form) => normalizeDisplayForm(form) !== normalizeDisplayForm(word.word)
    );
    const showExampleSentence = Boolean(word.exampleSentence);
    const glossLimit = compactLayout ? 4 : 6;
    const detailItems = showExampleSentence
      ? [word.exampleSentence]
      : word.koreanDefinitions.slice(0, compactLayout ? 2 : 3);

    title.textContent = word.word;
    ipa.textContent = word.pronunciationIpa ? `/${word.pronunciationIpa}/` : "브라우저 음성으로 발음 듣기";
    forms.hidden = alternativeForms.length === 0;
    forms.textContent = alternativeForms.length > 0 ? `같이 찾기: ${alternativeForms.join(", ")}` : "";
    badge.textContent = word.categoryLabel;
    badge.dataset.category = word.category;
    for (const [level, label] of [["elementary", "초등 기초 보강"], ["middle", "중등 기초 보강"]]) {
      if (word.schoolCoreLevels?.includes(level)) {
        const coreBadge = document.createElement("span");
        coreBadge.className = "provenance-badge school-core-badge";
        coreBadge.dataset.level = level;
        coreBadge.textContent = label;
        provenanceBadges.append(coreBadge);
      }
    }
    if (word.learningExtension) {
      const extensionBadge = document.createElement("span");
      extensionBadge.className = "provenance-badge learning-extension-badge";
      extensionBadge.textContent = word.learningBand ? `학습 확장 · ${word.learningBand}` : "학습 확장";
      provenanceBadges.append(extensionBadge);
    }
    if (word.subjectReading) {
      const subjectBadge = document.createElement("span");
      subjectBadge.className = "provenance-badge subject-reading-badge";
      subjectBadge.textContent = ["주제 독해", word.subjectDomain, word.readingBand].filter(Boolean).join(" · ");
      provenanceBadges.append(subjectBadge);
    }
    if (word.relationGroups?.length) {
      const relationBadge = document.createElement("span");
      relationBadge.className = "provenance-badge relation-badge";
      relationBadge.textContent = `학습 묶음 · ${word.relationGroups.length}개`;
      provenanceBadges.append(relationBadge);
    }
    const coverage = findCoverageForWord(state.metadata?.coverageIndex, word);
    if (coverage) {
      const textbookBadge = document.createElement("span");
      textbookBadge.className = "provenance-badge textbook-badge";
      textbookBadge.textContent = "교과서 확인";
      provenanceBadges.append(textbookBadge);
      const scopeDetails = [coverage.publisher, coverage.textbookRefs?.join(", "), coverage.gradeRefs?.length ? `학년 ${coverage.gradeRefs.join(", ")}` : ""]
        .filter(Boolean)
        .join(" · ");
      coverageDetail.hidden = !scopeDetails;
      coverageDetail.textContent = scopeDetails;
    }
    const match = matchDetails[index];
    if (match?.source === "alias" && match.matchedTerm) {
      const matchNote = document.createElement("p");
      matchNote.className = "match-note";
      matchNote.textContent = `검색한 형태: ${match.matchedTerm} · 대표형: ${word.word}`;
      card.querySelector(".card-head").after(matchNote);
    }
    if (match?.source === "relation" && match.matchedTerm) {
      const matchNote = document.createElement("p");
      matchNote.className = "match-note";
      matchNote.textContent = `검색한 학습 묶음: ${match.matchedTerm} · 대표형: ${word.word}`;
      card.querySelector(".card-head").after(matchNote);
    }
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    detailHeading.textContent = getDetailHeading(word);

    for (const gloss of word.koreanGlosses.slice(0, glossLimit)) {
      const item = document.createElement("li");
      item.textContent = gloss;
      glossList.append(item);
    }

    for (const definition of detailItems) {
      const item = document.createElement("li");
      item.textContent = definition;
      definitionList.append(item);
    }

    if (word.relationGroups?.length) {
      relationDetails.hidden = false;
      relationCount.textContent = `${word.relationGroups.length}개`;
      for (const group of word.relationGroups) {
        const item = document.createElement("li");
        item.className = "relation-item";
        const heading = document.createElement("strong");
        heading.textContent = `${RELATION_TYPE_LABELS[group.relationType] ?? "관계"} · ${group.terms.join(", ")}`;
        const gloss = document.createElement("span");
        gloss.textContent = group.koreanGloss;
        const note = document.createElement("small");
        note.textContent = group.learningNote;
        const example = document.createElement("q");
        example.textContent = group.exampleSentence;
        item.append(heading, gloss, note, example);
        relationList.append(item);
      }
    }

    if (detailItems.length === 0) {
      const item = document.createElement("li");
      item.textContent = "간단한 한국어 뜻 위주로 먼저 확인할 수 있습니다.";
      definitionList.append(item);
    }

    speakButton.addEventListener("click", () => {
      pronunciationController.speakWord(word, feedback);
    });

    checkButton.addEventListener("click", () => {
      pronunciationController.startPronunciationCheck(word, feedback);
    });

    card.dataset.wordId = String(word.id);
    card.tabIndex = -1;
    refs.results.append(fragment);
  }
}

function render() {
  const rawQuery = refs.input.value.trim();
  const renderSequence = ++searchRenderSequence;
  performance.clearMarks("dictionary-search-start");
  performance.clearMarks("dictionary-results-rendered");
  performance.mark("dictionary-search-start");
  state.searchResult = searchWords({
    words: state.words,
    rawQuery,
    category: refs.category.value,
    aliasIndex: state.aliasIndex,
    offset: 0,
    limit: searchViewState.limit
  });
  renderList(state.searchResult, rawQuery);
  requestAnimationFrame(() => {
    if (renderSequence === searchRenderSequence) {
      performance.mark("dictionary-results-rendered");
    }
  });
  updateInfoSummary();

  if (!rawQuery) {
    updateStatus(`데이터가 준비되었습니다. ${CATEGORY_LABELS[refs.category.value]} 기준으로 둘러볼 수 있습니다.`);
    return;
  }

  updateStatus(
    `“${rawQuery}” 검색 결과 총 ${state.searchResult.total.toLocaleString("ko-KR")}개 중 ${state.searchResult.shown.toLocaleString("ko-KR")}개를 표시합니다.`
  );
}

function updateInfoSummary() {
  if (!state.dictionary) {
    return;
  }

  if (refs.heroTotalChip) {
    const total = state.dictionary.words.length;
    refs.heroTotalChip.textContent = `${total.toLocaleString("ko-KR")} 단어·표현`;
  }

  if (refs.infoSummaryText) {
    refs.infoSummaryText.textContent = `검색 방식 · 음성 기능 · 결과 ${state.searchResult?.shown ?? 0}개`;
  }

  const summary = createCoverageSummary(state.metadata ?? {});
  refs.stats.textbook.textContent = summary.textbookValue;
  refs.stats.alias.textContent = summary.aliasValue;
  const scopeCount = state.metadata?.coverageStatus === "ready"
    ? state.metadata.coverageMetadata?.scopes?.length
    : null;
  refs.stats.manifest.textContent = Number.isFinite(scopeCount) ? `${scopeCount}개 범위` : UNAVAILABLE;
  if (refs.stats.wordRelations) refs.stats.wordRelations.textContent = String(state.metadata?.wordRelationsCount ?? 0);
  refs.coverageTextbook.textContent = summary.textbookValue;
  refs.coverageManifest.textContent = summary.coverageValue;
  const coreLine = refs.coverageSchoolCore;
  if (coreLine) {
    coreLine.textContent = state.metadata?.schoolCoreStatus === "ready"
      ? `총 ${state.metadata.schoolCoreCount}개 · 초등 ${state.metadata.schoolCoreElementaryCount}개 · 중등 ${state.metadata.schoolCoreMiddleCount}개`
      : UNAVAILABLE;
  }
}

function bindEvents() {
  if (eventsBound) {
    return;
  }

  eventsBound = true;
  refs.input.addEventListener("input", () => {
    pronunciationController.stopPronunciationCheck();
    clearPronunciationBanner();
    searchViewState.reset();
    render();
  });

  refs.category.addEventListener("change", () => {
    pronunciationController.stopPronunciationCheck();
    clearPronunciationBanner();
    searchViewState.reset();
    render();
  });

  refs.clearButton.addEventListener("click", () => {
    refs.input.value = "";
    refs.category.value = "all";
    pronunciationController.stopPronunciationCheck();
    clearPronunciationBanner();
    searchViewState.reset();
    render();
    refs.input.focus();
  });

  refs.loadMoreButton.addEventListener("click", () => {
    const previouslyShown = state.searchResult?.shown ?? 0;
    searchViewState.showMore();
    render();

    if (state.searchResult.hasMore) {
      refs.loadMoreButton.focus();
      return;
    }

    refs.results.querySelectorAll(".result-card")[previouslyShown]?.focus();
  });

  window.addEventListener("online", () => {
    updateBanner({
      container: refs.banner,
      text: "인터넷이 연결되었습니다. 음성 인식 정확도가 더 좋아질 수 있습니다.",
      tone: "default",
      source: "network"
    });
  });

  window.addEventListener("offline", () => {
    updateBanner({
      container: refs.banner,
      text: "오프라인 상태입니다. 검색과 발음 듣기는 계속 사용할 수 있습니다.",
      tone: "warning",
      source: "network"
    });
  });

  const compactLayoutMedia = window.matchMedia?.(MOBILE_COMPACT_MEDIA);
  if (compactLayoutMedia) {
    const rerenderForCompactLayout = () => render();
    if (typeof compactLayoutMedia.addEventListener === "function") {
      compactLayoutMedia.addEventListener("change", rerenderForCompactLayout);
    } else if (typeof compactLayoutMedia.addListener === "function") {
      compactLayoutMedia.addListener(rerenderForCompactLayout);
    }
  }
}

function startOfflineReadiness() {
  void trackOfflineReadiness({
    navigatorObject: navigator,
    onStatus: (status) => {
      refs.offlineStatusChip.textContent = OFFLINE_STATUS_LABELS[status];
    }
  });
}

function handleLoadFailure() {
  refs.loadMoreButton.hidden = true;
  renderLoadFailure({
    container: refs.results,
    message: LOAD_FAILURE_MESSAGE,
    onRetry: retryDictionaryLoad
  });
}

const appStartup = createAppStartup({ startOfflineReadiness, loadDictionary, onLoadFailure: handleLoadFailure });

async function bootstrap() {
  try {
    updateStatus("사전 데이터를 불러오는 중입니다.");
    const { dictionary, metadata, optionalErrors } = await appStartup.loadDictionary();
    state.dictionary = dictionary;
    state.words = dictionary.words;
    state.metadata = metadata;
    state.aliasIndex = metadata.aliasIndex ?? null;

    for (const category of CATEGORY_ORDER) {
      const statNode = refs.stats[category];
      if (!statNode) {
        continue;
      }
      statNode.textContent = String(dictionary.stats[category] ?? 0);
    }
    if (refs.stats.wordRelations) refs.stats.wordRelations.textContent = String(metadata.wordRelationsCount ?? 0);

    bindEvents();
    render();
    renderOptionalDataWarning(optionalErrors);

    if (optionalErrors.length === 0 && !navigator.onLine) {
      updateBanner({
        container: refs.banner,
        text: "오프라인 상태입니다. 캐시된 데이터로 검색할 수 있습니다.",
        tone: "warning",
        source: "network"
      });
    }
  } catch (error) {
    updateStatus(LOAD_FAILURE_MESSAGE);
  }
}

bootstrap();
