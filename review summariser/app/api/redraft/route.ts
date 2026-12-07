import { NextResponse } from "next/server";
import { z } from "zod";

import { redraftWithModel } from "@/lib/model";
import { offlineRedraft } from "@/lib/offline";

export const runtime = "nodejs";
export const maxDuration = 30;

const bodySchema = z.object({
  venueName: z.string().trim().min(1).max(80),
  venueType: z.enum(["hotel", "restaurant"]),
  replyPrompt: z.string().trim().min(20).max(6000),
  note: z.string().trim().max(500).default(""),
  theme: z.object({
    id: z.string().min(1).max(40),
    title: z.string().min(1).max(120),
    sentiment: z.enum(["positive", "mixed", "negative"]),
    summary: z.string().min(1).max(2000),
    reviewIds: z.array(z.string()).max(100),
    quotes: z.array(z.string()).max(6),
    draftResponse: z.string().min(1).max(4000),
  }),
});

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "The redraft request was not valid." }, { status: 400 });
  }

  const { venueName, venueType, replyPrompt, note, theme } = parsed.data;

  if (!process.env.OPENAI_API_KEY?.trim()) {
    return NextResponse.json({
      draftResponse: offlineRedraft(venueName, theme, note),
      mode: "offline" as const,
    });
  }

  try {
    const draftResponse = await redraftWithModel({
      venueName,
      venueType,
      theme,
      note,
      replyPrompt,
      quotes: theme.quotes,
    });
    return NextResponse.json({ draftResponse, mode: "model" as const });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The model request failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
