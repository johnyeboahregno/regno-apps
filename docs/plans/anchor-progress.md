# Plan: /anchor, the Anchor platform build as levels of the solution

- Ticket: #28
- Branch: `feature/28-anchor-progress`
- Decision: [ADR 0006](../adr/0006-anchor-progress-tracker.md)

## Goal
A page at `apps.regno.ai/anchor` showing the build of the Anchor platform as levels of the solution. Each block is a phase of the
work plan, filling as that phase's items are done, with a percentage per phase and overall. A phase's level comes from what it
depends on, and lines show what builds on what. It updates live while the work happens. (Until 2026-12-19 it was drawn as a house
with named rooms; the owner asked for levels and relationships instead, ANC-13.)

## Requirements
| ID | Requirement |
|---|---|
| ANC-1 | `/anchor` and `/anchor/events` need Sign in with Regno (a page visit is sent to sign in; other requests get 401). |
| ANC-2 | One block per phase of the plan. Phases, their goals, items and dependencies come from the private plan snapshot; the committed example is used when there is none. |
| ANC-3 | Item states `todo`, `doing`, `done`. Room % = (done + ½ doing) / items, never shown as 100 until all are done. Overall % is weighted by items. |
| ANC-4 | Blocks fill to their % from the bottom up, coloured by state. "Every level complete" shows when everything is done. |
| ANC-5 | `GET /anchor/events`: Server-Sent Events, a `progress` event with the whole snapshot at once and on every change, a ping every 15 s. |
| ANC-6 | `POST /anchor/api/progress` with `Authorization: Bearer <token>` (Secret `regno-apps-progress`). 404 with no token configured, 401 for a wrong one, 400 for unknown items or states, 415 for non-JSON, 413 over 64 KiB. |
| ANC-7 | `scripts/anchor-progress.ts` records progress in the local snapshot and pushes it when `ANCHOR_PROGRESS_TOKEN` is set. |
| ANC-8 | Choosing a phase (click, or Enter / Space) lists its items with their state; a feed shows the latest notes. |
| ANC-9 | Regno theme tokens only, dark and light; works on phone and desktop. |
| ANC-10 | The plan and progress are never committed, and never in the page's JavaScript (ADR 0006). |
| ANC-11 | Mind-map cards: each phase is a card with a coloured header (grey to do, blue in progress, green done) showing its "PHASE" key and percentage, then its goal and a progress meter along the bottom; a tick marks a finished phase. Levels are labelled bands. Lines are elbow connectors with at least two corners (up out of the phase built on, across in the gap below the phase that needs it, up into it), green from a completed phase, with no arrowheads: every line runs upward. Lines that would cross another phase are routed around it where a clear route exists. Background and theme colours are unchanged. No animation. Geometry is in `src/lib/anchor/draw.ts`. |
| ANC-14 | Plain language: the summary says to read from the bottom up and what a line means; levels are labelled "Step 1" (bottom) upward; counts read "N of M tasks done"; lines are quiet grey unless they belong to the selected phase. |
| ANC-15 | Regno Corporate style (`design/styles/corporate`): warm paper background, white cards with thin warm borders, 13px body, 14px card titles, 10.5px uppercase labels, 20px between sections, jade for complete and brass for in progress. Scoped to this page, which offers no theme switch; the rest of the app keeps its themes. |
| ANC-12 | On desktop and tablet (at least 901 × 560) everything fits on one screen and the page never scrolls: the drawing scales to the space left, and the phase's items and the feed scroll inside their own boxes if they are long. Phones stack the panels and scroll. |
| ANC-13 | No house or room names. Each phase is labelled with its key and goal and sits on a level set by its dependencies: level 0 when it depends on nothing, otherwise one above the highest phase it depends on (`levelsOf` in `plan.ts`). The dependencies are the plan's "Depends on" column (only phase keys count, so "2 (hub)" is phase 2). Within a level, phases are ordered by where their dependencies sit (`layoutLevels` in `draw.ts`). A line runs from each phase up to every phase that needs it, green once the lower phase is complete. Choosing a phase highlights its lines (drawn on top) and lists "Needs first" and "Unlocks", whose chips move to that phase. No phase is greyed out. Unknown dependencies and circles fail the build. |
| ANC-16 | Two tabs (WAI-ARIA `tablist`): **Anchor app work** (everything above) opens first, and **Atlas 10 gap plan**. Left and Right move between tabs and wrap round; only the selected tab is in the tab order. The tabs are plain text with the selected one underlined. On desktop, either tab still fits one screen (ANC-12). (#49, #47) |
| ANC-17 | The gap plan tab is a tree grid (WAI-ARIA `treegrid`) with columns Work, Size and Detail. Only the top level shows at first; rows with children open and close by click, Enter or Space; Right opens a row or moves into it, Left closes it or moves to its parent; Up, Down, Home and End move between visible rows; Expand all / Collapse all sits above the grid. Every row has `aria-level`, `aria-posinset` and `aria-setsize`. The grid sits directly under its toolbar and scrolls inside the card. (#49, #50) |
| ANC-18 | The gap plan's content is a private snapshot, `src/lib/anchor/gap-plan.json`, never committed and only in signed-in responses, like the plan (ANC-10). Without it the committed example is shown and the page says so. A bad snapshot fails the tests and the build. |

## Work
1. Layout, plan snapshot builder and Markdown reader, progress logic: unit tests first.
2. Server data loader, store, SSE stream, push endpoint, page.
3. e2e tests (desktop and phone), with the real snapshot and with the example.
4. Docs: this plan, ADR 0006, `deploy.md`, README.
5. Ship with the owner's approval. Optional for live pushes: the Secret `regno-apps-progress`, then `deploy.sh` once (root).
6. Tabs and the gap plan tree (#49, PR #47), its layout fix (#50, PR #48) and these docs (#51): see
   [docs/anchor-tabs.md](../anchor-tabs.md).
