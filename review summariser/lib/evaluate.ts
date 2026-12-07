import { VENUES } from "./corpus";
import type { EvalReport, Metric, Review, Theme } from "./types";

const BANNED = /\b(idiot|stupid|dumb|whatever|obviously|your fault|not our fault)\b/i;
const THANKS = /thank/i;
const FORWARD =
  /\b(we will|we'll|we are|we're|reviewing|checking|keep doing|keep what|walk the|change what)\b/i;

const GOLD_WORDS: Record<string, string[]> = {
  staff: ["staff", "reception", "concierge", "porter", "welcome", "service"],
  cleanliness: ["clean", "housekeep", "dust", "towel", "linen", "bathroom"],
  breakfast: ["breakfast", "coffee", "pastry", "egg"],
  noise: ["noise", "sleep", "quiet", "corridor", "sound"],
  location: ["location", "neighbourhood", "neighborhood", "walk", "station"],
  checkin: ["check-in", "check in", "arrival", "key", "lobby"],
  value: ["value", "price", "rate", "bill", "fee", "expensive"],
  comfort: ["comfort", "bed", "pillow", "shower", "room", "heating"],
  food: ["food", "kitchen", "dish", "plate", "cook"],
  service: ["service", "server", "waiter"],
  ambience: ["ambience", "atmosphere", "room", "noise", "music"],
  dietary: ["diet", "allerg", "vegan", "gluten", "dairy"],
  wait: ["wait", "reservation", "booking", "seated"],
  general: ["other", "general", "misc"],
};

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3),
  );
}

