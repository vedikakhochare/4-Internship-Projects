import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import * as z from "zod/v4";

const REQUIRED = ["id", "owner", "amount", "due", "status"] as const;
const STATUSES = new Set(["open", "blocked", "done"]);
const MAX_BYTES = 1_000_000;
const MAX_ROWS = 5_000;

const ReviewResultSchema = z.object({
  ok: z.boolean(),
  path: z.string(),
  asOf: z.string(),
  rowCount: z.number(),
  exceptionCount: z.number(),
  exceptions: z.array(
    z.object({
      row: z.number(),
      id: z.string(),
      reasons: z.array(z.string()),
    }),
  ),
  cleanIds: z.array(z.string()),
  error: z.object({ code: z.string(), message: z.string() }).nullable(),
});

type ReviewResult = z.infer<typeof ReviewResultSchema>;

function fail(
  sheetPath: string,
  asOf: string,
  code: string,
  message: string,
): ReviewResult {
  return {
    ok: false,
    path: sheetPath,
    asOf,
    rowCount: 0,
    exceptionCount: 0,
    exceptions: [],
    cleanIds: [],
    error: { code, message },
  };
}

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function normalizeRelative(input: string): string | undefined {
  const trimmed = input.trim().replaceAll("\\", "/");
  if (trimmed === "" || trimmed.startsWith("/") || /^[A-Za-z]:/.test(trimmed)) {
    return undefined;
  }
  const parts = trimmed.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) {
    return undefined;
  }
  return parts.join("/");
}

function parseCsv(text: string): { rows: string[][] } | { error: string } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      row.push(cell.trim());
      cell = "";
      if (row.some((value) => value !== "")) {
        rows.push(row);
      }
      row = [];
      continue;
    }
    cell += ch;
  }

  if (inQuotes) {
    return { error: "A quoted field is missing its closing quote." };
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((value) => value !== "")) {
      rows.push(row);
    }
  }
  return { rows };
}

function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export default defineTool({
  description: prompt`
    Read a CSV work queue in the session workspace and flag exceptions.
    Use this before you write a status note. Pass the sheet path the user
    named. When they name no path, pass queue.csv.
    The result is the only source for row counts, ids, and reason codes.
  `,
  effect: "read",
  inputSchema: z.object({
    path: z
      .string()
      .describe("Workspace-relative CSV path. Defaults to queue.csv.")
      .default("queue.csv"),
  }),
  outputSchema: ReviewResultSchema,
  async execute({ path: requestedPath }, ctx): Promise<ReviewResult> {
    const asOf = utcDay(ctx.now());
    const relative = normalizeRelative(requestedPath);
    if (relative === undefined) {
      return fail(
        requestedPath.trim(),
        asOf,
        "bad_path",
        "Path must be a relative file path inside the workspace.",
      );
    }

    const absolute = path.resolve(ctx.workspaceDir, relative);
    const fromRoot = path.relative(ctx.workspaceDir, absolute);
    if (fromRoot.startsWith("..") || path.isAbsolute(fromRoot)) {
      return fail(
        relative,
        asOf,
        "bad_path",
        "Path must stay inside the workspace.",
      );
    }

    let info;
    try {
      info = await stat(absolute);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        return fail(relative, asOf, "not_found", `No file at ${relative}.`);
      }
      return fail(relative, asOf, "read_failed", `Could not read ${relative}.`);
    }
    if (!info.isFile()) {
      return fail(relative, asOf, "not_a_file", `${relative} is not a file.`);
    }
    if (info.size > MAX_BYTES) {
      return fail(
        relative,
        asOf,
        "file_too_large",
        `${relative} is larger than ${MAX_BYTES} bytes.`,
      );
    }

    let text: string;
    try {
      text = await readFile(absolute, "utf8");
    } catch {
      return fail(relative, asOf, "read_failed", `Could not read ${relative}.`);
    }
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
    if (text.trim() === "") {
      return fail(relative, asOf, "empty_file", `${relative} is empty.`);
    }

    const parsed = parseCsv(text);
    if ("error" in parsed) {
      return fail(relative, asOf, "bad_csv", parsed.error);
    }
    const [header, ...data] = parsed.rows;
    if (header === undefined) {
      return fail(relative, asOf, "empty_file", `${relative} is empty.`);
    }

    const columns = new Map<string, number>();
    for (let index = 0; index < header.length; index++) {
      const name = header[index]?.toLowerCase() ?? "";
      if (name === "") {
        return fail(relative, asOf, "bad_header", "The header has a blank column name.");
      }
      if (columns.has(name)) {
        return fail(relative, asOf, "bad_header", `The header repeats "${name}".`);
      }
      columns.set(name, index);
    }
    const missing = REQUIRED.filter((name) => !columns.has(name));
    if (missing.length > 0) {
      return fail(
        relative,
        asOf,
        "bad_header",
        `The header is missing ${missing.join(", ")}.`,
      );
    }
    if (data.length === 0) {
      return fail(relative, asOf, "no_rows", `${relative} has a header and no data rows.`);
    }
    if (data.length > MAX_ROWS) {
      return fail(
        relative,
        asOf,
        "too_many_rows",
        `${relative} has ${data.length} data rows. The limit is ${MAX_ROWS}.`,
      );
    }

    const indexOf = (name: string) => columns.get(name) ?? 0;
    const cell = (cells: string[], name: string) => cells[indexOf(name)] ?? "";

    const idCounts = new Map<string, number>();
    for (const cells of data) {
      const id = cell(cells, "id");
      if (id !== "") {
        idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
      }
    }

    const exceptions: ReviewResult["exceptions"] = [];
    const cleanIds: string[] = [];
    for (let index = 0; index < data.length; index++) {
      const cells = data[index] ?? [];
      const id = cell(cells, "id");
      const owner = cell(cells, "owner");
      const amount = cell(cells, "amount");
      const due = cell(cells, "due");
      const status = cell(cells, "status").toLowerCase();
      const reasons: string[] = [];

      if (id === "") {
        reasons.push("missing_id");
      } else if ((idCounts.get(id) ?? 0) > 1) {
        reasons.push("duplicate_id");
      }
      if (owner === "") {
        reasons.push("missing_owner");
      }
      if (amount === "") {
        reasons.push("missing_amount");
      } else if (!/^-?\d+(\.\d+)?$/.test(amount)) {
        reasons.push("amount_not_a_number");
      } else if (Number(amount) <= 0) {
        reasons.push("amount_not_positive");
      }
      const dueOk = due !== "" && isIsoDate(due);
      if (due === "") {
        reasons.push("missing_due");
      } else if (!dueOk) {
        reasons.push("due_not_a_date");
      }
      if (status === "") {
        reasons.push("missing_status");
      } else if (!STATUSES.has(status)) {
        reasons.push("status_unknown");
      }
      if (
        dueOk &&
        due < asOf &&
        (status === "open" || status === "blocked")
      ) {
        reasons.push("overdue");
      }

      if (reasons.length > 0) {
        exceptions.push({ row: index + 2, id, reasons });
      } else if (id !== "") {
        cleanIds.push(id);
      }
    }

    return {
      ok: true,
      path: relative,
      asOf,
      rowCount: data.length,
      exceptionCount: exceptions.length,
      exceptions,
      cleanIds,
      error: null,
    };
  },
});
