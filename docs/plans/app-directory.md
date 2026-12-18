# App Directory (/directory)

A page on apps.regno.ai that lists every repository I have committed to, as a side-menu tree: organisation, then repository,
then its kind (app, website or other). Signed-in members only.

The snapshot names private repositories of other organisations and this repository is public, so the data is never committed.
See [ADR 0005](../adr/0005-directory-snapshot.md).

## Phase 1: the tree (issue #20, PR #21)
- R1.1 `/directory` shows a side-menu tree: one branch per organisation, its repositories alphabetical, each with its kind.
- R1.2 Choosing a repository shows its kind, visibility, language, last push, my commit count and a link to GitHub.
- R1.3 The snapshot is written by `scripts/build-directory.mjs` from `DIRECTORY_ORGS`, and is git-ignored.
- R1.4 The page reads the data on the server only, so it reaches signed-in members and nobody else.
- R1.5 Without a snapshot the page says so and the build still works.
- Tests: unit (kinds, validation, tree, lookup, fallback) and browser runs on desktop and phone.

## Phase 2: apps and websites inside each repository (its own issue)
- R2.1 For each repository, find the apps, websites, plugins and other deliverables inside it, from its layout (for example
  `package.json` scripts, `Dockerfile`s, `deploy/` folders, `.csproj` output types, `index.html`).
- R2.2 The tree gains a third level under each repository: the items found, each with its kind.
- R2.3 Kinds found from layout replace the name-based guess; the guess stays as the fallback, and the snapshot marks which is which.
- R2.4 Reads only what the author can read, with no code run from the repositories.
- Out of scope here: the contents of private code beyond layout and file names.

## Phase 3: live and deployed (its own issue)
- R3.1 Refresh the snapshot on a schedule on the server, with the same `DIRECTORY_ORGS` setting.
- R3.2 Show, where known, the deployed address of each app (from the launcher's `apps.json` and deploy files).
- R3.3 Show when the snapshot was made, and warn when it is older than a week.

## Rules
- Nothing is deployed to production without the owner's explicit approval.
- No AI features are included. If any are added later (for example, AI-suggested kinds), they ship in shadow mode first.
