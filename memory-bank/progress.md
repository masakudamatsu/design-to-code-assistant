# Progress

## What Works
- The project's memory bank is fully initialized with a detailed brief, context, and technical patterns.
- A comprehensive set of `.clinerules` has been established to guide development, including specific rules for planning, in-task workflows, and technology usage.
- A fully initialized Next.js application using the `src` directory structure and TypeScript path aliases.
- A complete Playwright configuration for end-to-end testing, integrated with the Next.js development server.
- A successful TDD cycle verifying the homepage title and a fully configured Tailwind CSS setup.
- A complete, client-side chat interface that matches the Claude AI aesthetic.
- A fully functional, end-to-end streaming chat feature:
    - A backend API route at `/api/chat` that handles requests.
    - Integration with the Vercel AI SDK (`useChat`, `streamText`) for state management and streaming.
    - Connection to an open-source LLM (`gpt-oss-20b`) hosted on Hugging Face (OpenAI-compatible endpoint).
    - Frontend components capable of rendering streamed Markdown responses, including tables, thanks to `react-markdown` and `@tailwindcss/typography`.
- A complete, multi-stage loading indicator (`Stop Generating` button, typing indicator, and blinking cursor) to provide user feedback during response generation.
- A robust web crawler implementation (`src/lib/crawler.ts`) that can:
    - Recursively crawl a website starting from a given URL.
    - Extract text content, prioritizing the `<main>` element.
    - Discover and follow internal links within the same origin while ignoring URL fragments.
    - Filter out links with non-HTML extensions (PDFs, images, etc.).
    - **Subdirectory Restriction**: Optionally restricts content scraping to a specific path (configurable via `NEXT_PUBLIC_TARGET_URL_SUBDIRECTORY`) while maintaining full-domain link discovery.
    - **URL Normalization**: Optionally strips query strings from discovered links (configurable via `REMOVE_QUERY_PARAMS`) to prevent duplicate ingestion of tracked URLs.
    - Extract page metadata (title, description, Last-Modified header).
    - Handle HTTP redirects and avoid duplicate processing.
    - Fail fast on slow pages (10s timeout reduced from 30s).
    - **Performance Optimization**: Skips off-origin redirected pages and already-visited redirects *before* content scraping to save time and resources.
    - **Queue Efficiency**: Uses a `Set` for the URL queue to prevent duplicate entries and ensure accurate progress tracking.
- A smart data ingestion pipeline (`src/lib/ingestion.ts`) that:
    - Splits page content into chunks (`processPage`).
    - Generates embeddings for each chunk (`generateEmbeddings`).
    - Stores the data in the database (`storeEmbeddings`).
    - Orchestrates the full process (`ingestData`).
    - Optimizes updates by skipping unchanged pages (Date check & SHA-256 Checksum).
    - Safely handles small token context models (512 tokens) by using 500-character chunks.
    - Tracks ingestion state in the `crawled_pages` database table.
- A secured, automated ingestion API (`/api/ingest`) that:
    - Connects the web crawler to the Supabase/AI pipeline.
    - Supports `GET` requests for Vercel Cron Jobs.
    - Requires `Authorization: Bearer <CRON_SECRET>`.
    - `GET` (cron-triggered) crawls NNGroup via the fixed `nngroupSiteConfig` (`src/lib/sites/nngroup.ts`); `POST` remains generic and env-var-driven (`NEXT_PUBLIC_TARGET_URL_SUBDIRECTORY`, `REMOVE_QUERY_PARAMS`), used by `tests/e2e/ingest.spec.ts`. Both configurable via `CRAWL_LIMIT`.
- Scheduled daily ingestion configured via `vercel.json`.
- Standardized test scripts in `package.json` (`test:vitest`, `test:playwright`, `test:regression`).
- Comprehensive documentation in `README.md` for local testing, Supabase initialization, and production deployment.
- **Answer Quality Enhancement (Text Splitting & Context Enrichment)**:
    -   Implemented a **Configurable Text Splitting** system using the `TEXT_SEPARATORS` environment variable.
    -   Upgraded default separators to `["\n\n", "\n", ". ", " ", ""]` to ensure chunks break at semantic boundaries (sentences) rather than mid-sentence words.
    -   Every text chunk now contains its source Page Title and URL, resolving context fragmentation and improving retrieval accuracy.
- **RAG Prompt Optimization**: Streamlined the context format by removing redundant headers and instructing the LLM to use internal metadata for accurate citations.
- **Production Deployment Readiness**: 
    - Exposed critical configurations (Target URL, Chat Model) via `NEXT_PUBLIC_` environment variables for visibility and reusability.
    - Implemented a reusable `MetadataDisplay` component to show the active search source and model in the UI.
    - Added `noindex, nofollow` metadata to prevent search engine indexing of the test site.
    - Updated documentation and tests to support dynamic production environments and privacy settings.
    - Fixed Chromium browser execution for Vercel by implementing a conditional loader using `@sparticuz/chromium`.
    - Migrated to `intfloat/multilingual-e5-large-instruct` (1024 dims) to replace deprecated models, and implemented dynamic model configuration via environment variables.
    - Restructured database setup into organized SQL scripts (`supabase/documents.sql`, etc.) and updated them for the 1024-dimension requirement.
    - Improved crawler logging with real-time progress indicators.
    - Resolved ingestion authentication issues and implemented strict origin checking for crawler redirects.
    - Optimized chunking strategy (300 chars) for the 512-token limit of the multilingual-e5 model.
    - Implemented "Last crawled" date display on the frontend, backed by a new `crawl_status` database table.
    - Enhanced the date display to include localized hours and minutes with hydration safety.
