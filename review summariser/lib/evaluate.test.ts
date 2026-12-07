import assert from "node:assert/strict";
import test from "node:test";

import { VENUES } from "./corpus";
import { evaluateSummary } from "./evaluate";
import { groupOffline } from "./offline";

test("each sample venue has 100 original reviews", () => {
  for (const venue of VENUES) {
    assert.equal(venue.reviews.length, 100);
    assert.equal(new Set(venue.reviews.map((review) => review.id)).size, 100);
  }
});

test("offline grouping is grounded and coverable", () => {
  for (const venue of VENUES) {
    const result = groupOffline(venue.reviews, venue.name, venue.type);
    const report = evaluateSummary(result.themes, venue.reviews, venue.id);
    const byId = new Map(report.metrics.map((metric) => [metric.id, metric]));
    const coverage = byId.get("coverage");
    const grounding = byId.get("grounding");
    const politeness = byId.get("politeness");
    const agreement = byId.get("agreement");
    assert.ok(coverage && coverage.score >= 95, venue.id + " coverage " + (coverage && coverage.score));
    assert.equal(grounding && grounding.score, 100);
    assert.ok(
      politeness && politeness.score >= 90,
      venue.id + " politeness " + (politeness && politeness.detail),
    );
    assert.ok(agreement && agreement.score >= 70, venue.id + " agreement " + (agreement && agreement.score));
    assert.ok(report.overall >= 75, venue.id + " overall " + report.overall);
  }
});
