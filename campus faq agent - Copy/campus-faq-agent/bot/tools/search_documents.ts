import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { searchDocuments } from "../lib/search.js";

export default defineTool({
  description:
    "Search the campus department documents. This is the only source of campus facts. Returns matching passages, or an empty list when nothing in the documents answers the query.",
  effect: "read",
  inputSchema: z.object({
    query: z.string().describe("The student's question, or a short keyword query."),
  }),
  execute({ query }) {
    const matches = searchDocuments(query);
    return {
      query,
      matchCount: matches.length,
      matches,
    };
  },
});