- **`publication_date` DB schema (2026-07-05)**: Added a nullable `publication_date date` column to the `documents` table (`supabase/documents.sql`) and to the `match_documents` RPC's return signature/select list (`supabase/match_documents.sql`). Schema-only — no ingestion or query code populates/reads it yet (see "What's Left to Build" below).
- **NNGroup-specific crawling, done (2026-07-07)**: 
    - `isNNGroupArticleUrl` and `extractNNGroupPublicationDate` (`src/lib/sites/nngroup.ts`) implement NNGroup-specific URL matching and publication-date extraction; 
    - `crawlPage`/`crawlWebsite` (`src/lib/crawler.ts`) were generalized to accept a per-site `ArticleUrlMatcher` (string prefix or predicate function) instead of only a string prefix, a per-site `extractPublicationDate` hook, and a `linkScope` option that filters which discovered links get enqueued at all (see `systemPatterns.md` for why content-matching and link-scope needed different strictness); 
    - `publicationDate` now threads through `src/lib/ingestion.ts` into `storeEmbeddings`'s insert row; 
    - `/api/ingest`'s GET route uses the assembled `nngroupSiteConfig` (`src/lib/sites/types.ts`'s `SiteConfig` shape) directly. 
    - Verified end-to-end via a manual smoke test (small `CRAWL_LIMIT`, real cron-authenticated `GET /api/ingest` call, confirmed correctly formatted `publication_date` values in Supabase).

## What's Left to Build
(Reordered 2026-07-07 — see `activeContext.md`'s "Execution-order note" for why items 1 and 3 below were split out of strict roadmap order.)

1. **Recency-aware LLM prompting — lightweight pass (next up)**: NNGroup's `publication_date` is fully wired through storage (extraction → `processPage` → `storeEmbeddings`, confirmed in the 2026-07-07 smoke test), but `src/lib/ai.ts`'s `getRelevantContext` still only forwards `content` — wire `publication_date` through into the prompt/citations, and update the system prompt to prefer recent articles when sources conflict. Done now, ahead of the remaining multi-site crawler work, to validate the full pipeline end-to-end on real data before replicating the crawler pattern three more times.
2. **Multi-site crawler**: `crawlPage`/`crawlWebsite` now support the per-site matcher/hook/link-scope mechanism needed for this (see "NNGroup-specific crawling" above), proven out end-to-end for NNGroup. Still to do: apply the same pattern (a matcher + date extractor per site, following `src/lib/sites/nngroup.ts` as the template) to Smashing Magazine, CSS-Tricks, and web.dev.
3. **Recency-aware LLM prompting — full revisit**: once Smashing Magazine, CSS-Tricks, and web.dev are all ingested, revisit to confirm recency-aware prompting and citations still work correctly at full scale, across all four sources.
4. **Syntax highlighting**: Add a syntax highlighting library for code blocks in AI responses.
5. **Vercel deployment verification**: End-to-end verification in production, including fixing the inherited Vercel crawler stability issue.

## Known Issues (in the order of importance)
- **Vercel Crawler Stability**: The browser-based crawler crashes on Vercel after processing the first page ("Target page, context or browser has been closed"). This likely stems from serverless resource limits (memory) or environment-specific Chromium instability during multi-page navigations.
- **Safari/Firefox UI Freezing**: React Markdown rendering can occupy the main thread, causing UI lag during streaming in Safari and occasional timeouts in Firefox E2E tests (`tests/e2e/chat.spec.ts`).
- **CI Flakiness**: E2E assertions for database state (`tests/e2e/ingest.spec.ts`) are occasionally flaky due to replication lag and have been temporarily commented out.
- **E2E Mocking Limits**: The success assertion in `tests/e2e/error-handling.spec.ts` is currently commented out because mocking the Vercel AI SDK stream protocol for retried requests is unreliable in the test environment, although request interception confirms the retry logic is functioning.
- **`crawlWebsite()` Vitest Mocking Limitation**: `crawlWebsite` calls the unexported `getBrowser()` internally, which isn't reliably mockable via `vi.mock("playwright", ...)` (see `techContext.md` for the confirmed failure mode — a mocked test silently launched a real browser against a fake URL). This restricts `crawlWebsite`'s testing strategy to real Playwright integration tests only; Vitest unit tests are not a viable option for this function, unlike `crawlPage`/`extractLinks`.
