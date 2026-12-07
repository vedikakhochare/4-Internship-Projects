import { documents, type Document } from "./corpus.js";

const STOP = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "were",
  "what",
  "when",
  "where",
  "who",
  "why",
  "how",
  "do",
  "does",
  "did",
  "can",
  "i",
  "my",
  "me",
  "of",
  "to",
  "for",
  "on",
  "in",
  "and",
  "or",
  "about",
  "please",
  "tell",
  "with",
  "from",
  "this",
  "that",
  "campus",
]);

export type SearchMatch = {
  id: string;
  title: string;
  department: string;
  text: string;
  score: number;
};

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP.has(token));
}

function scoreDocument(queryTokens: string[], document: Document): number {
  const haystack = new Set(tokens(`${document.title} ${document.department} ${document.text}`));
  let score = 0;
  for (const token of queryTokens) {
    if (haystack.has(token)) score += 1;
  }
  return score;
}

export function searchDocuments(query: string, limit = 3): SearchMatch[] {
  const queryTokens = [...new Set(tokens(query))];
  if (queryTokens.length === 0) return [];

  return documents
    .map((document) => ({
      id: document.id,
      title: document.title,
      department: document.department,
      text: document.text,
      score: scoreDocument(queryTokens, document),
    }))
    .filter((match) => match.score >= 2)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}
