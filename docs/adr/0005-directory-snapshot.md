# ADR 0005: the App Directory's data is a snapshot that is never committed

- Status: Accepted (owner, 2026-12-17: "I want to extend regno-apps with another page called App Directory")
- Ticket: #20 (PR #21). Plan: [docs/plans/app-directory.md](../plans/app-directory.md).

## Context
The App Directory lists every repository the owner has committed to, in several organisations, including private repositories of
other organisations. This repository is public. Committing that list would publish private repository names.

## Decision
1. **The snapshot is generated, not committed.** `scripts/build-directory.mjs` writes `src/lib/directory.json` on the machine that
   builds the app. The file is git-ignored.
2. **The organisations are configuration, not code.** They come from `DIRECTORY_ORGS`, so no organisation name is written into the
   repository.
3. **The data is server-only.** It is imported on the server (`src/lib/directory-data.ts`, `src/routes/directory/+page.server.ts`)
   and the route requires a Regno session (`hooks.server.ts`). It reaches a browser only inside a signed-in member's page.
4. **A committed example keeps the build working.** `src/lib/directory.example.json` is an empty list. With no snapshot, the page
   says so and the data-dependent tests are skipped.
5. **Tests use generic names only.** A scan of every added line for names in the snapshot is part of review.

## Consequences
- A fresh clone builds and runs, but shows an empty directory until the snapshot is generated.
- The snapshot exists only where it was generated and in the build archive. Refreshing it means running the script again and
  rebuilding.
- The commit `e748019` on this repository, made before this decision, contained the snapshot. It was removed from the branch
  within minutes, but GitHub still serves it by SHA. Purging it is a request to GitHub Support (see PR #21).
- If this repository is made private, decision 1 still holds: the data is not committed.

## Alternatives considered
- **Commit the snapshot:** simplest. Rejected: publishes private repository names.
- **Keep the list in a private repository:** safe, but adds a second repository and a credential for the build. Possible later.
- **Read the list live from GitHub on each request:** no committed data, but needs a GitHub token at runtime and calls on each visit.
