export type VenueType = "hotel" | "restaurant";

export type Sentiment = "positive" | "mixed" | "negative";

export type Review = {
  id: string;
  author: string;
  rating: number;
  date: string;
  text: string;
  /** Hand labels for the sample corpora. Never sent to the model. */
  gold?: string[];
};

export type Theme = {
  id: string;
  title: string;
  sentiment: Sentiment;
  summary: string;
  reviewIds: string[];
  quotes: string[];
  draftResponse: string;
};

export type SummaryResult = {
  overview: string;
  themes: Theme[];
  mode: "model" | "offline";
  model?: string;
  warning?: string;
};

export type DecisionStatus = "pending" | "approved" | "rejected";

export type Decision = {
  status: DecisionStatus;
  text: string;
  note: string;
  edited: boolean;
};

export type Metric = {
  id: string;
  label: string;
  score: number;
  detail: string;
};

export type EvalReport = {
  overall: number;
  metrics: Metric[];
};

export type PromptLint = {
  label: string;
  ok: boolean;
};
