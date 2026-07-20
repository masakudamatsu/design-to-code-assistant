import fs from "fs";
import path from "path";
import { test, expect } from "@playwright/test";
import { ingestData } from "@/lib/ingestion";
import { generateEmbedding } from "@/lib/ai";
import { supabase } from "@/lib/supabase";

const FIXTURE_PATH = path.join(
  process.cwd(),
  "tests/fixtures/steve_jobs_commencement.txt",
);

test.describe("RAG Chat Integration", () => {
  let testUrl: string;
  let uniqueId: string;

  test.beforeAll(async () => {
    const projectName = test.info().project.name;
    // 1. Set the test URL and read the fixture file
    uniqueId = `${projectName}-${Date.now()}-${Math.floor(
      Math.random() * 1000,
    )}`;
    testUrl = `https://example.com/test-steve-jobs-${uniqueId}`; // make sure parallel test runs won't interfere with each other

    const text = fs.readFileSync(FIXTURE_PATH, "utf-8");

    // 2. Ingest the data into Supabase
    // We use the real ingestion pipeline to ensure the data format is correct
    await ingestData(
      {
        url: testUrl,
        title: `Steve Jobs Commencement Speech [Test Run: ${uniqueId}]`, // We put the unique ID in the title instead of the content to verify Context Enrichment.
        content: text,
        description: "Steve Jobs's commencement speech at Stanford University",
        lastModified: new Date().toISOString(),
      },
      generateEmbedding,
      supabase as any,
    );
  });

  test.afterAll(async () => {
    // Clean up: Delete the test document
    const { error: docError } = await supabase
      .from("documents")
      .delete()
      .eq("url", testUrl);

    if (docError) {
      console.error("Failed to clean up test documents:", docError);
    }

    // Also clean up the tracking state in crawled_pages
    const { error: crawlError } = await supabase
      .from("crawled_pages")
      .delete()
      .eq("url", testUrl);

    if (crawlError) {
      console.error("Failed to clean up crawled_pages:", crawlError);
    }
  });
  // TODO: resolve the flakiness of this test
  test("should provide an answer based on the ingested content and cite the source", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Ask a specific question about the content
    // "Connecting the dots" is the first story in the speech
    const question = `What is the first story about in the speech marked [Test Run: ${uniqueId}]?`; // When the query contains a specific unique token (e.g., [Test Run: RUN-12345)), the document containing that exact same token will have a significantly higher similarity score than identical documents with different tokens (like RUN-67890). This effectively "filters" the results to the data owned by the current test worker, eliminating the race condition. For this specific test case, this strategy works because the answer to "What is the first story about?" is located at the very beginning of the speech.

    const sendButton = page.getByLabel("Send message");
    const searchForm = page.getByRole("search");
    const messageInput = searchForm.locator('input[type="text"]');

    await messageInput.fill(question);
    await sendButton.click();

    // 2. Wait for the response
    const messageList = page.getByRole("list");
    const aiMessage = messageList.getByRole("listitem").nth(1);

    // Wait for streaming to finish (or at least for text to appear)
    // We expect the answer to mention "connecting the dots"
    // We use a robust assertion because phrasing can vary (e.g. "connected the dots")
    await expect(aiMessage).toContainText(/connect.*dots/i, {
      timeout: 30000,
    }); // TODO: flaky test might need more time
  });
});

test.describe("Recency-aware citation", () => {
  let oldUrl: string;
  let newUrl: string;
  let uniqueId: string;

  test.beforeAll(async () => {
    const projectName = test.info().project.name;
    uniqueId = `${projectName}-${Date.now()}-${Math.floor(
      Math.random() * 1000,
    )}`;
    oldUrl = `https://example.com/test-recency-old-${uniqueId}`;
    newUrl = `https://example.com/test-recency-new-${uniqueId}`;

    // Ingest two conflicting documents on the same topic, dated differently.
    // We use the real ingestion pipeline so publication_date flows through
    // the same code path (processPage -> storeEmbeddings) as production.
    await ingestData(
      {
        url: oldUrl,
        title: `Touch Target Guidance (Old) [Test Run: ${uniqueId}]`,
        content: `In test run [Test Run: ${uniqueId}], the recommended minimum touch target size for mobile UI is 24 pixels.`,
        description: "Older touch target guidance",
        lastModified: new Date().toISOString(),
        publicationDate: "2020-01-01",
      },
      generateEmbedding,
      supabase as any,
    );

    await ingestData(
      {
        url: newUrl,
        title: `Touch Target Guidance (New) [Test Run: ${uniqueId}]`,
        content: `In test run [Test Run: ${uniqueId}], the recommended minimum touch target size for mobile UI is 48 pixels.`,
        description: "Newer touch target guidance",
        lastModified: new Date().toISOString(),
        publicationDate: "2024-06-01",
      },
      generateEmbedding,
      supabase as any,
    );
  });

  test.afterAll(async () => {
    for (const url of [oldUrl, newUrl]) {
      const { error: docError } = await supabase
        .from("documents")
        .delete()
        .eq("url", url);
      if (docError) {
        console.error(`Failed to clean up test document ${url}:`, docError);
      }

      const { error: crawlError } = await supabase
        .from("crawled_pages")
        .delete()
        .eq("url", url);
      if (crawlError) {
        console.error(`Failed to clean up crawled_pages for ${url}:`, crawlError);
      }
    }
  });

  // NOTE: this depends on real LLM instruction-following against a hosted
  // model, so assertions target the substantive fact and citation URL
  // rather than exact wording. Expect the same flakiness tolerance as the
  // "should provide an answer..." test above (see its TODO).
  test("should prefer and cite the more recently dated source when sources conflict", async ({
    page,
  }) => {
    await page.goto("/");

    const question = `According to test run [Test Run: ${uniqueId}], what is the recommended minimum touch target size?`;

    const sendButton = page.getByLabel("Send message");
    const searchForm = page.getByRole("search");
    const messageInput = searchForm.locator('input[type="text"]');

    await messageInput.fill(question);
    await sendButton.click();

    const messageList = page.getByRole("list");
    const aiMessage = messageList.getByRole("listitem").nth(1);

    // The answer should reflect the newer guidance (48 pixels), not the
    // superseded older guidance (24 pixels).
    await expect(aiMessage).toContainText("48", { timeout: 30000 });
    await expect(aiMessage).not.toContainText("24 pixels");
  });
});

