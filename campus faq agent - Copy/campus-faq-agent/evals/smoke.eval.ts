import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke", "grounded"],
  description: "A library hours question is answered from the department documents.",
  async test(t) {
    await t.send("What are the Main Library hours on Sunday?");
    t.succeeded();
    t.calledTool("search_documents");
    t.check(t.reply, includes(/12:00 p\.m\./));
    t.check(t.reply, includes(/8:00 p\.m\./));
    t.check(t.reply, includes(/Source:/));
  },
});
