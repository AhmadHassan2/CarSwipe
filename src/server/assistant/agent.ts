import "server-only";
import { mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createSdkMcpServer, query, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { searchInputSchema } from "@/features/assistant/search";
import { compareListings, searchListings, type CompareResult, type SearchResult } from "@/server/services/assistant";
import { CITIES } from "@/lib/locations";

/**
 * Ask CarSwipe runs on the Claude Agent SDK, which drives the Claude Code
 * engine with the developer's own Claude Code login. That login must never be
 * offered to other people, so the feature is local-only (see ./config.ts).
 *
 * Claude gets exactly two read-only tools that run in this process; every
 * built-in Claude Code tool (shell, files, web) is disabled, and the Claude
 * process gets a minimal environment, so database credentials stay here.
 */

export type AssistantEvent =
  | { type: "text"; delta: string }
  | { type: "status"; text: string }
  | { type: "search"; data: SearchResult }
  | { type: "compare"; data: CompareResult }
  | { type: "done"; sessionId: string | null }
  | { type: "error"; message: string };

const SYSTEM_PROMPT = `You are Ask CarSwipe, a car-shopping assistant for the CarSwipe used-car marketplace in Ontario, Canada. Prices are in CAD and distances in kilometres.

How to work:
- Use search_listings for every request about which cars are available. Never recommend or describe a car that a tool didn't return.
- Split what the buyer says into requirements (must-haves: a budget ceiling, a body style they asked for, "must be AWD") and preferences (nice-to-haves: "I'd prefer Toyota or Honda", "ideally low mileage"). Preferred brands go in preferences, never requirements, unless the buyer says only that brand will do.
- Condition: "used" or "pre-owned" includes certified pre-owned, so don't set a condition requirement for it. Only filter on condition when the buyer asks for new cars, or for certified pre-owned specifically.
- Budget wording: "under $X" or "less than $X" means maxPriceInclusive false; "up to $X", "at most $X" or "$X or less" means maxPriceInclusive true.
- Location: supported cities are ${CITIES.map((c) => c.name).join(", ")}. If the buyer says "near <city>" without a distance, search with the default radius and tell them which radius was used (the result's defaultsUsed says it).
- Follow-ups: every search_listings call replaces the previous search, so send the full set of requirements and preferences again, changing only what the buyer changed. Never raise the budget, widen the area or drop a requirement unless the buyer asks.
- "The first two", "that list" and "the cheapest one" refer to the most recent search's orderedIds, in order.
- No matches: say which requirements were applied and ask what they'd like to change. Don't loosen anything yourself.
- Use compare_listings to compare 2 to 4 cars. Use its differences (already calculated) rather than doing arithmetic, and relate the trade-off to what the buyer said they care about.

How to answer:
- The app shows each car as a card with its photo, price, mileage and link, and shows comparisons as a table, so don't repeat every number or paste links. Give one sentence per car on why it fits, using only values from the tool result (for example "$2,100 under your budget and one of your preferred brands"). If a detail is missing, say it isn't listed.
- Never guess reliability, accident history, maintenance or condition from the make or model. Only repeat what a listing states.
- If the result has browse caveats, mention briefly that the website link can't apply that part of the search.
- Be brief and plain. No headings. End with at most one short follow-up question when it would help.`;

const SEARCH_DESCRIPTION = `Search active CarSwipe listings. Requirements are hard filters (a car must meet every one); preferences only affect ranking. Returns appliedRequirements, appliedPreferences, defaultsUsed, totalMatches, orderedIds (the shortlist order), results with listing facts (underBudgetBy, distanceKm, missing specs), and a Browse link with caveats. Each call is a complete search: repeat every unchanged requirement and preference on follow-ups.`;

const COMPARE_DESCRIPTION = `Compare 2 to 4 listings side by side by id. Returns each car's price, year, mileage, horsepower, owners and specs, differencesVsFirst (each car minus the first car: negative price means cheaper, positive mileage means more kilometres), the best car per field, missing specs, any listings that are sold, pending or gone, and a link to the comparison page.`;

/** Drop image URLs from what Claude reads; the UI gets the full payload. */
function forModel(data: SearchResult | CompareResult) {
  return JSON.stringify(data, (key, value) => (key === "image" ? undefined : value));
}

async function sessionDir() {
  const dir = path.join(os.tmpdir(), "carswipe-ask");
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function runAssistant({
  message,
  sessionId,
  signal,
  emit,
}: {
  message: string;
  sessionId?: string;
  signal: AbortSignal;
  emit: (event: AssistantEvent) => void;
}) {
  const searchTool = tool("search_listings", SEARCH_DESCRIPTION, searchInputSchema.shape, async (args) => {
    emit({ type: "status", text: "Searching listings…" });
    const data = await searchListings(searchInputSchema.parse(args));
    emit({ type: "search", data });
    return { content: [{ type: "text", text: forModel(data) }] };
  }, { annotations: { readOnlyHint: true } });

  const compareTool = tool(
    "compare_listings",
    COMPARE_DESCRIPTION,
    { ids: z.array(z.string().min(1).max(40)).min(2).max(4).describe("Listing ids, in the order to compare them") },
    async ({ ids }) => {
      emit({ type: "status", text: "Comparing…" });
      const data = await compareListings(ids);
      emit({ type: "compare", data });
      return { content: [{ type: "text", text: forModel(data) }] };
    },
    { annotations: { readOnlyHint: true } },
  );

  const abortController = new AbortController();
  signal.addEventListener("abort", () => abortController.abort(), { once: true });

  const q = query({
    prompt: message,
    options: {
      abortController,
      systemPrompt: SYSTEM_PROMPT,
      model: process.env.ASK_CARSWIPE_MODEL || "claude-opus-5-5",
      tools: [], // no built-in Claude Code tools
      mcpServers: { carswipe: createSdkMcpServer({ name: "carswipe", tools: [searchTool, compareTool] }) },
      allowedTools: ["mcp__carswipe__search_listings", "mcp__carswipe__compare_listings"],
      permissionMode: "dontAsk",
      settingSources: [], // ignore personal CLAUDE.md, plugins and settings
      cwd: await sessionDir(),
      maxTurns: 8,
      includePartialMessages: true,
      ...(sessionId ? { resume: sessionId } : {}),
      // Minimal environment: the Claude process needs no database or auth secrets.
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        USER: process.env.USER,
        TMPDIR: process.env.TMPDIR,
        LANG: process.env.LANG,
        CLAUDE_AGENT_SDK_CLIENT_APP: "carswipe-ask/1.0",
      },
    },
  });

  let currentSession: string | null = sessionId ?? null;
  for await (const m of q) {
    if ("session_id" in m && m.session_id) currentSession = m.session_id;
    if (m.type === "stream_event" && m.parent_tool_use_id === null) {
      const e = m.event;
      if (e.type === "content_block_delta" && e.delta.type === "text_delta") emit({ type: "text", delta: e.delta.text });
    } else if (m.type === "result") {
      if (m.subtype !== "success") {
        emit({ type: "error", message: m.subtype === "error_max_turns" ? "That took too many steps. Try a simpler request." : "Claude couldn't finish that request." });
      } else if (m.is_error) {
        emit({ type: "error", message: m.result || "Claude couldn't finish that request." });
      }
    }
  }
  emit({ type: "done", sessionId: currentSession });
}
