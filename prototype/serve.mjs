// PROTOTYPE, throwaway: serves the deck prototype at http://localhost:4173. Run with `npm run prototype`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = { "/": "prototype/index.html", "/deck.html": "deck.html", "/before.html": "prototype/before.html" };

createServer(async (req, res) => {
  const file = files[new URL(req.url, "http://x").pathname];
  if (!file) return res.writeHead(404).end("not found");
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(await readFile(join(repo, file)));
}).listen(4173, () => console.log("Deck prototype: http://localhost:4173/"));
