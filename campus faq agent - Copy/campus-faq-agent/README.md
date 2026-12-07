# Campus FAQ Agent

A campus FAQ agent built with `@grok/agent-sdk`. It answers student questions using only the department passages in `bot/lib/corpus.ts`; if those passages do not support an answer, it must reply exactly: `I don't know`.

## How it works

The agent instructions in `bot/instructions.md` require a `search_documents` call before answering campus questions. The tool searches the local corpus in `bot/lib/corpus.ts` and returns matching passages with their document titles and departments. The current retrieval implementation in `bot/lib/search.ts` uses case-insensitive token overlap: it removes punctuation and common stop words, scores shared terms, and returns up to three documents that meet a minimum score of two. The agent should cite the source document when it answers, and abstain rather than fill gaps with outside knowledge.

The corpus currently covers library hours and study rooms, registrar add/drop deadlines and transcripts, residence hall guests and fall move-in, and IT password reset and campus Wi-Fi.

## Run locally

From this directory, install dependencies and start the development server:

```bash
npm install
npm run dev
```

Run the TypeScript check with:

```bash
npm run check
```

The Agent SDK CLI also supports project validation, inspection, a direct test message, and evaluation:

```bash
agent-sdk validate --dir .
agent-sdk info --dir . --json
agent-sdk run --dir . --message "What are the Main Library hours on Sunday?"
agent-sdk eval --dir .
```

Run the CLI under Node.js (not Bun). The checked-in SDK evals are `evals/smoke.eval.ts` (grounded library-hours answer) and `evals/refusal.eval.ts` (unsupported-question refusal).

## Web FAQ check set

A separate deterministic web FAQ was checked against 25 questions. A case passed when it returned the required fact from the expected source or abstained for an unsupported question. The observed result was **21/25 (84%) overall**: **17/20 (85%) supported questions** and **4/5 (80%) unsupported questions**.

Four cases failed:

- “Sundays” did not match “Sunday” in the library-hours passage.
- Shared IT Help Desk terms caused “Where is the IT Help Desk?” to return the Wi-Fi passage.
- “Wi-Fi” tokenization caused “What is the campus Wi-Fi network called?” to abstain.
- The study-room question about price returned reservation rules even though the corpus has no price.

These failures highlight limitations of exact token overlap and a fixed score threshold: word variants, ambiguous terms, and a related passage can appear relevant without containing the requested fact. The 25-question results are **observations from the deterministic web FAQ**, not a live `grok-4.7` agent run. They are distinct from the SDK smoke and refusal evals in this project; those model evals were not run against this check set.