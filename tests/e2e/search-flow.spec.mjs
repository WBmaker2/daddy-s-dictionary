import { expect, test } from "@playwright/test";

async function waitForDictionary(page, url = "/") {
  await page.goto(url);
  await expect(page.locator(".result-card")).toHaveCount(6);
}

test("upgrades from a legacy cache-first controller without a second reload", async ({ page, context }) => {
  await page.goto("/__test__/release/legacy-install.html");
  const legacyScriptUrl = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register("legacy-cache-sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return registration.active?.scriptURL;
  });
  expect(legacyScriptUrl).toContain("legacy-cache-sw.js");
  await page.goto("/__test__/release/legacy-install.html?controlled=1");
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? "")).toContain(
    "legacy-cache-sw.js"
  );

  await waitForDictionary(page, "/__test__/release/");
  await expect(page.locator("body")).not.toHaveAttribute("data-legacy-app", "true");
  await expect(page.locator(".category-badge").first()).toHaveAttribute("data-category", /.+/);
  await expect(page.locator(".title-text")).toHaveCSS("font-family", /Noto Serif KR/);
  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(2);
  await expect
    .poll(() => page.locator('link[rel="stylesheet"]').evaluateAll((links) => links.map((link) => link.getAttribute("href"))))
    .toEqual(expect.arrayContaining([expect.stringMatching(/[?&]v=/), expect.stringMatching(/[?&]v=/)]));
  await expect(page.locator('script[type="module"]')).toHaveAttribute("src", /[?&]v=/);

  await page.waitForFunction(() => {
    const controllerUrl = navigator.serviceWorker.controller?.scriptURL;
    return Boolean(controllerUrl && new URL(controllerUrl).pathname.endsWith("/sw.js") && !controllerUrl.includes("legacy"));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".result-card")).toHaveCount(6);
  await expect(page.getByRole("heading", { name: "검색 결과" })).toBeVisible();
  const offlineSearchInput = page.getByLabel("검색어");
  await offlineSearchInput.fill("january");
  const offlineJanuaryCard = page.locator(".result-card").first();
  await expect(offlineJanuaryCard.locator(".word-title")).toHaveText("january");
  await expect(offlineJanuaryCard).toContainText("1월");
  await expect(offlineJanuaryCard.locator('.school-core-badge[data-level="elementary"]')).toHaveText("초등 기초 보강");
  await context.setOffline(false);
});

test("keeps the search-first dictionary flow accessible", async ({ page }) => {
  await waitForDictionary(page);
  await expect(page.getByRole("heading", { name: "단어 검색" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "검색 결과" })).toBeVisible();

  const searchInput = page.getByLabel("검색어");
  await searchInput.fill("유산");
  await expect(page.locator(".word-title").first()).toHaveText("asset");

  await searchInput.fill("a");
  await expect(page.getByRole("status").filter({ hasText: "총" })).toContainText("2,191");
  await page.getByRole("button", { name: "결과 12개 더 보기" }).click();
  await expect(page.locator(".result-card")).toHaveCount(18);

  await searchInput.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(searchInput).toBeFocused();
  await expect(searchInput).toHaveCSS("outline-style", "solid");
});

test("shows learning-extension provenance for a student vocabulary search", async ({ page }) => {
  await waitForDictionary(page);
  const searchInput = page.getByLabel("검색어");
  const category = page.getByLabel("카테고리");

  await category.selectOption("learning-extension");
  await searchInput.fill("more");

  await expect(page.locator(".word-title").first()).toHaveText("more");
  await expect(page.locator(".result-card")).toHaveCount(2);
  await expect(page.locator(".learning-extension-badge").first()).toHaveText("학습 확장 · 초급 확장");
  await expect(page.locator(".provenance-badges").first()).toContainText("학습 확장 · 초급 확장");
});

test("shows subject-reading provenance and relation-group search context", async ({ page }) => {
  await waitForDictionary(page);
  const searchInput = page.getByLabel("검색어");
  const category = page.getByLabel("카테고리");

  await category.selectOption("subject-reading");
  await searchInput.fill("gravity");
  await expect(page.locator(".word-title").first()).toHaveText("gravity");
  await expect(page.locator(".subject-reading-badge").first()).toHaveText("주제 독해 · science · 기초 독해");

  await category.selectOption("all");
  await searchInput.fill("break the ice");
  const relationCard = page.locator(".result-card").first();
  await expect(relationCard.locator(".word-title")).toHaveText("break");
  await expect(relationCard.locator(".match-note")).toContainText("검색한 학습 묶음: break the ice");
  await expect(relationCard.locator(".relation-details")).toBeVisible();
  await relationCard.locator(".relation-details summary").click();
  await expect(relationCard.locator(".relation-list")).toContainText("어색한 분위기를 부드럽게 만들다");
});

