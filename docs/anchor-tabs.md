# /anchor tabs and the Atlas 10 gap plan tree

Tickets: #49 (tabs and tree, PR #47), #50 (layout fix, PR #48), #51 (these docs). Requirements ANC-16 to ANC-18 in
[plans/anchor-progress.md](plans/anchor-progress.md).

`/anchor` (ADR 0006) has two tabs, both behind Sign in with Regno:

1. **Anchor app work**: the progress diagram of the Anchor build, as before (live over SSE).
2. **Atlas 10 gap plan**: a tree grid (WAI-ARIA `treegrid`) of gaps and the implementation plan, with columns Work, Size and Detail.
   Rows with children open and close; Expand all / Collapse all is above the grid.

## Layout and style

- The tab panels use the page's one-screen layout (ANC-12): on desktop the gap plan card fills the space below the tabs and the
  grid scrolls inside it, so the page itself never scrolls.
- `TreeGrid.svelte` is a flex column: the toolbar (Expand all) and the key help keep their own height, and only the grid grows.
  (It was a CSS grid, which shared spare height with the toolbar row and stretched the button, #50.)
- Svelte scopes styles per component, so the page's `.page button` style does not reach the tree's button: `TreeGrid.svelte`
  styles it itself, from the page's colour tokens. The tab rules are written `.page .tab` so they win over `.page button`.

## Keyboard

- Tabs: Left and Right move between tabs (wrapping round).
- Tree: Up and Down move between visible rows; Home and End go to the first and last; Right opens a closed row, or moves into
  the first child of an open row; Left closes an open row, or moves to the parent; Enter or Space toggles.

## Data

The content is a private snapshot with three top-level groups, in this order:

1. **Defects found in VWR**: verified faults, each with its location, to fix first.
2. **Gap analysis**: what the reference product has that VWR lacks, by area (data path, filters and functions, compare and X axis,
   line chart, displays, platform and live), plus a group for where VWR is already ahead.
3. **Plan**: the phases of work, in order, each with its items.

Nothing about the content belongs in this public repository (ADR 0006, amendment 2026-12-24). Only the structure is described here.

The tree comes from `src/lib/anchor/gap-plan.json`, which is **never committed** (`.gitignore`), like `plan.json` and `progress.json`
(ADR 0006). `src/lib/anchor/gap-plan.example.json` is the committed example and is used when the snapshot is missing; the page says so.
The tree is read when the build runs, and it is not live: it has no progress tracking, unlike the Anchor build on the first tab.

Format: `{ "nodes": [{ "id", "title", "size"?, "detail"?, "children"?: [...] }] }`. IDs are unique across the whole tree.
`size` is a short planning estimate (for example `S`, `M`, `L`, `XL`, or a range such as `S-M`); `detail` is one line of text.
`src/lib/anchor/tree.ts` checks the snapshot and builds the visible rows. `buildTree` throws on a bad snapshot (a missing title or id,
a repeated id, children that are not a list, or a size that is not text), so the build and the tests fail rather than showing a
broken tree.

## Tests

- `tests/unit/anchor-tree.test.ts`: the model (validation, visible rows, expand all).
- `tests/e2e/anchor.spec.ts`: tab switching and keys, the tree's ARIA attributes, and that the page still fits a 1024×640 screen.
  It also guards the layout fix: the Expand all button is under 40 px tall and white, the grid sits right under it, and the tabs
  have no box borders (these checks fail on the styles before #50).

## Updating the content

1. Edit or regenerate `src/lib/anchor/gap-plan.json` in the server clone (`~/work/regno-apps`, which the deploy job builds from).
2. Check it: `npx vitest run tests/unit/anchor-tree.test.ts`. The test loads whatever snapshot the clone has, so a bad file fails here.
3. Publish it by re-running the latest successful `deploy` run on `master` (`gh run rerun <run id>`). A snapshot change is not a
   commit, so nothing else triggers a deploy. The clone must still be on `master` ([deploy.md](deploy.md)).
4. Check the live page signed in. The gap plan tab shows the example and says so if the snapshot is missing.
