import type { Review, VenueType } from "./types";

const MAX_REVIEWS = 100;

export function parseReviews(raw: string): Review[] {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const csv =
    lines.length > 1 &&
    /^(rating|stars|score)\b/i.test(lines[0] ?? "") &&
    (lines[0] ?? "").includes(",");

  const chunks = csv
    ? lines.slice(1)
    : text.split(/\n\s*\n/).map((chunk) => chunk.trim()).filter(Boolean);

  const source = chunks.length >= 8 ? chunks : lines;

  return source.slice(0, MAX_REVIEWS).map((chunk, index) => {
    const csvParts = csv ? splitCsv(chunk) : null;
    const ratingFromCsv = csvParts ? Number(csvParts[0]) : NaN;
    const body = csvParts ? csvParts.slice(1).join(", ").trim() : chunk;
    const ratingMatch = body.match(/^(\d(?:\.\d)?)(?:\s*\/\s*5|\s*stars?)?\s*[-–:]\s*/i);
    const rating = clampRating(
      Number.isFinite(ratingFromCsv) ? ratingFromCsv : ratingMatch ? Number(ratingMatch[1]) : 0,
    );
    const cleaned = (ratingMatch ? body.slice(ratingMatch[0].length) : body).replace(/\s+/g, " ").trim();
    return {
      id: `c${String(index + 1).padStart(3, "0")}`,
      author: "Guest",
      rating,
      date: "",
      text: cleaned,
    };
  }).filter((review) => review.text.length > 0);
}

function splitCsv(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function clampRating(value: number): number {
  if (!Number.isFinite(value) || value < 1 || value > 5) return 0;
  return Math.round(value);
}

export function inferVenueType(value: string): VenueType {
  return value === "restaurant" ? "restaurant" : "hotel";
}