test("shows canonical cards and one alias match note", async ({ page }) => {
  await waitForDictionary(page);
  const searchInput = page.getByLabel("검색어");

  await searchInput.fill("is");
  await expect(page.locator(".word-title").first()).toHaveText("be");
  await expect(page.locator(".match-note").first()).toContainText("검색한 형태: is · 대표형: be");

  await searchInput.fill("teacher");
  await expect(page.locator(".word-title").first()).toHaveText("teacher");
  await expect(page.locator(".result-card").first().locator(".match-note")).toHaveCount(0);

  await searchInput.fill("student");
  await expect(page.locator(".word-title").first()).toHaveText("study");
  await expect(page.locator(".match-note").first()).toContainText("대표형: study");
});

test("searches school-core calendar vocabulary case-insensitively", async ({ page }) => {
  await waitForDictionary(page);
  const searchInput = page.getByLabel("검색어");

  const canonicalIds = [];
  for (const query of ["january", "January", "JANUARY"]) {
    await searchInput.fill(query);
    const card = page.locator(".result-card").first();
    await expect(card.locator(".word-title")).toHaveText("january");
    await expect(card).toContainText("1월");
    await expect(card.locator('.school-core-badge[data-level="elementary"]')).toHaveText("초등 기초 보강");
    await expect(card.locator(".textbook-badge")).toHaveCount(0);
    canonicalIds.push(await card.getAttribute("data-word-id"));
  }
  expect(canonicalIds).toEqual([expect.any(String), expect.any(String), expect.any(String)]);
  expect(new Set(canonicalIds).size).toBe(1);
});

test("keeps school-core terms in elementary and middle filters", async ({ page }) => {
  await waitForDictionary(page);
  const searchInput = page.getByLabel("검색어");
  const category = page.getByLabel("카테고리");

  await searchInput.fill("january");
  await category.selectOption("elementary");
  await expect(page.locator(".word-title").first()).toHaveText("january");
  await category.selectOption("middle");
  await expect(page.locator(".word-title").first()).toHaveText("january");
});

test("supports one textbook filter and honest coverage status", async ({ page }) => {
  await waitForDictionary(page);
  await page.getByText("사전 정보 보기").click();
  await expect(page.locator("#stat-textbook")).toBeVisible();
  await expect(page.locator("#coverage-manifest")).toBeVisible();
  await page.getByLabel("카테고리").selectOption("textbook");
  await expect(page.locator("#status-text")).toContainText("교과서 확인 어휘");
  await expect(page.locator("#coverage-textbook")).toHaveText("확인 불가");
});

test("keeps canonical search when the coverage manifest is unavailable", async ({ page }) => {
  await page.route(/\/data\/coverage-manifest\.json(?:\?.*)?$/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".result-card")).toHaveCount(6);
  await expect(page.locator("#coverage-manifest")).toHaveText("확인 불가");
  await expect(page.locator(".load-failure")).toHaveCount(0);
});

test("exposes the update history through an accessible native details control", async ({ page }) => {
  await waitForDictionary(page);

  const updateHistory = page.locator("#update-history");
  const updateSummary = updateHistory.locator("summary");

  await expect(updateSummary).toBeVisible();
  await expect(updateHistory).not.toHaveAttribute("open");

  await updateSummary.click();
  await expect(updateHistory).toHaveAttribute("open", "");
  await expect(updateHistory.getByText("v1.1.0 RC")).toBeVisible();
  await expect(updateHistory.locator('time[datetime="2026-03-14"]')).toHaveText("2026.03.14");
  await expect(updateHistory.locator('time[datetime="2026-07-12"]')).toHaveText("2026.07.12");

  await updateSummary.focus();
  await page.keyboard.press("Enter");
  await expect(updateHistory).not.toHaveAttribute("open");
});

test("warns but keeps six base cards when an optional dictionary returns 404", async ({ page }) => {
  await page.route(/\/data\/supplemental-words\.json(?:\?.*)?$/, (route) =>
    route.fulfill({
      status: 404,
      contentType: "text/plain; charset=utf-8",
      body: "Not found"
    })
  );

  await page.goto("/");

  await expect(page.locator(".result-card")).toHaveCount(6);
  await expect(page.locator("#data-warning")).toHaveText(
    "일부 확장 자료를 불러오지 못했지만 기본 영단어 검색은 사용할 수 있습니다."
  );
  await expect(page.locator(".load-failure")).toHaveCount(0);
});

test("warns without showing fatal recovery when optional JSON has an invalid shape", async ({ page }) => {
  await page.route(/\/data\/textbook-expressions\.json(?:\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json; charset=utf-8",
      body: JSON.stringify({ stats: {}, words: null })
    })
  );

  await page.goto("/");

  await expect(page.locator(".result-card")).toHaveCount(6);
  await expect(page.locator("#data-warning")).toHaveText(
    "일부 확장 자료를 불러오지 못했지만 기본 영단어 검색은 사용할 수 있습니다."
  );
  await expect(page.locator(".load-failure")).toHaveCount(0);
});