function clamp(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function metric(id: string, label: string, score: number, detail: string): Metric {
  return { id, label, score: clamp(score), detail };
}

function quoteGrounded(quote: string, reviews: Review[]): boolean {
  const needle = quote.trim().toLowerCase();
  if (needle.length < 12) return false;
  return reviews.some((review) => review.text.toLowerCase().includes(needle.replace(/…$/, "").trim()));
}

function themeMatchesGold(theme: Theme, goldId: string): boolean {
  const keys = GOLD_WORDS[goldId] ?? [goldId];
  const blob = `${theme.title} ${theme.summary}`.toLowerCase();
  return keys.some((key) => blob.includes(key));
}

export function evaluateSummary(themes: Theme[], reviews: Review[], venueId?: string): EvalReport {
  const metrics: Metric[] = [];
  const reviewIds = new Set(reviews.map((review) => review.id));
  const byId = new Map(reviews.map((review) => [review.id, review]));

  const covered = new Set<string>();
  for (const theme of themes) {
    for (const id of theme.reviewIds) {
      if (reviewIds.has(id)) covered.add(id);
    }
  }
  const coverage = reviews.length === 0 ? 0 : (covered.size / reviews.length) * 100;
  metrics.push(
    metric(
      "coverage",
      "Coverage",
      coverage,
      `${covered.size} of ${reviews.length} reviews sit in at least one theme.`,
    ),
  );

  const quotes = themes.flatMap((theme) => theme.quotes);
  const grounded = quotes.filter((quote) => quoteGrounded(quote, reviews)).length;
  const grounding = quotes.length === 0 ? 0 : (grounded / quotes.length) * 100;
  metrics.push(
    metric(
      "grounding",
      "Quote grounding",
      grounding,
      quotes.length === 0
        ? "No quotes were returned."
        : `${grounded} of ${quotes.length} quotes appear verbatim in the source reviews.`,
    ),
  );

  const inRange = themes.length >= 5 && themes.length <= 8;
  const themeScore = inRange ? 100 : themes.length >= 4 && themes.length <= 9 ? 70 : 40;
  metrics.push(
    metric(
      "shape",
      "Theme count",
      themeScore,
      `${themes.length} themes. The prompt contract asks for 5 to 8.`,
    ),
  );

  const stray = themes.reduce(
    (sum, theme) => sum + theme.reviewIds.filter((id) => !reviewIds.has(id)).length,
    0,
  );
  metrics.push(
    metric(
      "ids",
      "Review ids",
      stray === 0 ? 100 : clamp(100 - stray * 15),
      stray === 0 ? "Every cited review id exists in this batch." : `${stray} cited ids are not in the batch.`,
    ),
  );

  let politeHits = 0;
  const politeNotes: string[] = [];
  for (const theme of themes) {
    const reply = theme.draftResponse;
    const count = reply.trim().split(/\s+/).filter(Boolean).length;
    const thanks = THANKS.test(reply);
    const banned = BANNED.test(reply);
    const forward = theme.sentiment === "positive" || FORWARD.test(reply);
    const lengthOk = count >= 40 && count <= 140;
    if (thanks && !banned && forward && lengthOk) politeHits += 1;
    else {
      const why = [
        !thanks ? "no thanks" : "",
        banned ? "blunt language" : "",
        !forward ? "no next step" : "",
        !lengthOk ? `${count} words` : "",
      ]
        .filter(Boolean)
        .join(", ");
      politeNotes.push(`${theme.title}: ${why}`);
    }
  }
  const politeScore = themes.length === 0 ? 0 : (politeHits / themes.length) * 100;
  metrics.push(
    metric(
      "politeness",
      "Reply fitness",
      politeScore,
      politeNotes.length === 0
        ? "Every draft thanks guests, stays within 40–140 words, and keeps a next step on problems."
        : politeNotes.slice(0, 3).join(" · "),
    ),
  );

  let specificHits = 0;
  for (const theme of themes) {
    const summaryWords = words(theme.summary);
    const replyWords = words(theme.draftResponse);
    let overlap = 0;
    for (const word of summaryWords) {
      if (replyWords.has(word)) overlap += 1;
    }
    if (overlap >= 2) specificHits += 1;
  }
  metrics.push(
    metric(
      "specificity",
      "Reply specificity",
      themes.length === 0 ? 0 : (specificHits / themes.length) * 100,
      `${specificHits} of ${themes.length} drafts reuse concrete words from their own theme summary.`,
    ),
  );

  const duplicateQuotes = quotes.length - new Set(quotes.map((quote) => quote.toLowerCase())).size;
  metrics.push(
    metric(
      "duplicates",
      "Distinct evidence",
      duplicateQuotes === 0 ? 100 : clamp(100 - duplicateQuotes * 20),
      duplicateQuotes === 0 ? "Quotes are not repeated across themes." : `${duplicateQuotes} repeated quotes.`,
    ),
  );

  const venue = venueId ? VENUES.find((item) => item.id === venueId) : undefined;
  if (venue) {
    const goldIds = [...new Set(venue.reviews.flatMap((review) => review.gold ?? []))];
    const sampleById = new Map(venue.reviews.map((review) => [review.id, review]));
    let agreed = 0;
    let considered = 0;
    for (const review of reviews) {
      const gold = sampleById.get(review.id)?.gold ?? [];
      if (gold.length === 0) continue;
      considered += 1;
      const homes = themes.filter((theme) => theme.reviewIds.includes(review.id));
      if (gold.some((label) => homes.some((theme) => themeMatchesGold(theme, label)))) agreed += 1;
    }
    if (considered > 0) {
      metrics.push(
        metric(
          "agreement",
          "Label agreement",
          (agreed / considered) * 100,
          `${agreed} of ${considered} sample reviews landed in a theme that matches their hand label. Labels are not shown to the model.`,
        ),
      );
    }
    const recalled = goldIds.filter((goldId) => themes.some((theme) => themeMatchesGold(theme, goldId))).length;
    metrics.push(
      metric(
        "recall",
        "Theme recall",
        goldIds.length === 0 ? 0 : (recalled / goldIds.length) * 100,
        `${recalled} of ${goldIds.length} hand-labelled topics appear somewhere in the theme titles or summaries.`,
      ),
    );
  }

  const overall =
    metrics.length === 0
      ? 0
      : clamp(metrics.reduce((sum, item) => sum + item.score, 0) / metrics.length);

  return { overall, metrics };
}
