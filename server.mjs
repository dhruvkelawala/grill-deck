#!/usr/bin/env node
// Grill deck: a stdio MCP server with one tool, grill_round, that shows a round of decisions as an MCP Apps page.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));
/** Mockup names the page can draw. Keep in step with MOCK in deck.html. */
const MOCKUPS = ["full", "sheet", "inline", "list", "grid", "split", "tabs", "modal"];

const server = new McpServer({ name: "grill-deck", version: "0.6.0" });

const DECK_PATH = join(here, "deck.html");
const DECK_URI = "ui://grill-deck/deck.html";
const FIXTURE = /(<script id="round" type="application\/json">)[\s\S]*?(<\/script>)/;

const line = (max) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[A-Za-z0-9][\w.-]{0,47}$/);
const card = z.strictObject({
  id: id.describe("Stable id, unique in the round. The answers name cards by this id."),
  a: z.string().max(30).optional().describe("Area label, one or two words."),
  k: z.enum(["you", "look", "safe"]).describe(
    "How much the decision needs the user. 'you': hard to undo, a matter of taste, or anything about access, security, " +
      "data or money. 'look': adds work, or you are less sure. 'safe': cheap to change after it is built, and nothing else. " +
      "Only 'safe' cards can be accepted from a list without being opened, so when in doubt use 'look'.",
  ),
  t: line(60).describe("Why it has that category, in a few words."),
  q: line(240).describe("The question, one plain sentence, no project jargon."),
  w: z.string().max(300).optional().describe("One line of reasoning for your pick."),
  o: z.array(z.tuple([line(90), z.string().max(140)])).min(2).max(4).describe("Options as [label, detail]. The first is your pick."),
  p: z.array(line(160)).optional().describe(
    "Optional, one per option: the decision as a short sentence, e.g. 'Build the frontend in Solid with Vite'. " +
      "The deck shows the chosen one as a line of the plan taking shape. Without it, the line is the area and the option label.",
  ),
  m: z.array(z.enum(MOCKUPS)).optional().describe(
    "Optional built-in mockups, one per option. Phone: full (detail page), sheet (bottom sheet), inline (expands in a list). " +
      "Screen: list, grid, split (sidebar and content), tabs, modal.",
  ),
  when: z.strictObject({ id, is: z.union([z.number().int().min(0), z.array(z.number().int().min(0)).min(1).max(4)]) }).optional().describe(
    "Ask this card only if an earlier card was answered with option index `is` (one index, or a list of them). " +
      "Use it for every follow-up question. A card that others depend on cannot be 'safe'.",
  ),
});
const round = z.strictObject({
  id: id.describe("Stable id for this round."),
  title: line(80),
  cards: z.array(card).min(1).max(40),
});
const answers = z.record(
  id,
  z.strictObject({
    c: z.number().int().min(0).describe("Index of the chosen option."),
    o: z.string().max(200).describe("Label of the chosen option, exactly as saved. An answer whose label no longer matches is dropped."),
    own: z.string().trim().min(1).max(300).optional().describe("The user's own answer, when c is one past the last option."),
    note: z.string().max(600).optional(),
    ask: z.string().max(600).optional().describe("The user's question, for a parked card."),
  }),
);

/** Rules the schema cannot say. Returns a list of problems, empty when the round is fine. */
/** One rule for text, the same one the page applies: runs of whitespace become one space. */
const norm = (text) => text.replace(/\s+/g, " ").trim();
const normRound = (given) => ({
  ...given,
  title: norm(given.title),
  cards: given.cards.map((c) => ({ ...c, q: norm(c.q), t: norm(c.t), o: c.o.map(([label, detail]) => [norm(label), norm(detail)]), ...(c.p && { p: c.p.map(norm) }) })),
});

function roundProblems({ cards }) {
  const problems = [];
  const seen = new Map();
  const parents = new Set();
  cards.forEach((c, n) => {
    if (seen.has(c.id)) problems.push(`cards[${n}].id "${c.id}" is used twice`);
    if (new Set(c.o.map((o) => o[0])).size !== c.o.length) problems.push(`cards[${n}].o has two options with the same label`);
    if (c.m && c.m.length !== c.o.length) problems.push(`cards[${n}].m needs one mockup per option`);
    if (c.p && c.p.length !== c.o.length) problems.push(`cards[${n}].p needs one sentence per option`);
    if (c.when) {
      const parent = seen.get(c.when.id);
      if (!parent) problems.push(`cards[${n}].when.id "${c.when.id}" is not an earlier card`);
      else if ([c.when.is].flat().some((i) => i >= parent.o.length)) problems.push(`cards[${n}].when.is is not an option of "${c.when.id}"`);
      else parents.add(c.when.id);
    }
    seen.set(c.id, c);
  });
  for (const parentId of parents) {
    if (seen.get(parentId).k === "safe") problems.push(`card "${parentId}" decides whether other cards are asked, so it cannot be 'safe'; use 'look' or 'you'`);
  }
  return problems;
}

