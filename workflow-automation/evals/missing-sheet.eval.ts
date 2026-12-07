import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "A missing sheet returns not_found and an error status note.",
  async test(t) {
    await t.send("Review missing.csv and write the status note.");
    t.succeeded();
    t.calledTool("review-sheet", {
      status: "completed",
      count: 1,
      input: { path: "missing.csv" },
      output: (value) => {
        if (typeof value !== "object" || value === null) {
          return false;
        }
        const result = value as {
          ok?: boolean;
          error?: { code?: string } | null;
        };
        return result.ok === false && result.error?.code === "not_found";
      },
    });
    t.check(t.reply, includes(/Status:\s*error/));
    t.check(t.reply, includes("not_found"));
  },
});
