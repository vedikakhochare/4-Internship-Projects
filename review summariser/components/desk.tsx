"use client";

import { useEffect, useMemo, useState } from "react";

import { VENUES, type Venue } from "@/lib/corpus";
import { evaluateSummary } from "@/lib/evaluate";
import { lintPrompts, PRESETS, type PresetId } from "@/lib/prompts";
import { parseReviews } from "@/lib/reviews";
import type { Decision, DecisionStatus, Review, SummaryResult, Theme } from "@/lib/types";

type SourceId = Venue["id"] | "custom";
type RunMode = "auto" | "offline" | "model";

const STORAGE_KEY = "review-summariser-desk";

function decisionsFor(themes: Theme[]): Record<string, Decision> {
  return Object.fromEntries(
    themes.map((theme) => [
      theme.id,
      { status: "pending" as const, text: theme.draftResponse, note: "", edited: false },
    ]),
  );
}

function average(reviews: Review[]): string {
  const rated = reviews.filter((review) => review.rating > 0);
  if (rated.length === 0) return "unrated";
  const value = rated.reduce((sum, review) => sum + review.rating, 0) / rated.length;
  return value.toFixed(1);
}

function quoteIsGrounded(quote: string, reviews: Review[]): boolean {
  const needle = quote.trim().toLowerCase().replace(/…$/, "").trim();
  if (needle.length < 12) return false;
  return reviews.some((review) => review.text.toLowerCase().includes(needle));
}

