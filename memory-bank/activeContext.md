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

## New Work Remaining
1. **Multi-site crawler**: Replace the single-domain crawler with one targeting four hardcoded article URL patterns:
   - `https://www.nngroup.com/articles/*`
   - `https://www.smashingmagazine.com/YYYY/MM/*/`
   - `https://css-tricks.com/*/`
   - `https://web.dev/articles/*`
2. **Publication date extraction**: During ingestion, extract each article's publication date from HTML metadata and store it in the `documents` table.
3. **Recency-aware LLM prompting**: Update the system prompt to prefer recent articles, resolve contradictions in favor of the newer source, and include publication dates in citations.
4. **Syntax highlighting**: Add a syntax highlighting library (e.g. `rehype-highlight` via `react-markdown`) for code blocks in AI responses.
5. **Vercel deployment verification**: End-to-end verification of the ingestion and chat flow in production (including fixing the crawler stability issue).
