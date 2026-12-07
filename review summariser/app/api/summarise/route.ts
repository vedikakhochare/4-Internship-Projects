import { NextResponse } from "next/server";
import { z } from "zod";

import { summariseWithModel } from "@/lib/model";
import { groupOffline } from "@/lib/offline";
import type { Review } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({
  venueName: z.string().trim().min(1).max(80),
  venueType: z.enum(["hotel", "restaurant"]),
  reviews: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(24),
        author: z.string().trim().max(80).optional(),
        rating: z.number().min(0).max(5),
        date: z.string().max(40).optional(),
        text: z.string().trim().min(8).max(2000),
      }),
    )
    .min(8)
    .max(100),
  themePrompt: z.string().trim().min(20).max(6000),
  replyPrompt: z.string().trim().min(20).max(6000),
  mode: z.enum(["auto", "offline", "model"]).default("auto"),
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
    return NextResponse.json(
      { error: "Check the venue, prompts, and that there are between 8 and 100 reviews." },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const reviews: Review[] = input.reviews.map((review) => ({
    id: review.id,
    author: review.author || "Guest",
    rating: review.rating,
    date: review.date || "",
    text: review.text,
  }));

  if (input.mode === "offline") {
    return NextResponse.json(
      groupOffline(reviews, input.venueName, input.venueType),
    );
  }

  if (!process.env.OPENAI_API_KEY?.trim()) {
    if (input.mode === "model") {
      return NextResponse.json(
        { error: "Add OPENAI_API_KEY in the Vercel project (or .env.local) to run the prompts." },
        { status: 400 },
      );
    }
    return NextResponse.json(groupOffline(reviews, input.venueName, input.venueType));
  }

  try {
    const result = await summariseWithModel({
      venueName: input.venueName,
      venueType: input.venueType,
      reviews,
      themePrompt: input.themePrompt,
      replyPrompt: input.replyPrompt,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The model request failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