export function Desk() {
  const [source, setSource] = useState<SourceId>("marlowe");
  const [customName, setCustomName] = useState("Neighbourhood bistro");
  const [customType, setCustomType] = useState<"hotel" | "restaurant">("restaurant");
  const [customText, setCustomText] = useState("");
  const [preset, setPreset] = useState<PresetId | "custom">("balanced");
  const [themePrompt, setThemePrompt] = useState(PRESETS[0]!.theme);
  const [replyPrompt, setReplyPrompt] = useState(PRESETS[0]!.reply);
  const [mode, setMode] = useState<RunMode>("auto");
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<DecisionStatus | "all">("all");
  const [busy, setBusy] = useState<"run" | "redraft" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        themePrompt?: string;
        replyPrompt?: string;
        preset?: PresetId | "custom";
        source?: SourceId;
      };
      if (saved.themePrompt) setThemePrompt(saved.themePrompt);
      if (saved.replyPrompt) setReplyPrompt(saved.replyPrompt);
      if (saved.preset) setPreset(saved.preset);
      if (saved.source) setSource(saved.source);
    } catch {
      /* ignore a broken local draft */
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ themePrompt, replyPrompt, preset, source }),
    );
  }, [hydrated, themePrompt, replyPrompt, preset, source]);

  const sample = VENUES.find((venue) => venue.id === source);
  const customReviews = useMemo(() => parseReviews(customText), [customText]);
  const reviews = sample?.reviews ?? customReviews;
  const venueName = sample?.name ?? customName.trim();
  const venueType = sample?.type ?? customType;
  const place = sample ? `${sample.place}` : "your paste";

  const lint = useMemo(() => lintPrompts(themePrompt, replyPrompt), [themePrompt, replyPrompt]);
  const lintFails = lint.filter((item) => !item.ok).length;

  const liveThemes = useMemo(() => {
    if (!result) return [];
    return result.themes.map((theme) => ({
      ...theme,
      draftResponse: decisions[theme.id]?.text ?? theme.draftResponse,
    }));
  }, [result, decisions]);

  const report = useMemo(
    () => (result ? evaluateSummary(liveThemes, reviews, sample?.id) : null),
    [result, liveThemes, reviews, sample?.id],
  );

  const selected = liveThemes.find((theme) => theme.id === selectedId) ?? liveThemes[0] ?? null;
  const decision = selected ? decisions[selected.id] : undefined;
  const visibleThemes = liveThemes.filter((theme) =>
    filter === "all" ? true : decisions[theme.id]?.status === filter,
  );
  const approved = liveThemes.filter((theme) => decisions[theme.id]?.status === "approved").length;

  async function run() {
    setBusy("run");
    setError(null);
    setCopied(false);
    try {
      const response = await fetch("/api/summarise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueName,
          venueType,
          reviews: reviews.map(({ id, author, rating, date, text }) => ({
            id,
            author,
            rating,
            date,
            text,
          })),
          themePrompt,
          replyPrompt,
          mode,
        }),
      });
      const payload = (await response.json()) as SummaryResult & { error?: string };
      if (!response.ok) throw new Error(payload.error || "The summary failed.");
      setResult(payload);
      setDecisions(decisionsFor(payload.themes));
      setSelectedId(payload.themes[0]?.id ?? null);
      setFilter("all");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The summary failed.");
    } finally {
      setBusy(null);
    }
  }

  function updateDecision(id: string, patch: Partial<Decision>) {
    setDecisions((current) => {
      const prev = current[id];
      if (!prev) return current;
      return { ...current, [id]: { ...prev, ...patch } };
    });
  }

  async function redraft() {
    if (!selected || !decision) return;
    setBusy("redraft");
    setError(null);
    try {
      const response = await fetch("/api/redraft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueName,
          venueType,
          replyPrompt,
          note: decision.note,
          theme: { ...selected, draftResponse: decision.text },
        }),
      });
      const payload = (await response.json()) as { draftResponse?: string; error?: string };
      if (!response.ok || !payload.draftResponse) {
        throw new Error(payload.error || "The redraft failed.");
      }
      updateDecision(selected.id, {
        text: payload.draftResponse,
        edited: true,
        status: "pending",
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The redraft failed.");
    } finally {
      setBusy(null);
    }
  }

  async function copyApproved() {
    const lines = liveThemes
      .map((theme) => {
        const item = decisions[theme.id];
        return `## ${theme.title}\nStatus: ${item?.status ?? "pending"}${item?.edited ? " (edited)" : ""}\n\n${item?.text ?? theme.draftResponse}\n`;
      })
      .join("\n");
    await navigator.clipboard.writeText(lines);
    setCopied(true);
  }

  const selectedReviews = selected
    ? reviews.filter((review) => selected.reviewIds.includes(review.id))
    : [];

  return (
    <div className="desk">
      <header className="top">
        <div className="brand">
          <strong>Review summariser</strong>
          <span>Themes, draft replies, and a person to approve them</span>
        </div>
        <div className="top-actions">
          {result && (
            <div className="progress" title={`${approved} of ${liveThemes.length} approved`}>
              <span style={{ width: `${liveThemes.length ? (approved / liveThemes.length) * 100 : 0}%` }} />
            </div>
          )}
          <button className="ghost" type="button" onClick={() => void copyApproved()} disabled={!result}>
            {copied ? "Copied" : "Copy replies"}
          </button>
          <button className="primary" type="button" onClick={() => void run()} disabled={busy !== null || reviews.length < 8 || !venueName}>
            {busy === "run" ? "Grouping…" : "Group and draft"}
          </button>
        </div>
      </header>

      <main className="page">
        <details className="studio" open={!result}>
          <summary>
            <strong>Prompt studio</strong>
            <span>{lintFails === 0 ? "Prompt checks pass" : `${lintFails} prompt checks to tighten`}</span>
          </summary>
          <div className="studio-body">
            <div className="preset-row">
              <label className="field" style={{ minWidth: 220 }}>
                Preset
                <select
                  value={preset}
                  onChange={(event) => {
                    const next = event.target.value as PresetId | "custom";
                    setPreset(next);
                    const found = PRESETS.find((item) => item.id === next);
                    if (found) {
                      setThemePrompt(found.theme);
                      setReplyPrompt(found.reply);
                    }
                  }}
                >
                  {PRESETS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                  <option value="custom">Custom edit</option>
                </select>
              </label>
              <label className="field" style={{ minWidth: 220 }}>
                Run with
                <select value={mode} onChange={(event) => setMode(event.target.value as RunMode)}>
                  <option value="auto">Prompts when a model key is set</option>
                  <option value="model">Require the model</option>
                  <option value="offline">Keyword grouping only</option>
                </select>
              </label>
              <p className="lede" style={{ flex: 1, margin: 0 }}>
                {preset === "custom"
                  ? "These instructions are yours. Reviews are attached after them, one per line."
                  : PRESETS.find((item) => item.id === preset)?.blurb}
              </p>
            </div>
            <div className="fields">
              <label className="field">
                Theme prompt
                <textarea
                  value={themePrompt}
                  onChange={(event) => {
                    setThemePrompt(event.target.value);
                    setPreset("custom");
                  }}
                />
              </label>
              <label className="field">
                Reply prompt
                <textarea
                  value={replyPrompt}
                  onChange={(event) => {
                    setReplyPrompt(event.target.value);
                    setPreset("custom");
                  }}
                />
              </label>
            </div>
            <ul className="lint">
              {lint.map((item) => (
                <li key={item.label} className={item.ok ? "ok" : "bad"}>
                  {item.ok ? "Pass" : "Fix"} · {item.label}
                </li>
              ))}
            </ul>
            <p className="contract">
              {"{{venueName}}"} and {"{{venueType}}"} are filled in before the call. The app then
              appends the reviews as <code>id | rating | text</code>. The model must return JSON
              with overview, themes, sentiment, verbatim quotes, review ids, and one draftResponse
              per theme. That contract stays fixed so the scorecard can grade the run.
            </p>
          </div>
        </details>

        {error && <div className="banner error">{error}</div>}
        {result?.warning && <div className="banner">{result.warning}</div>}

        <div className="layout">
          <aside className="panel">
            <p className="kicker">Corpus</p>
            <h2>Whose reviews</h2>
            <div className="venue-switch" role="group" aria-label="Review source">
              {VENUES.map((venue) => (
                <button
                  key={venue.id}
                  type="button"
                  aria-pressed={source === venue.id}
                  onClick={() => {
                    setSource(venue.id);
                    setResult(null);
                  }}
                >
                  <b>
                    {venue.name}
                  </b>
                  <small>
                    {venue.reviews.length} {venue.type} reviews · {venue.place}
                  </small>
                </button>
              ))}
              <button
                type="button"
                aria-pressed={source === "custom"}
                onClick={() => {
                  setSource("custom");
                  setResult(null);
                }}
              >
                <b>Paste your own</b>
                <small>Up to 100 public reviews</small>
              </button>
            </div>
            {source === "custom" && (
              <div className="fields" style={{ gridTemplateColumns: "1fr" }}>
                <label className="field">
                  Venue name
                  <input value={customName} onChange={(event) => setCustomName(event.target.value)} type="text" />
                </label>
                <label className="field">
                  Type
                  <select
                    value={customType}
                    onChange={(event) => setCustomType(event.target.value as "hotel" | "restaurant")}
                  >
                    <option value="hotel">Hotel</option>
                    <option value="restaurant">Restaurant</option>
                  </select>
                </label>
                <label className="field">
                  Reviews, one per line or separated by a blank line. Start a line with 4/5 - to keep the rating.
                  <textarea
                    className="paste"
                    value={customText}
                    onChange={(event) => setCustomText(event.target.value)}
                    placeholder={"5/5 - The breakfast eggs were actually hot.\n\n2/5 - We waited forty minutes to check in."}
                  />
                </label>
              </div>
            )}
            <p className="lede">
              {reviews.length} reviews ready
              {reviews.length < 8 ? " — add at least 8" : ` · ${average(reviews)} average`} · {place}. Sample
              guests are fictional, written for this desk, not scraped from a review site.
            </p>
          </aside>

          <section className="panel">
            {!result || !selected || !decision ? (
              <div className="empty">
                <p className="kicker">How a run works</p>
                <h2>Group them, then keep the last word</h2>
                <p className="lede">
                  A hundred reviews is too many to answer one by one. This desk clusters them, drafts one
                  public reply per theme, and waits. Nothing is posted until you approve it.
                </p>
                <div className="steps">
                  <div>
                    <b>1</b>
                    <span>The theme prompt decides how reviews are grouped and which lines can be quoted.</span>
                  </div>
                  <div>
                    <b>2</b>
                    <span>The reply prompt sets the voice. Compensation and personal data stay out.</span>
                  </div>
                  <div>
                    <b>3</b>
                    <span>You edit, reject, or approve each draft. The scorecard grades that version.</span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="meta-row">
                  <span className={`pill ${result.mode}`}>{result.mode === "model" ? result.model || "Model" : "Keyword grouping"}</span>
                  <span className={`pill ${selected.sentiment}`}>{selected.sentiment}</span>
                  <span className={`pill ${decision.status}`}>{decision.status}</span>
                  {decision.edited && <span className="pill pending">edited</span>}
                </div>
                <h2 style={{ marginTop: 10 }}>{selected.title}</h2>
                <p className="overview">{result.overview}</p>
                <p className="lede">{selected.summary}</p>
                <div className="quotes">
                  {selected.quotes.map((quote) => {
                    const ok = quoteIsGrounded(quote, reviews);
                    return (
                      <blockquote key={quote} className={ok ? "" : "ungrounded"}>
                        {quote}
                        {!ok && <span className="quote-flag">This quote is not a verbatim line from the batch.</span>}
                      </blockquote>
                    );
                  })}
                </div>
                <label className="field">
                  Draft reply for approval
                  <textarea
                    className="reply"
                    value={decision.text}
                    onChange={(event) =>
                      updateDecision(selected.id, {
                        text: event.target.value,
                        edited: event.target.value !== selected.draftResponse || decision.edited,
                        status: "pending",
                      })
                    }
                  />
                </label>
                <div className="decision-row" style={{ marginTop: 10 }}>
                  <button
                    className="sage"
                    type="button"
                    onClick={() => updateDecision(selected.id, { status: "approved" })}
                  >
                    Approve
                  </button>
                  <button
                    className="danger"
                    type="button"
                    onClick={() => updateDecision(selected.id, { status: "rejected" })}
                  >
                    Reject
                  </button>
                  <button
                    className="ghost"
                    type="button"
                    onClick={() =>
                      updateDecision(selected.id, {
                        text: result.themes.find((theme) => theme.id === selected.id)?.draftResponse ?? decision.text,
                        status: "pending",
                        edited: false,
                      })
                    }
                  >
                    Restore draft
                  </button>
                </div>
                <label className="field" style={{ marginTop: 12 }}>
                  Note for a redraft
                  <textarea
                    className="note"
                    value={decision.note}
                    onChange={(event) => updateDecision(selected.id, { note: event.target.value })}
                    placeholder="Mention the cold eggs, and do not promise a refund."
                  />
                </label>
                <div className="actions" style={{ marginTop: 8 }}>
                  <button className="primary" type="button" disabled={busy !== null} onClick={() => void redraft()}>
                    {busy === "redraft" ? "Rewriting…" : "Redraft with note"}
                  </button>
                  <span className="lede" style={{ margin: 0 }}>
                    {selected.reviewIds.length} reviews in this theme. Approval stays in this browser until you copy it.
                  </span>
                </div>
                <div className="reviews">
                  {selectedReviews.map((review) => (
                    <article key={review.id}>
                      <header>
                        <span>
                          {review.author}
                          {review.date ? ` · ${review.date}` : ""} {review.rating > 0 ? `· ${review.rating}/5` : ""}
                        </span>
                        <span>{review.id}</span>
                      </header>
                      {review.text}
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>

          <aside className="panel">
            <div className="score-head">
              <div>
                <p className="kicker">Evaluation</p>
                <h2>This run</h2>
              </div>
              <b>{report ? report.overall : "–"}</b>
            </div>
            {!report ? (
              <p className="lede">
                After a run, the scorecard checks coverage, verbatim quotes, reply length and tone, and
                whether sample reviews landed near their hand labels. Labels are not sent to the model.
              </p>
            ) : (
              <>
                <p className="lede" style={{ marginTop: 8 }}>
                  {approved} of {liveThemes.length} drafts approved. Scores follow the text currently in the editor.
                </p>
                <div className="preset-row" style={{ marginBottom: 8 }}>
                  {(["all", "pending", "approved", "rejected"] as const).map((item) => (
                    <button
                      key={item}
                      className="ghost"
                      type="button"
                      aria-pressed={filter === item}
                      onClick={() => setFilter(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <div className="theme-list">
                  {visibleThemes.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={selected?.id === theme.id}
                      onClick={() => setSelectedId(theme.id)}
                    >
                      <b>{theme.title}</b>
                      <small>
                        {theme.reviewIds.length} reviews · {decisions[theme.id]?.status}
                      </small>
                    </button>
                  ))}
                </div>
                <div className="metrics">
                  {report.metrics.map((metric) => (
                    <div key={metric.id}>
                      <div className="metric-top">
                        <span>{metric.label}</span>
                        <span>{metric.score}</span>
                      </div>
                      <div className={`bar ${metric.score >= 80 ? "" : metric.score >= 60 ? "mid" : "low"}`}>
                        <span style={{ width: `${metric.score}%` }} />
                      </div>
                      <p>{metric.detail}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
