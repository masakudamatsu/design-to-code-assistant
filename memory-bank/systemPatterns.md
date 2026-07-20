# System Patterns

## Core Architecture
The application will be a monolithic Next.js application, containing both the frontend chat interface and the backend services for crawling, embedding, and querying. This integrated approach is suitable for the proof-of-concept and allows for future modularization.

## Web Crawling and Data Ingestion
1.  **Initiation:** A Vercel Cron Job (configured via `vercel.json` and secured with `CRON_SECRET`) triggers the crawling process periodically.
2.  **Crawling:** A Playwright-based crawler discovers article URLs and scrapes only pages matching four hardcoded URL patterns:
    - `https://www.nngroup.com/articles/*`
    - `https://www.smashingmagazine.com/YYYY/MM/*/`
    - `https://css-tricks.com/*/`
    - `https://web.dev/articles/*`
    Rather than starting from each site's root (inefficient given hundreds of non-article pages), the crawler uses **paginated article list pages** as entry points and follows pagination links to discover all articles:
    - **NNGroup**: starts at `https://www.nngroup.com/articles/?asset=articles#articles`, then `?asset=articles&page=2#articles`, etc.
    - **Smashing Magazine**: starts at `https://www.smashingmagazine.com/articles/`, then `/articles/page/2/`, etc.
    - **CSS-Tricks**: starts at `https://css-tricks.com/category/articles/`, then `/category/articles/page/2/`, etc.
    - **web.dev**: starts at `https://web.dev/discover` (contains article links mixed with non-article pages; URL pattern matching filters out non-article URLs — exact strategy TBD).
    The crawler respects `robots.txt` and extracts textual content, `Last-Modified` headers, and each article's **publication date**.
    *   **Per-site URL matching**: A simple string-prefix check can't always distinguish real articles from list/pagination pages — e.g. NNGroup's article list (`/articles/?asset=articles...`) shares the same `/articles/` prefix as real articles (`/articles/some-slug/`). `crawlPage`/`crawlWebsite` accept either a plain prefix string (legacy behavior) or a predicate function per site (`ArticleUrlMatcher`), so each site can implement precise matching logic (e.g. NNGroup's matcher checks path-segment count instead of just the prefix).
    *   **Content-matching vs. link-scope are deliberately different strictness levels**: the per-site matcher above only gates *content scraping* (`targetSubdirectory`). A separate `linkScope` option (also string-or-function) independently controls which discovered links get *enqueued* at all — this must stay broader than the content-matcher, since pagination links (e.g. NNGroup's `?page=2`) live on list/pagination URLs that the content-matcher intentionally excludes, but link discovery still needs to follow them to reach further pages of articles.
    *   **NNGroup's `#articles` hash fragment is functionally required, not just an anchor**: confirmed via manual smoke test (2026-07-07) that omitting `#articles` from the entry URL (i.e. using `.../articles/?asset=articles` alone) causes the page to render only a short sidebar list of articles instead of the full paginated listing — the fragment appears to gate which client-side view renders. Always keep it in `nngroupSiteConfig.entryUrl`.
    *   **Per-site config object (`SiteConfig`, `src/lib/sites/types.ts`)**: rather than extending the old single-site, env-var-driven target (`NEXT_PUBLIC_TARGET_URL`/`_SUBDIRECTORY`), each site is assembled into one declarative object — `name`, `entryUrl`, `isArticleUrl`, `linkScope?`, `removeQueryParams?`, `extractPublicationDate` (e.g. `nngroupSiteConfig` in `src/lib/sites/nngroup.ts`). The `/api/ingest` GET route (cron-triggered) consumes this directly; `POST` intentionally stays generic/env-var-driven since `tests/e2e/ingest.spec.ts` depends on that generic behavior.
    *   **Browser Management**: The system uses a conditional loader to handle environment differences. Locally, it uses standard Playwright for debugging and speed. In production (Vercel), it uses `@sparticuz/chromium` and `playwright-core` to stay within serverless size and binary constraints.
    *   **Progress Tracking**: The crawler provides real-time logging of ingestion progress (processed vs. total discovered URLs) to provide visibility during long-running tasks.
3.  **Smart Ingestion Strategy:**
    - **Tracking:** A `crawled_pages` table stores the `url`, `last_modified` header, and `content_hash` for every processed page.
    - **Date Check:** Before processing, the system checks if the `Last-Modified` header matches the stored value. If it matches, the page is skipped.
    - **Checksum Check:** If the date differs (or is missing), the system computes a SHA-256 hash of the page content. If this hash matches the stored `content_hash`, the page is skipped to save embedding costs.
    - **Re-embedding:** Only if both checks fail (implying new or changed content) does the system generate embeddings using the Hugging Face Inference API.
    - **URL Pattern Matching**: A page is scraped and ingested only if its URL matches one of the four hardcoded article patterns. Pages outside these patterns are followed for link discovery but their content is not ingested.
    - **Redundant Redirect Skip**: If a redirect lands on a URL that has already been visited, the system skips scraping that page.
    - **URL Normalization & Deduplication**: Discovered links are stripped of query parameters to prevent duplicate ingestion of the same content reachable via multiple tracking URLs (e.g., `?utm_source=...`).
    - **Set-based Queue**: The URL queue is implemented as a `Set` to automatically handle duplicate URL discovery and provide accurate progress metrics.
4.  **Storage:**
    - **Embeddings:** Stored in the `documents` table (pgvector).
    - **Publication Date:** Stored as a column on the `documents` table, passed to the LLM as context for recency-based source selection.
    - **State:** Page metadata is updated in the `crawled_pages` table.
    - **Deduplication:** Existing embeddings for the URL are deleted before inserting new ones.
- **Configurable Text Splitting:** The ingestion process uses `RecursiveCharacterTextSplitter` with a hierarchical list of separators. These can be overridden via the `TEXT_SEPARATORS` environment variable (JSON array format), allowing for language-specific optimization (e.g., using `。` instead of `. ` for Japanese).

## Query and Response Flow
1.  **User Input:** The user sends a question through the Next.js frontend.
2.  **Embedding:** The backend creates an embedding of the user's question using the Hugging Face Inference API.
3.  **Vector Search:** The backend queries the Supabase pgvector database (using 1024-dimension vectors) to find the most relevant text chunks.
    - **Parameters:** It uses a `match_threshold` of 0.5 and retrieves the top 10 matches to ensure diversity and inclusion of specific but lower-ranked documents (e.g. lists of names).
4.  **LLM Prompting:** The user's question, the chat history, and the retrieved text chunks are formatted into a prompt for the `gpt-oss-20b` model hosted on Hugging Face (OpenAI-compatible endpoint).
    - **System Prompt:** Instructs the LLM to (a) cite sources with Markdown links including publication dates — format `[Title (YYYY-MM-DD)](URL)`, or `[Title (n.d.)](URL)` when the date is unknown (standard academic convention for an undated source) — (b) prefer more recent articles when sources conflict or overlap, and (c) attribute information strictly to the provided chunk's source URL.
    - **`publication_date` is injected at query time, not ingestion time**: `src/lib/ai.ts`'s `getRelevantContext` prepends a `Date: ${doc.publication_date ?? "Unknown"}` line to each excerpt when formatting `match_documents` results, rather than baking it into `content` during ingestion (`ingestion.ts`'s Context Enrichment step still only adds `Title:`/`URL:`). This is deliberate: the smart-ingestion diff (see above) checksums *raw scraped page content*, not the enriched string, so an ingestion-time format change would silently not apply to already-ingested rows unless forced through a re-crawl. Query-time injection works immediately against existing data.
5.  **Streaming Response:** The response from the LLM is streamed back to the user interface using the Vercel AI SDK, providing a real-time, interactive experience.

## Testing Patterns
- **Parallel E2E Testing:** To avoid database collisions in parallel workers (where multiple tests might ingest data for the same URL simultaneously), we inject **unique identifiers** into both the ingested content and the test query. This ensures that the RAG retrieval finds the specific document ingested by that worker, even if other workers have ingested similar content.
- **Database Safety & Cleanup:**
    - **Principle**: Tests must leave the database in the same state they found it.
    - **Cleanup Rule**: When adding a new database table, all integration/E2E tests that write to the database must be updated to clean up that new table in their `afterAll` hooks.
    - **Targeted Deletion**: Always use targeted delete commands (e.g., `.eq("url", testUrl)` or `.like("url", "domain%")`) rather than wiping entire tables (e.g., `.neq("id", -1)`). This protects development data and allows tests to run safely in shared environments.
