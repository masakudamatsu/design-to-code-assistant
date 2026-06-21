# Project Brief

## Overview

Building a NotebookLM-like web application where the sources of information are blog articles from four curated, authoritative websites on UX design and web development:

- [Nielsen Norman Group](https://www.nngroup.com)
- [Smashing Magazine](https://www.smashingmagazine.com)
- [CSS-Tricks](https://css-tricks.com)
- [web.dev](https://web.dev)

## Purpose of this project

A research assistant for UX designers and front-end/web developers. Instead of searching through these sites one at a time, users can ask natural-language questions and get answers synthesized from articles across all four sources, with citations and publication dates. The sources are fixed and curated — not user-configurable.

## Core Features

- The user can enter question sentences, rather than keywords, to search across the four websites, just like they do on NotebookLM for selected documents.
- Search results are given in sentences with links to the source articles as citations, including each article's **publication date**, just like NotebookLM does.
- When sources contradict each other, the LLM prefers the more recent article. More recent articles are generally weighted higher when selecting relevant sources.
- The user can ask follow-up questions to have an extended conversation. To maintain context for these follow-ups, the application sends the entire chat history with each new message, leveraging the large context window of the selected language model.
- The application crawls blog articles from the four sources. Only article pages are targeted, identified by these URL patterns:
  - `https://www.nngroup.com/articles/*`
  - `https://www.smashingmagazine.com/YYYY/MM/*/`
  - `https://css-tricks.com/*/`
  - `https://web.dev/articles/*`
- During ingestion, each article's **publication date** is extracted and stored alongside its content in the vector database.
- The application respects `robots.txt` to skip pages marked as off-limits.
- The crawler handles JavaScript-injected content of webpages, not just static HTML.
- The application updates its information sources periodically via a scheduled cron job. To ensure efficiency and minimize cost, this update process uses a multi-step filtering strategy:
  1. **Date Check**: The system first checks the `Last-Modified` HTTP header or relevant `<meta>` tags for each webpage. If the date is unchanged, the page is skipped.
  2. **Content Checksum**: For pages with a new or missing date, the system downloads the page content and calculates a checksum (a unique digital hash). This hash is compared against the previously stored hash for that page.
  3. **Re-embedding**: Only if the content checksum has changed does the system proceed with the resource-intensive step of re-embedding the page's content and updating the vector database.
- AI responses are rendered as rich text, with code snippets styled with syntax highlighting (since the source material is heavily code-focused).
- The application uses an open-source LLM model so that the user can use the application free of charge.

## Target Users

UX designers and front-end/web developers who want to efficiently research best practices, techniques, and code patterns across the four leading publications in their fields, without having to search each site separately.

## Technical Preferences

- Next.js for front-end and back-end
- Tailwind CSS for styling
- Playwright for web scraping both static HTML and JavaScript-injected contents
- LangChain.js for text splitting
- Hugging Face Inference Endpoints for embeddings (BAAI/bge-m3, 1024-dim vectors) and hosting LLM models (openai/gpt-oss-20b via OpenAI-compatible endpoint)
- Supabase pgvector for storing embeddings (including publication dates as metadata)
- GPT-OSS-20B for an open-source LLM model (as the default option)
- Vercel AI SDK for streaming LLM's response
- A syntax highlighting library for rendering code blocks in AI responses (e.g. `rehype-highlight` via `react-markdown`, or `react-syntax-highlighter`)
- Playwright for E2E tests and visual regression tests
- Environment variables for setting configuration options (LLM model, frequency of updating the sources of information, etc.)
- Vercel for deployment
- Vercel Cron Job for the periodic updating of information sources
