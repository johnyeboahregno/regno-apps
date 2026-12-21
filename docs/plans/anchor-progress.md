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
| ANC-11 | Plain and readable: each phase is a card with its "Phase" key, goal, percentage and a progress bar along the bottom (green when complete). Levels are labelled bands with space between them; a straight, angled line runs from each phase up to each phase that needs it, green from a completed phase. Each line is one straight segment (never bent); where it leaves and lands on a card is chosen so the line runs clear of the other cards, and a line that would be exactly vertical is nudged so it stays angled. Two lines in the current plan cannot be cleared with a straight segment and cross one card each. A tick marks a finished phase. No animation. Geometry is in `src/lib/anchor/draw.ts`. |
| ANC-12 | On desktop and tablet (at least 901 × 560) everything fits on one screen and the page never scrolls: the drawing scales to the space left, and the phase's items and the feed scroll inside their own boxes if they are long. Phones stack the panels and scroll. |
| ANC-13 | No house or room names. Each phase is labelled with its key and goal and sits on a level set by its dependencies: level 0 when it depends on nothing, otherwise one above the highest phase it depends on (`levelsOf` in `plan.ts`). The dependencies are the plan's "Depends on" column (only phase keys count, so "2 (hub)" is phase 2). Within a level, phases are ordered by where their dependencies sit (`layoutLevels` in `draw.ts`). A line runs from each phase up to every phase that needs it, green once the lower phase is complete. Choosing a phase highlights its links and lists "Builds on" and "Needed by", whose chips move to that phase. Unknown dependencies and circles fail the build. |

## Work
1. Layout, plan snapshot builder and Markdown reader, progress logic: unit tests first.
2. Server data loader, store, SSE stream, push endpoint, page.
3. e2e tests (desktop and phone), with the real snapshot and with the example.
4. Docs: this plan, ADR 0006, `deploy.md`, README.
5. Ship with the owner's approval. Optional for live pushes: the Secret `regno-apps-progress`, then `deploy.sh` once (root).
