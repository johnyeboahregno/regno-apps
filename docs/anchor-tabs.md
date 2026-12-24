# /anchor tabs and the Atlas 10 gap plan tree

`/anchor` (ADR 0006) has two tabs, both behind Sign in with Regno:

1. **Anchor app work**: the progress diagram of the Anchor build, as before (live over SSE).
2. **Atlas 10 gap plan**: a tree grid (WAI-ARIA `treegrid`) of gaps and the implementation plan, with columns Work, Size and Detail.
   Rows with children open and close; Expand all / Collapse all is above the grid.

## Keyboard

- Tabs: Left and Right move between tabs (wrapping round).
- Tree: Up and Down move between visible rows; Home and End go to the first and last; Right opens a closed row, or moves into
  the first child of an open row; Left closes an open row, or moves to the parent; Enter or Space toggles.

## Data

The tree comes from `src/lib/anchor/gap-plan.json`, which is **never committed** (`.gitignore`), like `plan.json` and `progress.json`
(ADR 0006). `src/lib/anchor/gap-plan.example.json` is the committed example and is used when the snapshot is missing; the page says so.

Format: `{ "nodes": [{ "id", "title", "size"?, "detail"?, "children"?: [...] }] }`. IDs are unique across the whole tree.
`src/lib/anchor/tree.ts` checks the snapshot and builds the visible rows. `buildTree` throws on a bad snapshot, so the build and the
tests fail rather than showing a broken tree.

## Tests

- `tests/unit/anchor-tree.test.ts`: the model (validation, visible rows, expand all).
- `tests/e2e/anchor.spec.ts`: tab switching and keys, the tree's ARIA attributes, and that the page still fits a 1024×640 screen.
