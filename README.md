# grill-deck

An MCP App and agent skill that turns design grilling rounds into a keyboard-first card deck inside your coding agent (such as T3 Code, Claude Code, or Codex).

Instead of answering long walls of text one turn at a time, the agent sends a round of independent (or conditionally linked) decisions to `grill_round`, and you blaze through them with the keyboard, add notes, park questions, or batch-accept low-risk picks — then send all answers back in one message.

## Quick start

### 1. Register the MCP server

**Claude Code**

```sh
claude mcp add grill-deck -- npx -y github:dhruvkelawala/grill-deck
```

**Codex**

```sh
codex mcp add grill-deck -- npx -y github:dhruvkelawala/grill-deck
```

**T3 Code / generic MCP JSON**

```json
{
  "mcpServers": {
    "grill-deck": {
      "command": "npx",
      "args": ["-y", "github:dhruvkelawala/grill-deck"]
    }
  }
}
```

> **Faster startup (optional):** Clone once and point your MCP config at `node /path/to/grill-deck/server.mjs` after `npm install` to skip `npx` lookup overhead.

### 2. Install the skill

```sh
npx skills add dhruvkelawala/grill-deck
```

Start a new thread and invoke `/grilling-deck` (or ask your agent to grill a plan using the deck).

## Using the deck

- Click the deck once to focus it for keyboard controls.
- **`Enter`** accepts the highlighted pick (the agent's recommendation is first).
- **`1`–`4`** picks another option.
- **`N`** attaches a note to the current card.
- **`?`** asks the agent about the current card — press **`Enter`** (`Ask agent now`) to send the question to chat immediately (preserving your progress so the agent can answer and reopen the deck), or click **`Park for end`** to bundle questions with your final answers.
- **`←`** goes back to the previous card. You can also flick/drag a card right to accept.
- **Switching threads:** if your host unmounts the deck while you switch away, click **`Resume saved progress`** when you return to reopen the round where you left off.
- **`YOLO`** opens a batch checklist of `safe` (cheap-to-change) cards only — tick what you agree with and hold to accept.
- **`Send to agent`** posts all settled answers back to the thread as a single message.

## Preview the UI locally

Open [`deck.html`](deck.html) directly in any browser to try the interactive deck with its built-in sample round — no MCP host required.

## Configuration & limits

- **Host detection:** Hosts that advertise MCP Apps (`io.modelcontextprotocol/ui`) or set `CLAUDE_CODE_ENTRYPOINT=t3-code` render the interactive deck automatically. Other clients receive a numbered plain-text fallback.
- **Override rendering:** Set `GRILL_DECK_FORCE=1` in the MCP server's environment to force deck rendering on hosts that support MCP Apps without advertising the capability, or `GRILL_DECK_FORCE=0` to force the plain-text fallback.
- **Top-level agent only:** Subagents cannot display MCP App decks; the top-level thread agent must call `grill_round`.
- **Single-choice cards:** Each card takes 2–4 options and may conditionally depend on an earlier card via `when`. Open-ended or multi-select questions stay in chat.

## Development

```sh
npm install
npm test
```

`npm test` runs server validation tests (`tests/round.test.mjs`) and headless Chromium UI tests (`tests/deck.test.mjs`, requires `chromium`).

## License

MIT
