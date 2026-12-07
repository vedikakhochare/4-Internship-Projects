import type { Review, Sentiment, SummaryResult, Theme, VenueType } from "./types";

type Bucket = {
  id: string;
  title: string;
  keywords: string[];
};

const HOTEL_BUCKETS: Bucket[] = [
  { id: "staff", title: "Staff and welcome", keywords: ["staff", "receptionist", "concierge", "porter", "manager", "rude", "welcome"] },
  { id: "cleanliness", title: "Cleanliness and housekeeping", keywords: ["clean", "housekeeping", "dust", "stain", "towel", "linen", "hair", "smudge", "grit", "bathroom", "wiped", "cotton"] },
  { id: "breakfast", title: "Breakfast", keywords: ["breakfast", "coffee", "pastry", "pastries", "croissant", "eggs", "porridge", "bacon", "yoghurt", "omelette", "fruit"] },
  { id: "noise", title: "Noise and sleep", keywords: ["noise", "quiet", "slept", "sleep", "corridor", "slamming", "earplug", "television", "hum", "traffic", "silence"] },
  { id: "location", title: "Location and neighbourhood", keywords: ["location", "station", "walk", "walked", "walking", "centre", "neighborhood", "neighbourhood", "parking"] },
  { id: "checkin", title: "Check-in and arrival", keywords: ["check-in", "check in", "key card", "key cards", "arrival", "lobby", "deposit"] },
  { id: "value", title: "Price and value", keywords: ["value", "rate", "price", "fee", "bill", "cheap", "dear"] },
  { id: "comfort", title: "Room comfort", keywords: ["bed", "pillow", "shower", "mattress", "heating", "curtain", "ventilation", "armchair"] },
];

const RESTAURANT_BUCKETS: Bucket[] = [
  { id: "food", title: "Food and the kitchen", keywords: ["pasta", "steak", "sauce", "cooked", "risotto", "pastry", "salad", "chicken", "lamb", "fish", "oyster", "fries", "tart", "soup", "omelette", "pork", "crab", "ragu", "rice", "cabbage", "pudding", "ice cream", "bread", "hake", "burger", "plates"] },
  { id: "service", title: "Service", keywords: ["service", "server", "waiter", "greeted", "greeting"] },
  { id: "ambience", title: "Room and ambience", keywords: ["ambience", "music", "loud", "lighting", "chair", "terrace", "candlelight", "clatter", "volume", "playlist", "extractor", "vase"] },
  { id: "value", title: "Price and value", keywords: ["value", "price", "bill", "markup", "charged", "cheap"] },
  { id: "dietary", title: "Dietary needs", keywords: ["dietary", "allergy", "vegan", "gluten", "dairy", "coeliac", "allergen", "nut"] },
  { id: "wait", title: "Waits and reservations", keywords: ["wait", "waited", "reservation", "seated", "booking"] },
];

function bucketsFor(type: VenueType): Bucket[] {
  return type === "hotel" ? HOTEL_BUCKETS : RESTAURANT_BUCKETS;
}

function score(text: string, bucket: Bucket): number {
  const hay = text.toLowerCase();
  let total = 0;
  for (const keyword of bucket.keywords) {
    if (hay.includes(keyword)) total += 1;
  }
  return total;
}

function sentimentFrom(ratings: number[]): Sentiment {
  if (ratings.length === 0) return "mixed";
  const avg = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
  if (avg >= 4) return "positive";
  if (avg <= 2.4) return "negative";
  return "mixed";
}

