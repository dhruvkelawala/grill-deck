---
name: grilling-deck
description: Stress-test a plan, feature, or decision in fast rounds using the interactive `grill_round` card deck (with plain-text fallback). Use when the user invokes `/grilling-deck` or asks to grill with the deck.
---

# Grilling Deck

Interview the user relentlessly until every consequential branch of the design is settled and nothing material is silently assumed.

## 1. Work the decision tree in rounds

Model the open design space as a **decision tree**: each choice settles one branch and unlocks the choices downstream of it.

- **Ask the full frontier.** A round's frontier is every open decision whose prerequisites are already settled. Put the whole frontier into one round; never guess at an unsettled choice to ask downstream questions early (except via in-round `when` cards below).
- **Look up facts yourself.** Finding facts from the codebase, configs, git history, or tools is your job, never the user's. Read files or dispatch a sub-agent to settle factual prerequisites. Don't block unrelated frontier questions while a lookup runs: ask everything independent of it now and hold only the dependent branch for the next round.
- **Probe what actually hurts later.** Don't fill rounds with trivial wording tweaks. Push on boundaries, failure modes, reversibility, data/security implications, and scope cuts that would cause rework after building.

## 2. Deliver single-choice rounds as a deck

When `grill_round` is among your tools and you are the top-level agent, send each round's single-choice frontier in **one** `grill_round` call, then **end your turn immediately**. The answers arrive as the user's next message, starting with `Grill answers for round`.

Craft sharp cards:

- **Strong defaults:** Put your recommended pick first (`o[0]`) and explain why in one concrete line (`w`) grounded in what you found in the codebase. Give 2–4 genuinely distinct options (`[label, detail]`), never strawmen.
- **Plain language:** Write each question (`q`) as one plain sentence with no internal jargon, and give a 1–2 word area label (`a`).
- **In-round branching (`when`):** When a follow-up only matters after a specific answer to an earlier card in the same round, include it in the same round with `when: { id, is }` so the deck asks it only on that branch.
- **Honest triage (`k`):**
  - `you`: hard to reverse, taste or product feel, or anything touching access, security, data, or money.
  - `look`: adds meaningful work, close call, or any card that other cards depend on via `when`.
  - `safe`: genuinely cheap to change after building, and nothing else. Only `safe` cards can be batch-accepted from the easy-ones list — when in doubt, use `look`.
  - Explain the category in a few words in `t` (for example `"one-way schema change"` or `"easy UI tweak"`).
- **Plan lines (`p`):** Give one short sentence per option that states the decision as it would read in a spec, e.g. `"Build the frontend in Solid with Vite"`. The deck shows the chosen one as a line of the plan taking shape. Without `p`, the line is the area label and the option label.
- **Visual mockups (`m`):** For UI or layout decisions where shape matters, pass one built-in mockup per option (`full`, `sheet`, `inline`, `list`, `grid`, `split`, `tabs`, `modal`).

## 3. Handle chat follow-ups, mid-round questions, and resumes

- **Open-ended questions:** Decisions that need the user's own words or multi-select answers stay in chat, asked *after* the deck answers come back.
- **Mid-round questions (`Ask agent now`):** When the user asks about a single card mid-round, answer their question concisely in chat, then immediately call `grill_round` again with the same `round` and the settled `answers` from the latest draft snapshot in model context (omitting the card whose question you just answered so the deck opens directly on it), and end your turn.
- **Resuming a round (`Resume saved progress`):** When the user asks to reopen or resume a round (for example after switching threads), immediately call `grill_round` again with the same `round` and the `answers` from the latest draft snapshot in model context, then end your turn.
- **Parked cards (`Park for end`):** When the round ends with parked questions, answer each concisely in chat first, then carry those cards into the next round.
- **Notes:** Treat any user note on a card as a binding constraint or refinement on that choice.
- **Their own answers:** The user can write their own answer instead of picking an option. Treat it as a proposal: check it against the codebase and what is already settled. If it holds, adopt it. If it does not, say why in chat and ask that card again in the next round.
- **Cards accepted from the easy-ones list:** Cards ticked in the list got lighter scrutiny than cards answered individually. If a later decision raises the stakes of a card accepted that way, surface it again instead of treating it as deeply deliberated.

## 4. Converge before acting

After each round, update the tree, prune closed branches, recompute the frontier, and run the next round.

The session ends only when the frontier is empty. Summarize the settled decisions concisely and wait for the user to confirm shared understanding before writing code or taking action.

## 5. Fallback without the deck

If `grill_round` is unavailable, you are running as a sub-agent, or the tool returns a numbered text list instead of showing the deck, run the same frontier-round loop in chat: number each question, include your recommended pick (`➡️`) worded so `"ok"` / `"yes"` accepts every pick and `"N: …"` overrides one, and wait for the user's reply before the next round.
