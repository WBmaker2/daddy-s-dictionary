import { expect, test } from "@playwright/test";

test("dictionary search renders within the 200ms budget", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".result-card")).toHaveCount(6);

  await page.evaluate(() => performance.clearMarks());
  await page.getByLabel("검색어").fill("is");
  await expect(page.locator(".result-card").first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => performance.getEntriesByName("dictionary-results-rendered", "mark").length))
    .toBeGreaterThan(0);

  const measurement = await page.evaluate(() => {
    const starts = performance.getEntriesByName("dictionary-search-start", "mark");
    const rendered = performance.getEntriesByName("dictionary-results-rendered", "mark");
    const start = starts.at(-1);
    const end = rendered.find((entry) => entry.startTime >= (start?.startTime ?? Infinity));
    if (!start || !end) {
      throw new Error("Search performance marks are missing");
    }
    return { duration: end.startTime - start.startTime, start: start.startTime, end: end.startTime };
  });

  expect(measurement.end).toBeGreaterThanOrEqual(measurement.start);
  expect(measurement.duration).toBeLessThanOrEqual(200);
});
