---
name: tdd
description: Use when implementing any new feature or fixing a bug. Enforces strict Test-Driven Development (Red → Green → Refactor). Playwright e2e tests are preferred; use Vitest for mocking or edge-case-heavy unit tests.
---

This process applies to **every code change**: new features, bug fixes, and additions requested mid-task. Never touch implementation code before a failing test exists.

Follow these steps in order. **You must not proceed to the next step until the user says to.**

## Phase 1 — Red

**Step 1: Write the test.**

Write a test that describes the desired behaviour (or reproduces the bug) from the user's perspective.

- **Default to a Playwright e2e test.** Use a Vitest unit test only when: (a) the code requires mocking an external module (Supabase, Hugging Face, etc.), or (b) a unit test can catch a specific edge case far more efficiently than driving it through the browser.
- **STOP. Show the test code to the user. Do not run it until the user approves.**

**Step 2: Confirm the test fails.**

- Run the test and confirm it **fails**. If it passes without any implementation change, the test does not capture the problem — fix the test before proceeding.
- **STOP. Show the full failing test output to the user. Do not write any implementation code until the user says to proceed.**

## Phase 2 — Green

Write the **minimum** implementation code that makes the failing test pass. Do not add anything beyond what the test requires.

- Run the test and confirm it **passes**.
- **STOP. Show the full passing test output to the user. Do not refactor until the user says to proceed.**

## Phase 3 — Refactor

Improve code readability, structure, and naming without changing behaviour. Re-run the tests after every change to confirm they still pass.

- **STOP when the code is clean and all tests pass. Show the final test output.**
