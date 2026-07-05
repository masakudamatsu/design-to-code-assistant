import { test, expect, chromium, Browser } from "@playwright/test";
import { extractNNGroupPublicationDate } from "@/lib/sites/nngroup";

test.describe("extractNNGroupPublicationDate()", () => {
  let browser: Browser;

  test.beforeAll(async () => {
    browser = await chromium.launch();
  });

  test.afterAll(async () => {
    await browser.close();
  });

  test("should extract the Updated date when an article has been revised", async () => {
    const page = await browser.newPage();
    await page.goto(
      "https://www.nngroup.com/articles/ten-usability-heuristics/",
    );
    const result = await extractNNGroupPublicationDate(page);
    await page.close();

    expect(result).toBe("2024-01-30");
  });

  test("should extract the original publish date when an article has no update", async () => {
    const page = await browser.newPage();
    await page.goto("https://www.nngroup.com/articles/journey-mapping-101/");
    const result = await extractNNGroupPublicationDate(page);
    await page.close();

    expect(result).toBe("2018-12-09");
  });

  test("should return undefined when no date element is present", async () => {
    const page = await browser.newPage();
    await page.setContent("<html><body>no date here</body></html>");
    const result = await extractNNGroupPublicationDate(page);
    await page.close();

    expect(result).toBeUndefined();
  });
});
