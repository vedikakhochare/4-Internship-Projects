# Review summariser

A small desk for a hotel or restaurant manager. It takes up to 100 public reviews, groups them into themes, and drafts one polite reply per theme. A person approves, edits, or rejects every draft before anything is copied out. Nothing is posted automatically.

Two sample venues ship with the app. The guests are fictional and the wording is original, so the demo does not depend on scraped review sites.

- **The Marlowe** — 100 hotel reviews
- **Salt & Rye** — 100 restaurant reviews

You can also paste your own reviews (8 to 100).

## Prompt design

The prompt studio has three presets:

- **Balanced desk** — even praise and problems
- **Guest recovery** — more weight on complaints, still no refunds or compensation
- **Shift briefing** — shorter themes and replies

`{{venueName}}` and `{{venueType}}` are filled in at run time. Review text is attached after the prompt as `id | rating | text`, so you can change the instructions without pasting the corpus into them. A short checklist flags missing constraints (theme count, verbatim quotes, no invented details, thanks, length, no compensation).

## Evaluation

Each run is scored in the browser from the drafts currently on screen, including your edits:

| Check | What it measures |
| --- | --- |
| Coverage | Share of reviews that landed in a theme |
| Quote grounding | Quotes that appear verbatim in the batch |
| Theme count | 5 to 8 themes, matching the prompt contract |
| Review ids | Cited ids that exist |
| Reply fitness | Thanks, 40–140 words, a next step on problems, no blunt language |
| Reply specificity | Draft reuses concrete words from its own summary |
| Distinct evidence | Quotes are not repeated |
| Label agreement | Sample reviews sit in a theme that matches a hand label |
| Theme recall | Hand-labelled topics show up in the themes |

Hand labels are not included in the model request.

## Human in the loop

Each theme can be edited, restored, approved, or rejected. A note can ask for a redraft. Approved and rejected text stays in the page until you refresh; **Copy replies** puts every draft and its status on the clipboard. The app does not send replies to a review site.

Without `OPENAI_API_KEY`, grouping falls back to keyword themes and template replies so the approval desk still works. Set the key to run the prompts you wrote.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm test
npm run build
```

## Deploy on Vercel

The app is a Next.js App Router project. Vercel detects that on import. API routes set `maxDuration` to 60 seconds for the summary call and 30 seconds for a redraft.

1. Push this folder to a Git repository.
2. In Vercel, choose **Add New Project** and import that repository.
3. Framework preset: **Next.js**. Root directory: this folder. Build command: `npm run build`. Output: leave the default.
4. Environment variables (optional, for model runs):
   - `OPENAI_API_KEY` — any OpenAI-compatible key
   - `OPENAI_BASE_URL` — only if you are not calling `https://api.openai.com/v1` (xAI, Groq, OpenRouter)
   - `OPENAI_MODEL` — defaults to `gpt-4o-mini`
5. Deploy. Do not prefix the key with `NEXT_PUBLIC_`. The browser never sees it; only the server routes do.

If the key is omitted, production still loads and uses keyword grouping.