test("moves focus to the first newly revealed card after the final load-more page", async ({ page }) => {
  await waitForDictionary(page);

  const searchInput = page.getByLabel("검색어");
  await searchInput.fill("kn");
  await expect(page.locator(".result-card")).toHaveCount(6);

  const loadMoreButton = page.getByRole("button", { name: "결과 12개 더 보기" });
  await loadMoreButton.focus();
  await page.keyboard.press("Enter");

  await expect(page.locator(".result-card")).toHaveCount(14);
  await expect(loadMoreButton).toBeHidden();
  await expect(page.locator(".result-card").nth(6)).toBeFocused();
});

test("keeps the mobile first screen compact without horizontal overflow", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Mobile-only layout contract");

  await waitForDictionary(page);
  const updateHistory = page.locator("#update-history");
  const updateSummary = updateHistory.locator("summary");
  await expect(updateSummary).toBeVisible();

  for (const width of [360, 375, 390, 540]) {
    await page.setViewportSize({ width, height: 844 });
    await updateSummary.focus();
    const layout = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      documentHeight: document.documentElement.scrollHeight,
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      searchTop: document.querySelector(".search-panel").getBoundingClientRect().top,
      summary: document.querySelector(".update-history-summary").getBoundingClientRect(),
      eyebrow: document.querySelector(".eyebrow").getBoundingClientRect(),
      title: document.querySelector(".hero h1").getBoundingClientRect(),
      titleLastWordLineCount: (() => {
        const titleText = document.querySelector(".title-text");
        const textNode = titleText.firstChild;
        const lastWordStart = textNode.textContent.lastIndexOf("사전");
        const range = document.createRange();

        range.setStart(textNode, lastWordStart);
        range.setEnd(textNode, lastWordStart + "사전".length);

        return range.getClientRects().length;
      })(),
      titleLineCount: (() => {
        const titleText = document.querySelector(".title-text");
        const textNode = titleText.firstChild;
        const range = document.createRange();

        range.selectNodeContents(textNode);

        return range.getClientRects().length;
      })()
    }));

    expect(layout.horizontalOverflow, `${width}px horizontal overflow`).toBe(false);
    expect(layout.searchTop, `${width}px search panel top`).toBeLessThanOrEqual(320);
    expect(layout.documentHeight, `${width}px document height`).toBeLessThan(5000);
    expect(layout.summary.bottom + 4, `${width}px focus ring and eyebrow`).toBeLessThanOrEqual(layout.eyebrow.top);
    expect(layout.summary.bottom + 4, `${width}px focus ring and title`).toBeLessThanOrEqual(layout.title.top);
    expect(layout.titleLastWordLineCount, `${width}px title last word line count`).toBe(1);
    expect(layout.titleLineCount, `${width}px title line count`).toBe(width <= 390 ? 2 : 1);

    const searchInput = page.getByLabel("검색어");
    const infoDetails = page.locator(".info-details");
    await searchInput.fill("a");
    await expect(page.getByRole("status").filter({ hasText: "총" })).toContainText("2,191");
    await page.getByText("사전 정보 보기").click();
    await expect(infoDetails).toHaveAttribute("open", "");

    const expandedLayout = await page.evaluate(() => {
      const elements = [".search-panel", ".results", ".result-card"]
        .map((selector) => document.querySelector(selector)?.getBoundingClientRect().width ?? 0);

      return {
        clientWidth: document.documentElement.clientWidth,
        horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        elementWidths: elements,
        scrollWidth: document.documentElement.scrollWidth
      };
    });

    expect(expandedLayout.horizontalOverflow, `${width}px overflow after info/search`).toBe(false);
    expect(expandedLayout.scrollWidth, `${width}px document width`).toBeLessThanOrEqual(expandedLayout.clientWidth);
    for (const elementWidth of expandedLayout.elementWidths) {
      expect(elementWidth, `${width}px content width`).toBeLessThanOrEqual(expandedLayout.clientWidth);
    }
    await page.getByText("사전 정보 보기").click();

    await updateSummary.click();
    const overlay = await page.locator(".update-history-panel").evaluate((panel) => {
      const rect = panel.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        clientHeight: document.documentElement.clientHeight,
        clientWidth: document.documentElement.clientWidth,
        left: rect.left,
        right: rect.right,
        top: rect.top
      };
    });

    expect(overlay.top, `${width}px overlay top`).toBeGreaterThanOrEqual(0);
    expect(overlay.left, `${width}px overlay left`).toBeGreaterThanOrEqual(0);
    expect(overlay.right, `${width}px overlay right`).toBeLessThanOrEqual(overlay.clientWidth);
    expect(overlay.bottom, `${width}px overlay bottom`).toBeLessThanOrEqual(overlay.clientHeight);
    await updateSummary.click();
  }
});