function firstSentence(text: string): string {
  const match = text.match(/^.{24,170}?[.!](\s|$)/);
  return (match ? match[0] : text.slice(0, 160)).trim();
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function draftFor(
  venueName: string,
  title: string,
  sentiment: Sentiment,
  count: number,
  quote: string,
): string {
  const sign = `The ${venueName} team`;
  const clipped = quote.length > 110 ? `${quote.slice(0, 107).trim()}…` : quote;
  if (sentiment === "positive") {
    const text = `Thank you for the kind notes about ${title.toLowerCase()} at ${venueName}. ${count} recent reviews came back to this, including the line “${clipped}” We will keep doing the specific things guests named, and we will treat them as the standard rather than a lucky night. It helps to know what to protect. ${sign}`;
    return text;
  }
  if (sentiment === "negative") {
    return `Thank you for telling us plainly about ${title.toLowerCase()} at ${venueName}. We are sorry the experience landed this way, and we are not going to argue with the details guests took the time to write. ${count} reviews describe the same pattern. We will check the handover, walk the relevant part of the venue, and change what we can control before the next busy sitting. ${sign}`;
  }
  return `Thank you for the mixed and useful notes on ${title.toLowerCase()} at ${venueName}. Some guests had a good experience and others did not, which is a reason to look harder rather than to average it away. ${count} reviews sit in this group. We will keep what is already working and we are reviewing the misses guests described, starting with the next shift. ${sign}`;
}

function ensureLength(text: string): string {
  if (wordCount(text) >= 45) return text;
  return `${text} We will keep reading every new review against this theme.`;
}

export function groupOffline(
  reviews: Review[],
  venueName: string,
  venueType: VenueType,
): SummaryResult {
  const buckets = bucketsFor(venueType);
  const assigned = new Map<string, { review: Review; primary: Bucket; secondary?: Bucket }>();

  for (const review of reviews) {
    const ranked = buckets
      .map((bucket) => ({ bucket, score: score(review.text, bucket) }))
      .sort((a, b) => b.score - a.score);
    const best = ranked[0];
    if (!best || best.score === 0) continue;
    const secondary = ranked.find((item, index) => index > 0 && item.score === best.score)?.bucket;
    assigned.set(review.id, { review, primary: best.bucket, secondary });
  }

  const themes: Theme[] = [];
  for (const bucket of buckets) {
    const members = reviews.filter((review) => {
      const hit = assigned.get(review.id);
      if (!hit) return false;
      return hit.primary.id === bucket.id || hit.secondary?.id === bucket.id;
    });
    if (members.length < 2) continue;
    const ratings = members.map((review) => review.rating);
    const sentiment = sentimentFrom(ratings);
    const quotes = members.slice(0, 2).map((review) => firstSentence(review.text));
    const avg = (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1);
    const summary = `${members.length} reviews discuss ${bucket.title.toLowerCase()} at ${venueName}, with an average rating of ${avg} in this group. Guests repeat concrete details rather than a vague mood, so the pattern is specific enough to act on.`;
    themes.push({
      id: bucket.id,
      title: bucket.title,
      sentiment,
      summary,
      reviewIds: members.map((review) => review.id),
      quotes,
      draftResponse: ensureLength(draftFor(venueName, bucket.title, sentiment, members.length, quotes[0] ?? bucket.title)),
    });
  }

  themes.sort((a, b) => b.reviewIds.length - a.reviewIds.length);

  const uncovered = reviews.filter((review) => !themes.some((theme) => theme.reviewIds.includes(review.id)));
  if (uncovered.length > 0) {
    const sentiment = sentimentFrom(uncovered.map((review) => review.rating));
    themes.push({
      id: "general",
      title: "Other comments",
      sentiment,
      summary: `${uncovered.length} reviews did not sit cleanly in the main themes. They are listed here so a manager can read them rather than drop them.`,
      reviewIds: uncovered.map((review) => review.id),
      quotes: uncovered.slice(0, 2).map((review) => firstSentence(review.text)),
      draftResponse: ensureLength(
        draftFor(venueName, "these other comments", sentiment, uncovered.length, firstSentence(uncovered[0]?.text ?? "Thank you for writing.")),
      ),
    });
  }

  const negative = themes.filter((theme) => theme.sentiment === "negative").map((theme) => theme.title);
  const positive = themes.filter((theme) => theme.sentiment === "positive").map((theme) => theme.title);
  const overview = [
    `${reviews.length} public reviews for ${venueName} were grouped without a model, using recurring words guests actually used.`,
    positive.length
      ? `Praise clusters around ${positive.slice(0, 2).join(" and ")}.`
      : "No theme landed as clearly positive.",
    negative.length
      ? `The sharpest problems sit in ${negative.slice(0, 2).join(" and ")}.`
      : "No theme landed as clearly negative. Read the mixed groups before the shift.",
  ].join(" ");

  return {
    overview,
    themes,
    mode: "offline",
    warning:
      "No OPENAI_API_KEY is set, so this run used keyword grouping and template replies. Add a key on Vercel to use the prompts in the studio.",
  };
}

export function offlineRedraft(venueName: string, theme: Theme, note: string): string {
  const trimmed = note.trim();
  if (!trimmed) return theme.draftResponse;
  const sentence = `Your note for this draft: ${trimmed.replace(/\s+/g, " ")}`;
  const sign = `The ${venueName} team`;
  if (theme.draftResponse.includes(sign)) {
    return theme.draftResponse.replace(sign, `${sentence} ${sign}`);
  }
  return `${theme.draftResponse} ${sentence}`;
}
