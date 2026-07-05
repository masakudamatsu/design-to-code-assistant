import { test, expect, chromium, Browser } from "@playwright/test";
import {
  extractNNGroupPublicationDate,
  isNNGroupArticleUrl,
} from "@/lib/sites/nngroup";
import { crawlWebsite, PageData } from "@/lib/crawler";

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

test.describe("crawlWebsite() with real NNGroup functions", () => {
  test("should restrict scraping to real articles, extract publication dates, and never enqueue links outside /articles/", async () => {
    const crawledPages: PageData[] = [];
    const entryUrl = "https://www.nngroup.com/articles/?asset=articles";

    const visited = await crawlWebsite(
      entryUrl,
      6,
      async (page) => {
        crawledPages.push(page);
      },
      isNNGroupArticleUrl,
      false,
      {
        extractPublicationDate: extractNNGroupPublicationDate,
        linkScope: "https://www.nngroup.com/articles/",
      },
    );

    // The entry (list/pagination) page is always visited as the crawl seed,
    // but it is not itself a real article, so its content should be skipped.
    const listPage = crawledPages.find((page) => page.url === entryUrl);
    expect(listPage?.content).toBeNull();
    expect(listPage?.publicationDate).toBeUndefined();

    // At least one real article should have been discovered (via linkScope)
    // and scraped (via isNNGroupArticleUrl), with a real extracted date.
    const articlePages = crawledPages.filter((page) =>
      isNNGroupArticleUrl(page.url),
    );
    expect(articlePages.length).toBeGreaterThan(0);
    for (const article of articlePages) {
      expect(article.content).not.toBeNull();
      expect(article.publicationDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }

    // linkScope should have kept every visited URL within /articles/ —
    // nothing from /topic/, /consulting/, /training/, etc. should appear.
    const outOfScopeVisited = Array.from(visited).some(
      (url) => !url.startsWith("https://www.nngroup.com/articles/"),
    );
    expect(outOfScopeVisited).toBe(false);
  });
});
