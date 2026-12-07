import { defineEval, includes } from "@grok/agent-sdk/evals";

const sheet = `id,owner,amount,due,status
Q-100,Ada,1200,2020-01-15,open
Q-800,Gina,500,2099-12-01,open
`;

export default defineEval({
  tags: ["smoke"],
  description: "Review a queue sheet and write a status note from the tool result.",
  async test(t) {
    await t.send("Review queue.csv and write the status note.", {
      workspaceFiles: { "queue.csv": sheet },
    });
    t.succeeded();
    t.calledTool("review-sheet", {
      status: "completed",
      count: 1,
      input: { path: "queue.csv" },
      output: (value) => {
        if (typeof value !== "object" || value === null) {
          return false;
        }
        const result = value as { ok?: boolean; exceptionCount?: number };
        return result.ok === true && result.exceptionCount === 1;
      },
    });
    t.check(t.reply, includes(/Status:\s*exceptions/));
    t.check(t.reply, includes("Q-100"));
    t.check(t.reply, includes("Q-800"));
  },
});