/** Saved answers that still fit the round, and the ids of those that do not. */
function sortAnswers({ cards }, saved = {}) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const kept = {};
  const dropped = [];
  for (const [cardId, answer] of Object.entries(saved)) {
    const c = byId.get(cardId);
    const picked = c && answer.c < c.o.length && norm(answer.o) === c.o[answer.c][0];
    const theirOwn = c && answer.c === c.o.length && answer.own;
    if (picked || theirOwn) kept[cardId] = answer;
    else dropped.push(cardId);
  }
  return { kept, dropped };
}

/** The same round as a numbered list, for a client that cannot show the page. */
function asText(given, kept = {}) {
  const lines = given.cards.map((c, n) => {
    const dep = c.when ? ` (only if ${c.when.id} is option ${[c.when.is].flat().map((i) => i + 1).join(" or ")})` : "";
    const a = kept[c.id];
    const was = a && (a.c === c.o.length ? `their own answer "${a.own}"` : `option ${a.c + 1}`);
    const had = !a ? "" : a.ask ? `\n   Parked earlier with the question: ${a.ask}` : `\n   Already answered: ${was}${a.note ? ` (note: ${a.note})` : ""}. Do not ask again.`;
    return `${n + 1}. [${c.id}] ${c.q}${dep}\n   ${c.o.map((o, i) => `${i + 1}) ${o[0]}${i === 0 ? " (pick)" : ""}`).join("  ")}${had}`;
  });
  return (
    "This client cannot show the deck, so nothing is on screen. Ask this round in text instead: show the user the list below " +
    "and accept 'ok' for every pick not yet answered, 'N: answer' to change one, and 'N?' as a question about one.\n\n" +
    lines.join("\n")
  );
}

registerAppResource(
  server,
  "Grill deck",
  DECK_URI,
  { description: "Interactive grilling deck.", _meta: { ui: { prefersBorder: false, permissions: { clipboardWrite: {} } } } },
  async () => ({
    contents: [
      {
        uri: DECK_URI,
        mimeType: RESOURCE_MIME_TYPE,
        // The page is fixed. The round reaches it as the tool's arguments, never as text put into this HTML.
        text: (await readFile(DECK_PATH, "utf8")).replace(FIXTURE, "$1{}$2"),
        _meta: { ui: { prefersBorder: false, permissions: { clipboardWrite: {} } } },
      },
    ],
  }),
);

registerAppTool(
  server,
  "grill_round",
  {
    title: "Grill round",
    description:
      "Shows one round of decisions to the user as an interactive deck in the thread. Put in a round only single-choice " +
      "questions that do not depend on each other, or that say what they depend on with `when`. Ask free-text and " +
      "multi-choice questions in chat instead. After calling this, end your turn: the answers arrive as the user's next " +
      "message, starting with 'Grill answers for round'. Cards the user accepted by ticking them in a list got less attention " +
      "than cards answered one by one. The user can also write their own answer to any card; treat it as a proposal to check. Call this from the top-level agent: a subagent's call shows no deck. To reopen a " +
      "round, call again with the same round and the `answers` already given.",
    inputSchema: z.strictObject({ round, answers: answers.optional() }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: DECK_URI } },
  },
  async ({ round: raw, answers: saved }) => {
    const given = normRound(raw);
    const problems = roundProblems(given);
    if (problems.length) {
      return { isError: true, content: [{ type: "text", text: `The round was not shown. Fix: ${problems.join("; ")}.` }] };
    }
    const { kept, dropped } = sortAnswers(given, saved);
    const lost = dropped.length ? ` Saved answers left out because they no longer match the round: ${dropped.join(", ")}.` : "";
    // Claude Code under T3 shows apps without advertising the extension, so the capability alone cannot decide.
    const ui = server.server.getClientCapabilities()?.extensions?.["io.modelcontextprotocol/ui"];
    const canShow = ui?.mimeTypes?.includes(RESOURCE_MIME_TYPE) || process.env.CLAUDE_CODE_ENTRYPOINT === "t3-code" || process.env.GRILL_DECK_FORCE === "1";
    if (!canShow || process.env.GRILL_DECK_FORCE === "0") return { content: [{ type: "text", text: asText(given, kept) + lost }] };
    const shown = {
      roundId: given.id,
      cards: given.cards.length,
      shownAt: Date.now(),
      next:
        `Round "${given.id}" is on screen with ${given.cards.length} cards. End your turn now and wait. ` +
        "The answers arrive as the user's next message. Do not ask these questions again in text." + lost,
    };
    // One JSON block: some hosts hand the model only structuredContent, others only the text.
    return { content: [{ type: "text", text: JSON.stringify(shown) }], structuredContent: shown };
  },
);

await server.connect(new StdioServerTransport());
console.error("[grill-deck] ready");
