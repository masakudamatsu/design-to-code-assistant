# Active Context

## Starting Point
This project is forked from `site-search-chatbot`. The following features are **inherited and working**:
- Full Next.js application (frontend + backend)
- Playwright-based web crawler with smart ingestion (Last-Modified headers + SHA-256 checksums)
- Streaming chat interface with RAG (retrieval-augmented generation)
- Supabase pgvector storage (1024-dim vectors, BAAI/bge-m3 embeddings via Hugging Face)
- LLM hosted on Hugging Face (`openai/gpt-oss-20b`, OpenAI-compatible endpoint)
- Vercel Cron Job configured in `vercel.json` (but see Known Issues below for stability)
- Row Level Security on Supabase tables
- Playwright E2E and integration test suite

## Inherited Known Issues
- **Vercel Crawler Stability**: The crawler crashes on Vercel after the first page ("Target page, context or browser has been closed"). Likely stems from serverless memory limits or Chromium instability during multi-page navigation. This means automated ingestion via Vercel Cron Job does not currently work in production.
- **Safari/Firefox UI Freezing**: React Markdown rendering can occupy the main thread, causing UI lag during streaming in Safari and occasional timeouts in Firefox E2E tests.
- **E2E Database Assertion Flakiness**: Assertions for database state in `tests/e2e/ingest.spec.ts` are occasionally flaky due to replication lag and have been temporarily commented out.
- **E2E Mocking Limits**: The success assertion in `tests/e2e/error-handling.spec.ts` is commented out because mocking the Vercel AI SDK stream protocol for retried requests is unreliable in the test environment.

## Inherited Learnings
- **`innerText` vs. manual DOM traversal**: Browser-native `innerText` is superior for preserving semantic proximity in complex web layouts. Manual traversal leads to flattened text and LLM hallucinations.
- **Header marker injection**: Injecting `# ` markers into headings before `innerText` extraction did not improve answer quality. Reverted to pure `innerText`.
- **Splitter overlap across hard separators**: `RecursiveCharacterTextSplitter` does not carry overlap across `\n\n` boundaries, which is acceptable — semantic purity at section boundaries outweighs forced overlap.

## New Work Remaining (in recommended order)

**Step 1 — Multi-site crawler + publication date extraction**, broken into sub-tasks:

1. **DB schema change**: Add `publication_date` column to the `documents` table. Must come first — the column needs to exist before any crawl can write to it. — ✅ **Done (2026-07-05)**: Added `publication_date date` (nullable) to `documents` in `supabase/documents.sql`, and to the `match_documents` RPC's return table/select list in `supabase/match_documents.sql`. Verified via new integration test `tests/vitest/documents-schema.spec.ts` (inserts a row with `publication_date` directly via the Supabase client and confirms `match_documents` returns it). Scope was deliberately narrow: extraction/population logic (threading `publication_date` through `PageData` → `ProcessedChunk`/`EmbeddingData` → `storeEmbeddings` in `src/lib/ingestion.ts`, and surfacing it in `src/lib/ai.ts`'s `getRelevantContext`) is still unimplemented and belongs to sub-task 2 below.
2. **Crawl and ingest NNGroup articles** (`https://www.nngroup.com/articles/*`) — ✅ **Done (2026-07-07)**: Entry point is the paginated article list (see `systemPatterns.md`). Full step-by-step plan and status tracked in `plans/design-to-code-assistant/crawl-nngroup-articles.md` (all 5 subtasks complete). `isNNGroupArticleUrl`/`extractNNGroupPublicationDate` (`src/lib/sites/nngroup.ts`) implement NNGroup-specific URL matching (reads NNGroup's `#gaDataPubDate` analytics element for the date — see `techContext.md`) and publication-date extraction; `crawlPage`/`crawlWebsite` (`src/lib/crawler.ts`) were generalized to accept a per-site `ArticleUrlMatcher`, an `extractPublicationDate` hook, and a `linkScope` link-filtering option; `publicationDate` now threads through `src/lib/ingestion.ts` into `storeEmbeddings`'s insert row; the `/api/ingest` GET route now uses the assembled `nngroupSiteConfig` (`src/lib/sites/types.ts`'s `SiteConfig` shape) directly instead of the old generic env-var-driven target (`POST` is unchanged — still generic, used by `tests/e2e/ingest.spec.ts`). Verified via a manual smoke test: local dev server, `CRAWL_LIMIT=10`, a real cron-authenticated `GET /api/ingest` call, confirmed resulting `documents` rows have correctly formatted `publication_date` values. That smoke test also caught a real bug, since fixed: NNGroup's entry URL needs the `#articles` hash fragment (`.../articles/?asset=articles#articles`) — without it the page renders only a short sidebar list instead of the full paginated article listing (see `systemPatterns.md`).
3. **Crawl and ingest Smashing Magazine articles** (`https://www.smashingmagazine.com/YYYY/MM/*/`): Same approach, different pagination URL format and date markup.
4. **Crawl and ingest CSS-Tricks articles** (`https://css-tricks.com/*/`): Same approach.
5. **Crawl and ingest web.dev articles** (`https://web.dev/articles/*`): Trickiest of the four — the `/discover` entry point mixes article and non-article links, so URL pattern matching must filter aggressively. Do last to benefit from patterns established in sub-tasks 2–4.
6. **Fix the Vercel crawler stability bug** (crashes after first page): Do last within this step — doesn't block local development or testing of sub-tasks 1–5, and the fix will be cleaner once the multi-site crawler architecture is settled.

**Step 2 — Recency-aware LLM prompting** (depends on Step 1: publication dates must exist in the DB first)
- Update the system prompt to prefer recent articles, resolve contradictions in favor of the newer source, and include publication dates in citations

**Step 3 — Syntax highlighting** (independent UI change; no backend dependency)
- Add a syntax highlighting library (e.g. `rehype-highlight` via `react-markdown`) for code blocks in AI responses

**Step 4 — Vercel deployment verification** (final end-to-end production smoke test once all features are in place)
