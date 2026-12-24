# ADR 0006: the /anchor progress tracker: private plan snapshot, live over SSE, token-protected push

- Status: Accepted (owner, 2026-12-19: "add a page … that I send SSE messages to about the progress … a floor plan that gets filled
  in", then "just extend regno-apps … apps.regno.ai/anchor")
- Ticket: #28. Plan: [docs/plans/anchor-progress.md](../plans/anchor-progress.md).

## Context
`/anchor` shows the build of the Anchor platform as levels of the solution. Each block is a phase of a work plan and fills in as
that phase's items are done; its level comes from the phases it depends on. (It was first drawn as a house with named rooms; see the
amendment below.) The work plan lives in a **private** repository. This repository is **public**. Progress
is reported by an agent while it works, which is a machine and can't sign in through auth.regno.ai.

## Decision
1. **Nothing about the plan's content is committed.** `src/lib/anchor/plan.ts` holds only the model and its checks. The phases,
   their goals, items and dependencies, and the progress notes, are snapshots that are **never committed**
   (`.gitignore`), the same way the App Directory handles its data (ADR 0005):
   - `scripts/build-anchor-plan.ts` reads the work plan's Markdown (`ANCHOR_PLAN_MD`) into `src/lib/anchor/plan.json`;
   - `scripts/anchor-progress.ts` records progress in `src/lib/anchor/progress.json`.
2. **The data is server-only.** It is imported only by server code (`src/lib/server/anchor-data.ts`). The page receives it inside a
   signed-in member's response. The shared progress logic (`src/lib/anchor/progress.ts`) takes rooms and IDs as arguments, so no
   plan data is bundled into the page's JavaScript. The build is checked for this.
3. **Committed examples keep the build working.** `plan.example.json` and `progress.example.json` are generic. With no snapshot,
   the page shows an example plan and says so.
4. **Live over Server-Sent Events.** `GET /anchor/events` (signed in) sends the whole snapshot at once and on every change, with a
   ping every 15 s.
5. **Pushing uses a bearer token, not a session.** `POST /anchor/api/progress` checks `Authorization: Bearer <PROGRESS_TOKEN>` in
   constant time.
   - The token comes from the Secret `regno-apps-progress` (key `token`, at least 32 characters).
   - With no usable token the endpoint answers **404**.
   - The path is outside the session check (`PUBLIC_PATHS`) because it authenticates itself.
   - Only known item IDs and the states `todo`, `doing` and `done` are accepted, and nothing is applied if any part is wrong.
6. **Progress lives in memory, and the build carries a baseline.** There is one replica and no volume. After a restart the page
   starts from the progress snapshot built into that version. The progress script updates the local snapshot every time, so the
   next build carries everything that was pushed.

## Consequences
- **Until the Secret exists, progress shows up with each deploy.** The script updates the local snapshot, and a rebuild plus the
  `apps-update` job publishes it. Once the Secret exists, pushes show up live.
- **A restart between deploys drops pushes made since the last build.** The script's local snapshot still has them, so the next
  deploy restores them.
- **A fresh clone shows the example plan** until the snapshot is generated.

## Alternatives considered
- **Commit the plan and progress.** Rejected: it would publish a private repository's plans.
- **Sign the agent in through auth.regno.ai.** Rejected: interactive sign-in isn't possible for a machine, and a long-lived session
  cookie would be worse than a scoped, revocable token.
- **A volume for progress.** Rejected for now: the build-carried baseline is enough, and this app has had no volume so far.

## Amendment, 2026-12-19: levels instead of a house
The owner asked for no house or room names, but for the levels of the solution, with how phases relate deciding their level. The
house layout (fixed room names and rectangles in `plan.ts`) is gone. The plan snapshot now carries each phase's `dependsOn`, read
from the work plan's "Depends on" column, and the drawing is computed from it: a phase sits one level above the highest phase it
depends on. Because the dependencies are part of the private snapshot, nothing about the plan's structure is committed either;
the committed example has generic dependencies.

## Amendment, 2026-12-24: a second tab, the gap plan
`/anchor` gained a second tab, a gap analysis and implementation plan shown as a tree grid (#49). Its content is private in the
same way as the plan, so the same decision applies: the tree is a snapshot, `src/lib/anchor/gap-plan.json`, that is git-ignored,
built into the server bundle only (`src/lib/server/anchor-data.ts`) and sent inside the signed-in page. The committed
`gap-plan.example.json` is generic, and the page says when it is shown. `src/lib/anchor/tree.ts` holds only the model and its
checks. Like the plan, a changed snapshot reaches the live page with the next build on the server (see `docs/deploy.md`).

