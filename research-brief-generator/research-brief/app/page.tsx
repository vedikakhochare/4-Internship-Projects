"use client";

import { useState } from "react";

type Status = "verified" | "unverified" | "unreachable";
type Claim = {
  text: string;
  figure: string;
  quote?: string;
  sourceId: number;
  status: Status;
  quoteFound: boolean;
};
type Brief = {
  title: string;
  takeaway: string;
  generatedOn: string;
  sections: { heading: string; claims: Claim[] }[];
  sources: { id: number; url: string; title: string }[];
  stats: { total: number; verified: number; unverified: number; unreachable: number; dropped: number };
};

const STATUS_LABEL: Record<Status, string> = {
  verified: "Figure found in the cited page",
  unverified: "Figure not found in the cited page. Check the source yourself",
  unreachable: "Page could not be read automatically. Open the source to check",
};

function ClaimLine({ claim, brief }: { claim: Claim; brief: Brief }) {
  const src = brief.sources.find((s) => s.id === claim.sourceId)!;
  const at = claim.text.indexOf(claim.figure);
  const cite = (
    <sup>
      <a href={src.url} target="_blank" rel="noopener noreferrer" aria-label={`Source ${src.id}: ${src.title}`}>
        [{src.id}]
      </a>
    </sup>
  );
  return (
    <p className="claim">
      {at >= 0 ? (
        <>
          {claim.text.slice(0, at)}
          <mark className={claim.status} title={STATUS_LABEL[claim.status]}>
            {claim.figure}
          </mark>
          {claim.text.slice(at + claim.figure.length)}
        </>
      ) : (
        claim.text
      )}
      {cite}
    </p>
  );
}

export default function Home() {
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setBrief(null);
    try {
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setBrief(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <header className="bar no-print">
        <h1>Research brief generator</h1>
        <form onSubmit={generate}>
          <label htmlFor="topic">Market or topic</label>
          <input
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. UPI payments in India"
            maxLength={200}
            required
          />
          <button disabled={loading || topic.trim().length < 3}>
            {loading ? "Researching…" : "Generate brief"}
          </button>
        </form>
        {loading && <p className="note">Searching the web and checking each figure against its source. This takes 30 to 60 seconds.</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </header>

      {brief && (
        <>
          <article className="sheet">
            <h2>{brief.title}</h2>
            <p className="takeaway">{brief.takeaway}</p>
            {brief.sections.map((s) => (
              <section key={s.heading}>
                <h3>{s.heading}</h3>
                {s.claims.map((c, i) => (
                  <ClaimLine key={i} claim={c} brief={brief} />
                ))}
              </section>
            ))}
            <section className="sources">
              <h3>Sources</h3>
              <ol>
                {brief.sources.map((s) => (
                  <li key={s.id} value={s.id}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
                  </li>
                ))}
              </ol>
            </section>
            <footer>
              <span>
                {brief.stats.verified} of {brief.stats.total} figures found in their cited pages
                {brief.stats.unreachable > 0 && `, ${brief.stats.unreachable} could not be read automatically`}
                {brief.stats.unverified > 0 && `, ${brief.stats.unverified} not found`}
                {brief.stats.dropped > 0 && `. ${brief.stats.dropped} unsourced claim(s) removed`}.
              </span>
              <span>Generated {brief.generatedOn}</span>
            </footer>
          </article>
          <div className="legend no-print">
            <span><mark className="verified">12%</mark> found in source</span>
            <span><mark className="unverified">12%</mark> not found, check it</span>
            <span><mark className="unreachable">12%</mark> page unreadable</span>
            <button type="button" onClick={() => window.print()}>Print or save as PDF</button>
          </div>
        </>
      )}
    </main>
  );
}
