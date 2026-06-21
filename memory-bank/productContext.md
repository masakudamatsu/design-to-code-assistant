# Product Context

## Core Purpose
A research assistant for UX designers and front-end/web developers. Instead of searching NNGroup, Smashing Magazine, CSS-Tricks, and web.dev separately, users can ask natural-language questions and get synthesized, cited answers drawn from all four sources in a single conversation.

## Problem Solved
UX designers and web developers regularly need to research best practices, techniques, and code patterns across four authoritative publications — Nielsen Norman Group, Smashing Magazine, CSS-Tricks, and web.dev. There is no unified interface for this: users must visit each site individually, run separate searches, and mentally reconcile what they find. This tool provides a single conversational interface to query all four sites at once.

## User Experience Goals
- **Conversational Search:** Users ask natural-language questions and receive synthesized answers, not a list of links.
- **Accurate, Cited Answers with Dates:** Responses are grounded in article content and cite the source URL along with the article's publication date.
- **Recency-Aware Answers:** When sources conflict, the LLM prefers the more recent article. More recent content is generally weighted higher.
- **Contextual Follow-ups:** The chatbot maintains conversation context so users can ask follow-up questions naturally.
- **Code-Friendly Rendering:** AI responses display code snippets with syntax highlighting, reflecting the code-heavy nature of the source material.