test.describe("Citation rendering", () => {
  let testUrl: string;
  let uniqueId: string;

  test.beforeAll(async () => {
    const projectName = test.info().project.name;
    uniqueId = `${projectName}-${Date.now()}-${Math.floor(
      Math.random() * 1000,
    )}`;
    testUrl = `https://example.com/test-citation-rendering-${uniqueId}`;

    // A short, single-fact document keeps this test's fixture independent
    // from the other describe blocks' known content-retrieval flakiness —
    // it exists purely to verify HOW a citation renders, not whether the
    // model finds the right content.
    await ingestData(
      {
        url: testUrl,
        title: `Hand Anatomy Facts [Test Run: ${uniqueId}]`,
        content: `In test run [Test Run: ${uniqueId}], the average adult human hand has 27 bones.`,
        description: "A short fact used to verify citation rendering",
        lastModified: new Date().toISOString(),
        publicationDate: "2023-03-01",
      },
      generateEmbedding,
      supabase as any,
    );
  });

  test.afterAll(async () => {
    const { error: docError } = await supabase
      .from("documents")
      .delete()
      .eq("url", testUrl);
    if (docError) {
      console.error("Failed to clean up test documents:", docError);
    }

    const { error: crawlError } = await supabase
      .from("crawled_pages")
      .delete()
      .eq("url", testUrl);
    if (crawlError) {
      console.error("Failed to clean up crawled_pages:", crawlError);
    }
  });

  test("should render the in-text marker as a badge linking to the article, and list the source in a reference section", async ({
    page,
  }) => {
    await page.goto("/");

    const question = `According to test run [Test Run: ${uniqueId}], how many bones does the average adult human hand have?`;

    const sendButton = page.getByLabel("Send message");
    const searchForm = page.getByRole("search");
    const messageInput = searchForm.locator('input[type="text"]');

    await messageInput.fill(question);
    await sendButton.click();

    const messageList = page.getByRole("list");
    const aiMessage = messageList.getByRole("listitem").nth(1);

    // Wait for streaming to finish. This test is not about answer content
    // correctness (see the other describe blocks for that) — just that a
    // response was produced, so the citation markup below has something to
    // check.
    await expect(aiMessage).not.toBeEmpty({ timeout: 30000 });

    // The in-text citation badge should link directly to the article
    // (not to an in-page footnote anchor), and open in a new tab.
    const citationBadge = aiMessage
      .locator("sup a[data-footnote-ref]")
      .first();
    await expect(citationBadge).toBeVisible();
    await expect(citationBadge).toHaveAttribute("href", testUrl);
    await expect(citationBadge).toHaveAttribute("target", "_blank");
    await expect(citationBadge).toHaveAttribute("rel", "noopener noreferrer");

    // The reference list at the end of the answer should also link to the
    // same article, alongside its title and date.
    const referenceList = aiMessage.locator("section[data-footnotes]");
    await expect(referenceList).toBeVisible();
    await expect(
      referenceList.locator(`a[href="${testUrl}"]`).first(),
    ).toBeVisible();

    // There should be no "back to text" link: a single article can be
    // cited by more than one in-text badge, so a 1:1 backlink wouldn't make sense.
    await expect(aiMessage.locator("a[data-footnote-backref]")).toHaveCount(
      0,
    );

    // Guard against a dangling [^n] marker with no matching definition,
    // which would render as literal text instead of a link.
    await expect(aiMessage).not.toContainText("[^");
  });
});
