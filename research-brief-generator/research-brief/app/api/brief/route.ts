import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60; // seconds (Vercel function limit on Hobby)

type RawClaim = {
  text?: string;
  figure?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  quote?: string;
};
type RawBrief = {
  title?: string;
  takeaway?: string;
  sections?: { heading?: string; claims?: RawClaim[] }[];
};

type Status = "verified" | "unverified" | "unreachable";

const SYSTEM = `You are a market research analyst writing a one-page brief.

Process: use the web_search tool to find current, authoritative sources (company filings, regulators, statistics agencies, industry bodies, reputable press). Prefer primary sources.

Hard rules (source discipline):
1. Every sentence that contains a number, date, percentage or currency amount is a "claim" and MUST have a sourceUrl.
2. sourceUrl MUST be a URL that appeared in your search results. Never invent, guess or shorten URLs.
3. "figure" is the exact number string as it appears in the claim text (e.g. "$4.2 billion", "17%").
4. "quote" is a short exact excerpt (max 25 words) copied from the source that contains the figure.
5. If you cannot source a figure, leave it out. Fewer, solid claims beat many weak ones.
6. Do not put numbers in "takeaway".

Return ONLY a JSON object, no markdown fences, no commentary:
{
  "title": string,
  "takeaway": string (one sentence, no numbers),
  "sections": [
    { "heading": string, "claims": [
      { "text": string, "figure": string, "sourceUrl": string, "sourceTitle": string, "quote": string }
    ] }
  ]
}
Use 3 or 4 sections (for example: Market size and growth, Key players, Trends and drivers, Risks) with 2 or 3 claims each.`;

async function callAnthropic(topic: string, today: string) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set on the server.");
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

  let messages: any[] = [
    {
      role: "user",
      content: `Today is ${today}. Write the one-page market brief on: ${topic}`,
    },
  ];
  const blocks: any[] = [];

  // web_search is a server tool; the API may pause a long turn, so continue up to 3 times.
  for (let i = 0; i < 3; i++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4000,
        system: SYSTEM,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 6 }],
        messages,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Anthropic API error (${res.status})`);
    blocks.push(...data.content);
    if (data.stop_reason !== "pause_turn") break;
    messages = [...messages, { role: "assistant", content: data.content }];
  }
  return blocks;
}

function extractJson(text: string): RawBrief {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("The model did not return a brief.");
  return JSON.parse(text.slice(start, end + 1));
}

// ---------- verification ----------

async function fetchPageText(url: string): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; ResearchBriefBot/1.0)",
        accept: "text/html,text/plain;q=0.9,*/*;q=0.5",
      },
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (!/text\/|json|xml/.test(type)) return null; // PDFs etc. cannot be checked here
    const html = (await res.text()).slice(0, 2_000_000);
    return normalise(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;|&#160;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&#36;/g, "$")
        .replace(/&#x?[0-9a-f]+;/gi, " ")
    );
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalise(s: string) {
  return s
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1") // 1,200 -> 1200
    .replace(/\s+/g, " ");
}

function numbersIn(figure: string): string[] {
  return (figure.replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) || []);
}

function words(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function check(page: string | null, claim: { figure: string; quote?: string }) {
  if (page === null) return { status: "unreachable" as Status, quoteFound: false };
  const nums = numbersIn(claim.figure);
  const quoteFound = !!claim.quote && words(page).includes(words(claim.quote));
  const figureFound = nums.length > 0 && nums.every((n) => page.includes(n));
  return {
    status: (figureFound || quoteFound ? "verified" : "unverified") as Status,
    quoteFound,
  };
}

// ---------- handler ----------

export async function POST(req: NextRequest) {
  try {
    const { topic } = await req.json();
    if (typeof topic !== "string" || topic.trim().length < 3 || topic.length > 200) {
      return NextResponse.json({ error: "Enter a topic between 3 and 200 characters." }, { status: 400 });
    }

    const today = new Date().toISOString().slice(0, 10);
    const blocks = await callAnthropic(topic.trim(), today);

    // URLs the model actually retrieved: the allow-list for citations.
    const retrieved = new Set<string>();
    for (const b of blocks) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r?.url) retrieved.add(r.url);
      }
    }

    const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
    const raw = extractJson(text);

    // Drop claims without a retrieved source.
    let dropped = 0;
    const sections = (raw.sections || []).map((s) => ({
      heading: s.heading || "Untitled",
      claims: (s.claims || []).filter((c) => {
        const ok = !!(c.text && c.figure && c.sourceUrl && retrieved.has(c.sourceUrl));
        if (!ok) dropped++;
        return ok;
      }) as Required<RawClaim>[],
    }));

    // Fetch each distinct source once, in parallel.
    const urls = [...new Set(sections.flatMap((s) => s.claims.map((c) => c.sourceUrl)))];
    const pages = new Map<string, string | null>();
    await Promise.all(urls.map(async (u) => pages.set(u, await fetchPageText(u))));

    // Number sources in order of first appearance.
    const sourceIds = new Map<string, number>();
    const sources: { id: number; url: string; title: string }[] = [];
    const stats = { total: 0, verified: 0, unverified: 0, unreachable: 0, dropped };

    const outSections = sections
      .map((s) => ({
        heading: s.heading,
        claims: s.claims.map((c) => {
          if (!sourceIds.has(c.sourceUrl)) {
            sourceIds.set(c.sourceUrl, sources.length + 1);
            sources.push({ id: sources.length + 1, url: c.sourceUrl, title: c.sourceTitle || c.sourceUrl });
          }
          const { status, quoteFound } = check(pages.get(c.sourceUrl) ?? null, c);
          stats.total++;
          stats[status]++;
          return {
            text: c.text,
            figure: c.figure,
            quote: c.quote,
            sourceId: sourceIds.get(c.sourceUrl)!,
            status,
            quoteFound,
          };
        }),
      }))
      .filter((s) => s.claims.length > 0);

    return NextResponse.json({
      title: raw.title || topic,
      takeaway: raw.takeaway || "",
      generatedOn: today,
      sections: outSections,
      sources,
      stats,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Something went wrong." }, { status: 500 });
  }
}
