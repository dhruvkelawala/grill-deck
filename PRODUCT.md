# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers who build with a coding agent (T3 Code, Claude Code, Codex) and install grill-deck from GitHub as a public MIT package. They meet the deck in the middle of a planning conversation, when their agent wants a batch of design decisions settled before it writes code. The job is to read each decision, accept the agent's recommendation or pick another option, leave a note or park a question, and send every answer back in one message, quickly and without losing track.

## Product Purpose

Turns an agent's "grilling" round, a frontier of independent or conditionally linked single-choice decisions, into a keyboard-first deck inside the agent's thread, so the developer settles a dozen decisions in a minute instead of answering a wall of text turn by turn. Success: every consequential decision is consciously answered, cheap ones go through fast, nothing is silently assumed, and the agent gets one structured answer message.

## Positioning

The agent's recommendation is always the first option and accepting it is one key. Triage (`you` / `look` / `safe`) tells the developer where their attention is needed, conditional cards (`when`) ask follow-ups only on the branch that needs them, and only `safe` cards can be batch-accepted from a list.

## Operating Context

- Rendered as an MCP Apps page in an iframe inside the host's chat thread, at the thread's width (roughly 360px on phones to about 760px on desktop). The host sends theme variables and a light or dark theme; non-MCP-Apps clients get a plain-text fallback instead.
- Used in short bursts, mostly by keyboard: Enter accepts, 1–4 choose, N note, ? ask, ← back. Touch users flick or tap.
- The round arrives as the tool's arguments; progress is saved to the thread's model context; answers go back with `ui/message` after the developer confirms in the host.
- A standalone `deck.html` with a sample round is the local preview.

## Capabilities and Constraints

- Single-file `deck.html`, no build step, no external network requests; vanilla JS. The server injects nothing as HTML; all agent text is escaped.
- Cards: 2–4 options, the first is the agent's pick; optional built-in mockups (`full`, `sheet`, `inline`, `list`, `grid`, `split`, `tabs`, `modal`); optional `when` dependency on an earlier card.
- Views: deck, YOLO batch list (safe, untouched, non-parent cards only; hold to confirm), summary with send/copy, a stale-round gate, and an error notice.
- Behaviour, answer text format, saving and sending are covered by `tests/deck.test.mjs` and must keep passing.
- Visual decision (2026-12-03): the deck has its own visual identity but follows the host's light/dark theme; it may borrow the host's font and radius.
- None of the incumbent visual traits (card stack and flick, the "YOLO" name, confetti, per-category colours) is binding (user, 2026-12-03). Behaviour stays.
- Redesign decisions from three real grilling rounds (deck-redesign-r1 to r3, 2026-12-03):
  - Nothing slowed the user down; the problem was that grilling felt boring. Excitement comes from watching the plan take shape as answers land.
  - The user can write their own answer on any card ("Other" row, key = next number or O). The agent treats it as a proposal it checks first.
  - Note and Ask are one box with a "needs a reply" switch; a reply-needed note parks the card.
  - Cards are grouped under Needs you / Worth a look / Wave through; the names stay. Batch accept stays as a tick list called "Accept easy ones".
  - A quick slide after each accept, no flick gesture. Counts on one line then the answer list at the end; no confetti or stat tiles.
  - Laptop first; phones only have to work.
  - Plan lines come from an optional agent-written sentence per option (`p`), falling back to area plus label; both are being compared.
  - After playing the real rounds in a prototype (2026-12-03): the look is bold (cobalt card, lime selection) in dark and light. List and one-card layouts are a toggle the user switches (L), not a server-side trial; the answers record the layout and how often it was switched. Type filters (All / Needs you / Worth a look / Wave through) came back.

## Evidence on Hand

- Sample round in `deck.html` (`capability-dashboard-v1`, 16 cards) is the only demonstration content.
- No users, testimonials or metrics exist; do not invent any.

## Product Principles

1. The agent's pick is one keystroke away; changing it costs one more.
2. Attention goes where the triage says: hard-to-undo cards stand out, cheap ones get out of the way.
3. Nothing is assumed silently: every answer, note, parked question and skipped branch is reported back explicitly.
4. The deck lives inside someone else's app and must feel at home there while staying recognisable.

## Accessibility & Inclusion

Full keyboard operation, visible focus, `prefers-reduced-motion` respected, and usable at phone width with touch.
