# Plan: /anchor, the Anchor platform build as a floor plan

- Ticket: #28
- Branch: `feature/28-anchor-progress`
- Decision: [ADR 0006](../adr/0006-anchor-progress-tracker.md)

## Goal
A page at `apps.regno.ai/anchor` showing the build of the Anchor platform as a house. Each room is a phase of the work plan and
fills in as that phase's items are done, with a percentage per room and overall. The roof goes on at 100%. It updates live while
the work happens.

## Requirements
| ID | Requirement |
|---|---|
| ANC-1 | `/anchor` and `/anchor/events` need Sign in with Regno (a page visit is sent to sign in; other requests get 401). |
| ANC-2 | One room per phase (D, 0–9), and the factory wing beside the house. Phases and items come from the private plan snapshot; the committed example is used when there is none. |
| ANC-3 | Item states `todo`, `doing`, `done`. Room % = (done + ½ doing) / items, never shown as 100 until all are done. Overall % is weighted by items. |
| ANC-4 | Rooms fill to their % (from the floor up; wide strips from the left), coloured by state. The roof is drawn in when every room is complete. |
| ANC-5 | `GET /anchor/events`: Server-Sent Events, a `progress` event with the whole snapshot at once and on every change, a ping every 15 s. |
| ANC-6 | `POST /anchor/api/progress` with `Authorization: Bearer <token>` (Secret `regno-apps-progress`). 404 with no token configured, 401 for a wrong one, 400 for unknown items or states, 415 for non-JSON, 413 over 64 KiB. |
| ANC-7 | `scripts/anchor-progress.ts` records progress in the local snapshot and pushes it when `ANCHOR_PROGRESS_TOKEN` is set. |
| ANC-8 | Choosing a room (click, or Enter / Space) lists its items with their state; a feed shows the latest notes. |
| ANC-9 | Regno theme tokens only, dark and light; works on phone and desktop. |
| ANC-10 | The plan and progress are never committed, and never in the page's JavaScript (ADR 0006). |
| ANC-11 | The house reads at a glance: a blueprint grid above the ground and hatched earth below it; scaffolding and an unfinished chimney until 100%, then a finished roof and chimney smoke; rooms in progress get moving construction tape, a glowing fill line and pulsing walls; finished rooms get a tick. Fill geometry is in `src/lib/anchor/draw.ts`. Animations stop under `prefers-reduced-motion`. |
| ANC-12 | On desktop and tablet (at least 901 × 560) everything fits on one screen and the page never scrolls: the house scales to the space left, and the room's items and the feed scroll inside their own boxes if they are long. Phones stack the panels and scroll. |

## Work
1. Layout, plan snapshot builder and Markdown reader, progress logic: unit tests first.
2. Server data loader, store, SSE stream, push endpoint, page.
3. e2e tests (desktop and phone), with the real snapshot and with the example.
4. Docs: this plan, ADR 0006, `deploy.md`, README.
5. Ship with the owner's approval. Optional for live pushes: the Secret `regno-apps-progress`, then `deploy.sh` once (root).
