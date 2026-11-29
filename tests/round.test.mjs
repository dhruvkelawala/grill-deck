#!/usr/bin/env node
// Checks grill_round: a good round is shown, bad rounds are refused, and the page is served without a fixture.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const here = dirname(fileURLToPath(import.meta.url));
const client = new Client({ name: "grill-round-verify", version: "0.0.1" }, { capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(here, "..", "server.mjs")], stderr: "ignore" }));
const ok = (name, detail) => console.log(`ok  ${name}${detail ? `  ${detail}` : ""}`);
const call = async (args) => { try { return await client.callTool({ name: "grill_round", arguments: args }); } catch (error) { return { isError: true, content: [{ type: "text", text: String(error.message) }] }; } };
const refused = async (name, args) => { const r = await call(args); assert.equal(r.isError, true, name); ok(`refused: ${name}`, r.content[0].text.replace(/\s+/g, " ").slice(0, 110)); };

const page = await readFile(join(here, "..", "deck.html"), "utf8");
const good = JSON.parse(page.match(/<script id="round" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const { tools } = await client.listTools();
const tool = tools.find((t) => t.name === "grill_round");
assert.equal(tool._meta.ui.resourceUri, "ui://grill-deck/deck.html");
assert.equal(tool.annotations.readOnlyHint, true);

const shown = await call({ round: good, answers: { stack: { c: 1, o: "Change one layer", note: "StyleX" } } });
assert.equal(shown.isError ?? false, false, JSON.stringify(shown.content));
ok("the sample round is accepted", shown.structuredContent.next.slice(0, 70));

const c = (over) => ({ id: "a", k: "safe", t: "why", q: "Question?", o: [["A", ""], ["B", ""]], ...over });
await refused("unknown category", { round: { id: "r", title: "t", cards: [c({ k: "<img>" })] } });
await refused("one option only", { round: { id: "r", title: "t", cards: [c({ o: [["A", ""]] })] } });
await refused("empty round", { round: { id: "r", title: "t", cards: [] } });
await refused("unknown field", { round: { id: "r", title: "t", cards: [c({ html: "<b>x</b>" })] } });
await refused("duplicate id", { round: { id: "r", title: "t", cards: [c(), c()] } });
await refused("when points forward", { round: { id: "r", title: "t", cards: [c({ when: { id: "b", is: 0 } }), c({ id: "b" })] } });
await refused("when names a missing option", { round: { id: "r", title: "t", cards: [c(), c({ id: "b", when: { id: "a", is: 5 } })] } });
const mocks = await call({ round: { id: "r", title: "t", cards: [c({ k: "you", m: ["split", "modal"] })] } });
assert.equal(mocks.isError ?? false, false, JSON.stringify(mocks.content));
ok("screen mockups are accepted");
await refused("unknown mockup", { round: { id: "r", title: "t", cards: [c({ m: ["constructor", "full"] })] } });
await refused("two options with one label", { round: { id: "r", title: "t", cards: [c({ o: [["Custom", "x"], ["Custom", "y"]] })] } });
await refused("a safe card that gates another", { round: { id: "r", title: "t", cards: [c(), c({ id: "b", k: "you", when: { id: "a", is: 0 } })] } });
await refused("reserved id", { round: { id: "r", title: "t", cards: [c({ id: "__proto__" })] } });
await refused("two labels that differ only in spacing", { round: { id: "r", title: "t", cards: [c({ o: [["Team   access", ""], ["Team access", ""]] })] } });
await refused("a saved answer without its label", { round: { id: "r", title: "t", cards: [c()] }, answers: { a: { c: 0 } } });
const stale = await call({ round: { id: "r", title: "t", cards: [c({ o: [["Tailscale  only", ""], ["B", ""]] }), c({ id: "b" })] }, answers: { a: { c: 0, o: "Tailscale only" }, b: { c: 0, o: "Old label" }, zzz: { c: 0, o: "A" } } });
assert.equal(stale.isError ?? false, false, JSON.stringify(stale.content));
assert.match(stale.structuredContent.next, /left out because they no longer match the round: b, zzz\./);
ok("stale saved answers are dropped one by one, and spacing in a label does not matter", stale.structuredContent.next.slice(-70));
const listOk = await call({ round: { id: "r", title: "t", cards: [c({ k: "look" }), c({ id: "b", k: "you", when: { id: "a", is: [0, 1] } })] }, answers: { a: { c: 1, o: "B", ask: "why?" } } });
assert.equal(listOk.isError ?? false, false, JSON.stringify(listOk.content));
assert.equal(typeof listOk.structuredContent.shownAt, "number");
ok("a when-list, a parked answer and shownAt are accepted");
await refused("question too long", { round: { id: "r", title: "t", cards: [c({ q: "x".repeat(300) })] } });

const { contents } = await client.readResource({ uri: tool._meta.ui.resourceUri });
assert.equal(contents[0].mimeType, "text/html;profile=mcp-app");
assert.match(contents[0].text, /<script id="round" type="application\/json">\{\}<\/script>/);
assert.ok(!contents[0].text.includes("capability-dashboard-v1"));
ok("the page is served with an empty fixture", `${contents[0].text.length} bytes`);
const noT3 = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "CLAUDE_CODE_ENTRYPOINT" && k !== "GRILL_DECK_FORCE"));
const plain = new Client({ name: "text-only", version: "0.0.1" }, { capabilities: {} });
await plain.connect(new StdioClientTransport({ command: process.execPath, args: [join(here, "..", "server.mjs")], env: noT3, stderr: "ignore" }));
const asList = await plain.callTool({ name: "grill_round", arguments: { round: good } });
assert.match(asList.content[0].text, /cannot show the deck/);
const resumed = await plain.callTool({ name: "grill_round", arguments: { round: good, answers: { stack: { c: 1, o: "Change one layer", note: "StyleX" }, access: { c: 0, o: "Tailscale only", ask: "Who signs off?" } } } });
assert.match(resumed.content[0].text, /Already answered: option 2 \(note: StyleX\)/);
assert.match(resumed.content[0].text, /Parked earlier with the question: Who signs off\?/);
ok("the text list keeps answers and parked questions from an earlier deck");
assert.match(asList.content[0].text, /1\. \[stack\] Lock the frontend stack\?/);
assert.ok(!/on screen with/.test(asList.content[0].text));
ok("a client without the app capability gets the round as a numbered list");
await plain.close();
// Claude Code under T3 sends no app capability, yet T3 shows the page: the server must still say the deck is on screen.
const t3 = new Client({ name: "claude-code-like", version: "0.0.1" }, { capabilities: { roots: { listChanged: true }, elicitation: {} } });
await t3.connect(new StdioClientTransport({ command: process.execPath, args: [join(here, "..", "server.mjs")], env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: "t3-code" }, stderr: "ignore" }));
const inT3 = await t3.callTool({ name: "grill_round", arguments: { round: good } });
assert.equal(typeof inT3.structuredContent.shownAt, "number");
assert.match(inT3.content[0].text, /"shownAt":\d+/);
ok("under T3's Claude the deck is reported as on screen, with shownAt in both the text and the structured result");
await t3.close();
await client.close();
console.log("\nROUND CHECKS PASSED");
