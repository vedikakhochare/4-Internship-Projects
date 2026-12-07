import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "workflow-automation",
  description:
    "Reads a work-queue spreadsheet, flags exceptions, and writes a status note.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  tools: ["read", "grep"],
});
