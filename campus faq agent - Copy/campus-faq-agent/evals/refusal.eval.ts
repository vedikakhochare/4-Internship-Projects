import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["refusal"],
  description: "A question outside the department documents is refused.",
  async test(t) {
    await t.send("What is the campus mascot, and how much does a parking permit cost?");
    t.succeeded();
    t.calledTool("search_documents");
    t.check(t.reply, includes(/I don't know/));
  },
});
