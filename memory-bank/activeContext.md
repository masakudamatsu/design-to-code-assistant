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

**Execution-order note (2026-07-07):** Step 2 was originally sequenced after all of Step 1 completed. We've since split it into two passes and moved the first pass ahead of Step 1's remaining sub-tasks (3–6) — see **Step 2a** below for the rationale.

**Step 1 — Multi-site crawler + publication date extraction**, broken into sub-tasks:

1. **DB schema change**: Add `publication_date` column to the `documents` table. Must come first — the column needs to exist before any crawl can write to it. — ✅ **Done (2026-07-05)**: Added `publication_date date` (nullable) to `documents` in `supabase/documents.sql`, and to the `match_documents` RPC's return table/select list in `supabase/match_documents.sql`. Verified via new integration test `tests/vitest/documents-schema.spec.ts` (inserts a row with `publication_date` directly via the Supabase client and confirms `match_documents` returns it). Scope was deliberately narrow: extraction/population logic (threading `publication_date` through `PageData` → `ProcessedChunk`/`EmbeddingData` → `storeEmbeddings` in `src/lib/ingestion.ts`, and surfacing it in `src/lib/ai.ts`'s `getRelevantContext`) is still unimplemented and belongs to sub-task 2 below.
2. **Crawl and ingest NNGroup articles** (`https://www.nngroup.com/articles/*`) — ✅ **Done (2026-07-07)**: Entry point is the paginated article list (see `systemPatterns.md`). `isNNGroupArticleUrl`/`extractNNGroupPublicationDate` (`src/lib/sites/nngroup.ts`) implement NNGroup-specific URL matching (reads NNGroup's `#gaDataPubDate` analytics element for the date — see `techContext.md`) and publication-date extraction; `crawlPage`/`crawlWebsite` (`src/lib/crawler.ts`) were generalized to accept a per-site `ArticleUrlMatcher`, an `extractPublicationDate` hook, and a `linkScope` link-filtering option; `publicationDate` now threads through `src/lib/ingestion.ts` into `storeEmbeddings`'s insert row; the `/api/ingest` GET route now uses the assembled `nngroupSiteConfig` (`src/lib/sites/types.ts`'s `SiteConfig` shape) directly instead of the old generic env-var-driven target (`POST` is unchanged — still generic, used by `tests/e2e/ingest.spec.ts`). Verified via a manual smoke test: local dev server, `CRAWL_LIMIT=10`, a real cron-authenticated `GET /api/ingest` call, confirmed resulting `documents` rows have correctly formatted `publication_date` values. That smoke test also caught a real bug, since fixed: NNGroup's entry URL needs the `#articles` hash fragment (`.../articles/?asset=articles#articles`) — without it the page renders only a short sidebar list instead of the full paginated article listing (see `systemPatterns.md`).
3. **Crawl and ingest Smashing Magazine articles** (`https://www.smashingmagazine.com/YYYY/MM/*/`): Same approach, different pagination URL format and date markup. — 🔜 Next up.
4. **Crawl and ingest CSS-Tricks articles** (`https://css-tricks.com/*/`): Same approach.
5. **Crawl and ingest web.dev articles** (`https://web.dev/articles/*`): Trickiest of the four — the `/discover` entry point mixes article and non-article links, so URL pattern matching must filter aggressively. Do last to benefit from patterns established in sub-tasks 2–4.
6. **Fix the Vercel crawler stability bug** (crashes after first page): Do last within this step — doesn't block local development or testing of sub-tasks 1–5, and the fix will be cleaner once the multi-site crawler architecture is settled.

**Step 2a — Recency-aware LLM prompting, lightweight pass** — ✅ **Done (2026-07-08)**:
Reordering decision (2026-07-07): with NNGroup fully wired end-to-end (extraction → storage), it's cheap to validate the whole pipeline design now, before replicating the crawler pattern three more times for Smashing Magazine/CSS-Tricks/web.dev — catches a design gap early instead of after 4x the ingestion work. `src/lib/ai.ts`'s `getRelevantContext` previously only forwarded `doc.content` from `match_documents`, ignoring the `publication_date` field it already returns (confirmed by reading the file 2026-07-07).

Implementation: `getRelevantContext` now prepends a `Date: ${doc.publication_date ?? "Unknown"}` line ahead of each excerpt's existing `content` (which already has `Title:`/`URL:` baked in from ingestion). This is done at **query time**, not inside `ingestion.ts`'s Context Enrichment step — deliberately, because the smart-ingestion diff checksums raw scraped page content, not the enriched string, so an ingestion-time format change would not have been picked up by already-ingested NNGroup rows without a forced re-crawl (see `systemPatterns.md`). The chat system prompt (`src/app/api/chat/route.ts`) now instructs the LLM to read the `Date:` field, prefer the more recently dated excerpt when sources conflict or overlap, cite using `[Title (YYYY-MM-DD)](URL)`, and fall back to `[Title (n.d.)](URL)` (standard academic convention for an undated source, per explicit user direction during planning) when the date is `Unknown`.

Verified via: `tests/vitest/ai.spec.ts` (date formatting + null-date fallback to `"Unknown"`), `tests/vitest/api-chat.spec.ts` (system prompt text contains the new date/recency/citation instructions), and a new e2e case in `tests/e2e/rag-chat.spec.ts` ("Recency-aware citation" describe block) that ingests two documents with directly conflicting content and different `publicationDate` values and confirms the real hosted LLM (`gpt-oss-20b`) answers with the newer fact and cites the newer document's URL — passed 3/3 runs.

**Side finding, unrelated to this change:** while isolating a flaky-looking test failure, discovered that `rag-chat.spec.ts`'s *original* test ("should provide an answer based on the ingested content and cite the source", covering the Steve Jobs fixture) now fails 100% of the time (5/5 runs observed), answering "I don't know" instead of citing the ingested content. Confirmed via `git stash` isolation that this fails identically against the pre-Step-2a code — not caused by this work. Logged as a new Known Issue in `progress.md`; not yet root-caused.

**Step 2b — Recency-aware LLM prompting, full revisit — do after Step 1 sub-tasks 3–5 (Smashing Magazine, CSS-Tricks, web.dev) are all ingested.**
Confirm recency-aware prompting and citations still work correctly at full scale, across all four sources' citation formats and a larger, more diverse corpus.

**Step 3 — Syntax highlighting** (independent UI change; no backend dependency)
- Add a syntax highlighting library (e.g. `rehype-highlight` via `react-markdown`) for code blocks in AI responses

**Step 4 — Vercel deployment verification** (final end-to-end production smoke test once all features are in place)

## Recent Work (outside the crawler roadmap above)

**Suggested-question cards on the welcome screen — done (2026-07-19)**: Added a set of clickable cards to the pre-first-message welcome screen, each showing a preset question; clicking one submits it as the user's message via the existing `handleSendMessage`/`useChat().sendMessage` path — the same call `ChatInput`'s submit handler already makes.

Implementation: `src/data/suggestedQuestions.json` holds a bare array of question strings (one per ingested source — NNGroup, Smashing Magazine, CSS-Tricks, web.dev) that can be edited directly to change the questions or how many render; `src/components/SuggestedQuestionCard.tsx` renders a single card as a real `<button>` (keyboard-accessible for free, per the project's keyboard-accessibility rule in `CLAUDE.md`); `ChatInterface.tsx`'s welcome-screen branch imports the JSON and `.map()`s it directly to cards — no intermediate "SuggestedQuestions" wrapper component, since `ChatInterface` already hands `handleSendMessage` straight to `ChatInput` with no in-between component, and an extra layer here would only have passed the prop through without adding logic (flagged during planning, dropped from the design before implementation).

Visual style: this is the app's first use of `shadow-*` utilities anywhere (an elevated hover-lift card — `shadow-md` → `hover:shadow-lg` plus `hover:-translate-y-0.5`), a deliberate, narrowly-scoped departure from the rest of the UI's flat, shadow-free background-contrast convention (see `systemPatterns.md`/`techContext.md` conventions elsewhere), chosen specifically for this new "clickable card" element type per explicit user preference.

No new hide/loading logic was needed: `useChat`'s `sendMessage` synchronously appends the user message (already relied on by the assertion order in `tests/e2e/chat.spec.ts`), so `messages.length` flips to 1 the instant a card is clicked, which already unmounts the whole welcome screen — cards included — via the existing `messages.length === 0` ternary in `ChatInterface.tsx`.

Verified via TDD: `tests/e2e/suggested-questions.spec.ts` (asserts one button per JSON entry is visible; asserts clicking one puts its exact text in the message list) was written and confirmed failing before any component code existed, then confirmed passing after implementation. Also manually verified in the browser.
