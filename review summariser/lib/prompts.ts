import type { PromptLint, VenueType } from "./types";

export const DEFAULT_THEME_PROMPT = `You group public guest reviews for {{venueName}}, a {{venueType}}.

Rules:
- Produce 5 to 8 themes that a manager could act on this week.
- A theme is a recurring topic, not a single review and not a star rating.
- Assign every review id to the one theme it most clearly supports. Use a second theme only when the review raises both topics in its own words.
- sentiment is positive, mixed, or negative from the reviews inside that theme.
- summary is two concrete sentences. Name what guests praised or what failed. No marketing language.
- quotes are copied verbatim from the review text, at most 3 per theme, each under 180 characters.
- Do not invent amenities, staff names, events, dates, or promises that are not in the reviews.
- overview is three sentences a duty manager could read at the start of a shift: what is going well, what is hurting guests, and what to watch.`;

export const DEFAULT_REPLY_PROMPT = `Draft one public reply for each theme at {{venueName}}, a {{venueType}}.

A human manager will approve, edit, or reject the draft before anything is posted. Write so that approval is easy.

Rules:
- 70 to 110 words.
- Open by thanking guests for the feedback on this theme.
- Name the specific praise or problem from the summary. Do not address guests by name and do not quote them at length.
- If sentiment is negative or mixed, acknowledge the impact without excuses or blame, then say what the team will check, change, or keep an eye on.
- If sentiment is positive, thank them and say what the team will keep doing. Do not upsell.
- Never offer compensation, discounts, refunds, or legal admissions. Never ask for personal data.
- No hashtags and no emoji. Close with "The {{venueName}} team".`;

export const RECOVERY_THEME_PROMPT = `You group public guest reviews for {{venueName}}, a {{venueType}}, with extra weight on problems a manager can repair.

Rules:
- Produce 5 to 8 themes. Prefer themes that explain negative and mixed reviews. Fold one-off praise into a single "What guests already trust" theme when the praise repeats.
- Assign every review id to at least one theme.
- sentiment is positive, mixed, or negative from the reviews inside that theme.
- summary is two sentences a supervisor could turn into a task. Say who is affected (arrival, breakfast, the dining room, overnight) when the reviews say so.
- quotes are copied verbatim from the review text, at most 3 per theme.
- Do not invent causes, staff names, or incidents that no review states.
- overview leads with the sharpest guest problem, then the strongest praise, then the risk if nothing changes this week.`;

export const RECOVERY_REPLY_PROMPT = `Draft one public reply for each theme at {{venueName}}, a {{venueType}}. These drafts are for guest recovery. A manager still has to approve them.

Rules:
- 70 to 110 words.
- Thank guests first, then acknowledge the specific experience in plain words.
- For negative or mixed themes, apologise for the experience without admitting legal fault, without blaming a named person, and without excuses. State one operational step the team will take (checking a handover, reviewing a sitting, walking the floor).
- For positive themes, thank them and name what should stay in place.
- Never offer compensation, discounts, or refunds. Never request a phone number or email.
- Close with "The {{venueName}} team".`;

export const BRIEFING_THEME_PROMPT = `You group public guest reviews for {{venueName}}, a {{venueType}}, into a shift briefing.

Rules:
- Produce 5 to 8 themes, ordered from the most operationally urgent to the least.
- Assign every review id to one primary theme.
- sentiment is positive, mixed, or negative.
- summary is two short sentences: the pattern, then the concrete detail guests repeat.
- quotes are copied verbatim, at most 2 per theme.
- Do not invent numbers, staff names, or causes.
- overview is three short sentences the shift lead can read aloud.`;

export const BRIEFING_REPLY_PROMPT = `Draft one public reply for each theme at {{venueName}}, a {{venueType}}. Keep it short enough to post under a review.

Rules:
- 45 to 80 words.
- Thank guests in the first sentence.
- Mention the theme in concrete words from the summary.
- Negative or mixed: one sentence of acknowledgement and one sentence on what the team will watch or change. No compensation.
- Positive: one sentence on what the team will keep doing.
- Close with "The {{venueName}} team".`;

export type PresetId = "balanced" | "recovery" | "briefing";

export const PRESETS: { id: PresetId; name: string; blurb: string; theme: string; reply: string }[] = [
  {
    id: "balanced",
    name: "Balanced desk",
    blurb: "Even split of praise and problems, replies a manager can post.",
    theme: DEFAULT_THEME_PROMPT,
    reply: DEFAULT_REPLY_PROMPT,
  },
  {
    id: "recovery",
    name: "Guest recovery",
    blurb: "More weight on complaints. Drafts apologise without offering money.",
    theme: RECOVERY_THEME_PROMPT,
    reply: RECOVERY_REPLY_PROMPT,
  },
  {
    id: "briefing",
    name: "Shift briefing",
    blurb: "Shorter themes and replies for a handover, still polite enough to publish.",
    theme: BRIEFING_THEME_PROMPT,
    reply: BRIEFING_REPLY_PROMPT,
  },
];

export function fillPrompt(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

export function lintPrompts(themePrompt: string, replyPrompt: string): PromptLint[] {
  return [
    {
      label: "Theme prompt caps the number of themes",
      ok: /5 to 8|5-8|at most 8/i.test(themePrompt),
    },
    {
      label: "Theme prompt requires verbatim quotes",
      ok: /verbatim/i.test(themePrompt),
    },
    {
      label: "Theme prompt forbids invented details",
      ok: /do not invent|don't invent/i.test(themePrompt),
    },
    {
      label: "Reply prompt thanks guests or sets a grateful opening",
      ok: /thank/i.test(replyPrompt),
    },
    {
      label: "Reply prompt sets a length in words",
      ok: /\bwords\b/i.test(replyPrompt),
    },
    {
      label: "Reply prompt blocks compensation promises",
      ok: /compensation/i.test(replyPrompt),
    },
    {
      label: "Reply prompt keeps the venue name variable",
      ok: replyPrompt.includes("{{venueName}}"),
    },
  ];
}

export function venueLabel(type: VenueType): string {
  return type === "hotel" ? "hotel" : "restaurant";
}
