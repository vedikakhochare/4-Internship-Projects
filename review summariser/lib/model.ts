import { z } from "zod";

import { fillPrompt, venueLabel } from "./prompts";
import { reviewsForModel } from "./corpus";
import type { Review, Sentiment, SummaryResult, Theme, VenueType } from "./types";

const sentimentSchema = z.enum(["positive", "mixed", "negative"]);

const responseSchema = z.object({
  overview: z.string().min(20),
  themes: z
    .array(
      z.object({
        title: z.string().min(2),
        sentiment: sentimentSchema,
        summary: z.string().min(10),
        reviewIds: z.array(z.string()),
        quotes: z.array(z.string()),
        draftResponse: z.string().min(20),
      }),
    )
    .min(1)
    .max(10),
});

const replySchema = z.object({
  draftResponse: z.string().min(20),
});

function endpoint(): { url: string; key: string; model: string } | null {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return null;
  const base = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  return { url: `${base}/chat/completions`, key, model };
}

export function modelConfigured(): boolean {
  return endpoint() !== null;
}

async function complete(system: string, user: string, maxTokens: number): Promise<{ text: string; model: string }> {
  const config = endpoint();
  if (!config) throw new Error("OPENAI_API_KEY is not set.");

  const body = {
    model: config.model,
    temperature: 0.2,
    max_tokens: maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };

  const response = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(55_000),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Model request failed (${response.status}). ${detail.slice(0, 280)}`);
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = payload.choices?.[0]?.message?.content;
  if (!text) throw new Error("The model returned an empty reply.");
  return { text, model: config.model };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("The model did not return JSON.");
    return JSON.parse(text.slice(start, end + 1));
  }
}

function normalise(raw: z.infer<typeof responseSchema>, reviews: Review[], model: string): SummaryResult {
  const known = new Set(reviews.map((review) => review.id));
  const themes: Theme[] = raw.themes.map((theme, index) => ({
    id: `theme-${index + 1}`,
    title: theme.title.trim(),
    sentiment: theme.sentiment as Sentiment,
    summary: theme.summary.trim(),
    reviewIds: [...new Set(theme.reviewIds.map((id) => id.trim()).filter((id) => known.has(id)))],
    quotes: theme.quotes.map((quote) => quote.trim()).filter(Boolean).slice(0, 3),
    draftResponse: theme.draftResponse.trim(),
  }));

  return {
    overview: raw.overview.trim(),
    themes,
    mode: "model",
    model,
  };
}

const JSON_CONTRACT = `Return one JSON object with this shape and no markdown:
{
  "overview": "string",
  "themes": [
    {
      "title": "string",
      "sentiment": "positive" | "mixed" | "negative",
      "summary": "string",
      "reviewIds": ["id"],
      "quotes": ["verbatim substring of a review"],
      "draftResponse": "string"
    }
  ]
}`;

export async function summariseWithModel(input: {
  venueName: string;
  venueType: VenueType;
  reviews: Review[];
  themePrompt: string;
  replyPrompt: string;
}): Promise<SummaryResult> {
  const vars = {
    venueName: input.venueName,
    venueType: venueLabel(input.venueType),
  };
  const system = `${fillPrompt(input.themePrompt, vars)}\n\n${fillPrompt(input.replyPrompt, vars)}\n\n${JSON_CONTRACT}`;
  const user = `Reviews follow. Each line is id | rating | text.\n\n${reviewsForModel(input.reviews)}`;
  const { text, model } = await complete(system, user, 6000);
  const parsed = responseSchema.parse(parseJson(text));
  return normalise(parsed, input.reviews, model);
}

export async function redraftWithModel(input: {
  venueName: string;
  venueType: VenueType;
  theme: Theme;
  note: string;
  replyPrompt: string;
  quotes: string[];
}): Promise<string> {
  const vars = {
    venueName: input.venueName,
    venueType: venueLabel(input.venueType),
  };
  const system = `${fillPrompt(input.replyPrompt, vars)}\n\nReturn JSON: {"draftResponse":"string"}`;
  const user = [
    `Rewrite only the public reply for this theme.`,
    `Title: ${input.theme.title}`,
    `Sentiment: ${input.theme.sentiment}`,
    `Summary: ${input.theme.summary}`,
    `Evidence: ${input.quotes.join(" | ") || "none"}`,
    `Previous draft: ${input.theme.draftResponse}`,
    `Manager note, which you must follow unless it asks for compensation or private data: ${input.note || "Tighten the draft."}`,
  ].join("\n");
  const { text } = await complete(system, user, 700);
  return replySchema.parse(parseJson(text)).draftResponse.trim();
}
