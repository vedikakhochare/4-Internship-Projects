# Research Brief Generator

Enter a market or topic and get a one-page brief in which **every figure links to a cited source** and is **checked against that source**.

## How it works

1. **Research.** The server asks Claude to research the topic with the web search tool and return structured JSON: sections of claims, each with a figure, a source URL and a short exact quote.
2. **Source discipline.** Any claim whose URL was not actually retrieved by the search tool is removed. No invented citations.
3. **Fact-check.** Each cited page is fetched and the figure (and quote) is looked for in the page text. Every figure is marked:
   - solid underline: found in the cited page
   - dashed red: page read, figure not found, so check it
   - dotted grey: page could not be read automatically (PDF, paywall, bot blocking)
4. **Render.** One printable page with numbered citations and a source list. Use Print / Save as PDF.

## Run locally

```bash
npm install
cp .env.example .env.local   # add your ANTHROPIC_API_KEY
npm run dev
```

## Deploy on Vercel

1. Push this folder to a GitHub repo.
2. On vercel.com choose **Add New, Project**, import the repo (Next.js is detected automatically).
3. Under **Environment Variables** add `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`).
4. Deploy.

Or with the CLI: `npm i -g vercel && vercel` then `vercel env add ANTHROPIC_API_KEY` and `vercel --prod`.

The API route allows up to 60 seconds (`maxDuration`), the Hobby plan limit.

## Limits worth knowing

- The check confirms the number appears in the page. It does not prove the number means what the sentence says, so open the sources for anything you will rely on.
- Pages rendered only by JavaScript, PDFs and paywalled sites show as "unreadable".
- No rate limiting is included. Add one (for example Vercel KV or Upstash) before sharing the URL publicly, since each request spends API credit.
