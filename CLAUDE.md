# Design-to-Code Assistant

## Memory Bank

My memory resets completely between sessions. This isn't a limitation — it's what drives me to maintain perfect documentation. After each reset, I rely ENTIRELY on the Memory Bank to understand the project and continue work effectively.

At the start of every task, I MUST read these four files:

- `projectbrief.md` — core requirements, goals, project scope
- `productContext.md` — why the project exists, problems it solves, UX goals
- `activeContext.md` — current work focus, recent changes, next steps
- `progress.md` — what works, what's left, known issues

Read `systemPatterns.md` when the task touches the web crawler, ingestion pipeline, RAG/vector search, or LLM prompting. Read `techContext.md` when the task touches Playwright tests, Vitest, Supabase, Hugging Face API, or Vercel deployment. Claude Code can verify current patterns directly from source files — these two files are reference docs, not required pre-reading.

### Memory Bank Structure

The Memory Bank consists of core files and reference files, all stored in `memory-bank/`:

#### Core Files (always read)

| File                | Purpose                                                          |
| ------------------- | ---------------------------------------------------------------- |
| `projectbrief.md`   | Foundation document: core requirements, goals, project scope     |
| `productContext.md` | Why this project exists, problems it solves, UX goals            |
| `activeContext.md`  | Current work focus, recent changes, next steps, active decisions |
| `progress.md`       | What works, what's left, current status, known issues            |

#### Reference Files (read when relevant)

| File                | Read when the task touches…                                        |
| ------------------- | ------------------------------------------------------------------ |
| `systemPatterns.md` | Web crawler, ingestion pipeline, RAG/vector search, LLM prompting |
| `techContext.md`    | Playwright tests, Vitest, Supabase, Hugging Face API, Vercel       |

`systemPatterns.md` and `techContext.md` contain only non-derivable content: architectural rationale, hard-won debugging knowledge, non-obvious gotchas. Claude Code reads the actual source files to verify current patterns.

### When to Update Memory Bank

- Discovering new project patterns
- After implementing significant changes
- When user requests with "update memory bank" (MUST review ALL files)
- When context needs clarification
- When writing to `systemPatterns.md` or `techContext.md`: record only non-derivable content — the WHY behind a decision, hard-won debugging knowledge, non-obvious gotchas. Never document what Claude Code can discover by reading source files.

## Documentation Lookup

Before installing or configuring any tool, always query Context7 for the official documentation first:

1. Call `resolve-library-id` with the library name and a short description of the task
2. Call `query-docs` with the returned library ID and a specific question

This ensures all setup steps are based on current docs rather than training data.

If retrieval fails, do not guess — report the failure clearly and ask the user to provide the specific information needed.

## Coding Standards

### Import Paths

Always use absolute `@`-aliased paths for imports from the `src` directory:
- Correct: `import { supabase } from '@/lib/supabase';`
- Incorrect: `import { supabase } from '../../src/lib/supabase';`

### Test Code

Use dynamic assertions instead of hardcoded values:
- Correct: `expect(result.content).toBe(inputData.content);`
- Incorrect: `expect(result.content).toBe('Hello world');`

## Git Commits

- Every commit message must have both a header (what changed) and a body (why it changed) — enforce this by default, without waiting to be asked each time.
- Never run `git commit` unless explicitly asked to commit (e.g. "commit this," "create a commit"). If asked to "suggest" or "draft" a commit message, only propose the text — the user runs the commit themselves.

## UI Conventions

### Keyboard Accessibility

Every UI feature must be achievable via keyboard alone — buttons and touch controls are supplementary, not the only path. When reviewing feature requirements, flag any action that lacks a keyboard equivalent and suggest one before implementation.
