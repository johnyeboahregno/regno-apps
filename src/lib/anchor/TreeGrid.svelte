<script lang="ts">
  import { tick } from 'svelte';
  import { expandableIds, visibleRows, type TreeNode } from '#lib/anchor/tree.ts';

  // A tree grid (WAI-ARIA treegrid): rows nest by level, a row with children opens and closes, and the arrow keys move around it.
  // Only one row is in the tab order (roving tabindex), so Tab leaves the grid in one step.
  let { nodes, label, columns = ['Work', 'Size', 'Detail'] }: { nodes: TreeNode[]; label: string; columns?: string[] } = $props();

  let expanded = $state<string[]>([]);
  let focusedId = $state<string | null>(null);
  let grid: HTMLElement | undefined = $state();

  const expandedSet = $derived(new Set(expanded));
  const rows = $derived(visibleRows(nodes, expandedSet));
  const activeId = $derived(rows.some((r) => r.node.id === focusedId) ? focusedId : (rows[0]?.node.id ?? null));

  function setOpen(id: string, open: boolean) {
    expanded = open ? [...new Set([...expanded, id])] : expanded.filter((x) => x !== id);
  }
  const allOpen = $derived(expandableIds(nodes).every((id) => expandedSet.has(id)));
  function toggleAll() {
    expanded = allOpen ? [] : expandableIds(nodes);
  }

  async function focusRow(id: string) {
    focusedId = id;
    await tick();
    grid?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
  }

  function onKey(e: KeyboardEvent, index: number) {
    const row = rows[index];
    const id = row.node.id;
    const move = (to: number) => { e.preventDefault(); if (rows[to]) void focusRow(rows[to].node.id); };
    switch (e.key) {
      case 'ArrowDown': return move(index + 1);
      case 'ArrowUp': return move(index - 1);
      case 'Home': return move(0);
      case 'End': return move(rows.length - 1);
      case 'ArrowRight':
        e.preventDefault();
        if (row.expandable && !row.expanded) setOpen(id, true);
        else if (row.expanded) void focusRow(rows[index + 1].node.id);
        return;
      case 'ArrowLeft':
        e.preventDefault();
        if (row.expanded) setOpen(id, false);
        else if (row.parentId) void focusRow(row.parentId);
        return;
      case 'Enter':
      case ' ':
        if (row.expandable) { e.preventDefault(); setOpen(id, !row.expanded); }
        return;
    }
  }

  function onClick(id: string, expandable: boolean, open: boolean) {
    focusedId = id;
    if (expandable) setOpen(id, !open);
  }
</script>

<div class="tree-wrap">
  <div class="tree-tools">
    <button type="button" class="expand-all" onclick={toggleAll} data-testid="expand-all">{allOpen ? 'Collapse all' : 'Expand all'}</button>
  </div>
  <div class="treegrid" role="treegrid" aria-label={label} aria-colcount={columns.length} bind:this={grid} data-testid="treegrid">
    <div role="row" class="head" aria-rowindex="1">
      {#each columns as c, i (c)}
        <div role="columnheader" class="col col-{i}" aria-colindex={i + 1}>{c}</div>
      {/each}
    </div>
    {#each rows as row, index (row.node.id)}
      {@const focusable = row.node.id === activeId}
      <div
        role="row"
        class="row"
        class:has-children={row.expandable}
        aria-level={row.depth + 1}
        aria-posinset={row.posInSet}
        aria-setsize={row.setSize}
        aria-expanded={row.expandable ? row.expanded : undefined}
        aria-rowindex={index + 2}
        data-id={row.node.id}
        data-depth={row.depth}
        data-testid="tree-row"
        tabindex={focusable ? 0 : -1}
        onclick={() => onClick(row.node.id, row.expandable, row.expanded)}
        onfocus={() => (focusedId = row.node.id)}
        onkeydown={(e) => onKey(e, index)}
      >
        <div role="gridcell" class="col col-0" aria-colindex="1" style:padding-left="{10 + row.depth * 22}px">
          <span class="chev" aria-hidden="true">{row.expandable ? (row.expanded ? '▾' : '▸') : ''}</span>
          <span class="title" class:parent={row.expandable}>{row.node.title}</span>
        </div>
        <div role="gridcell" class="col col-1" aria-colindex="2">{row.node.size ?? ''}</div>
        <div role="gridcell" class="col col-2" aria-colindex="3">{row.node.detail ?? ''}</div>
      </div>
    {/each}
  </div>
  <p class="keys dim">Arrow keys move; Right opens and Left closes a row; Enter or Space toggles it.</p>
</div>

<style>
  /* A column: the toolbar and the help line keep their own height; the grid takes what is left and scrolls inside itself. */
  .tree-wrap { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .tree-tools { display: flex; justify-content: flex-end; align-items: center; flex: none; }
  /* Styled here: the page's button styles are scoped to the page and don't reach this component. */
  .expand-all {
    padding: 5px 12px; font: 600 0.75rem var(--body); color: var(--ink); background: var(--panel);
    border: 1px solid var(--line); border-radius: var(--r-sm); cursor: pointer;
  }
  .expand-all:hover { background: var(--panel-2); }
  .expand-all:focus-visible { outline: 2px solid var(--signal-2); outline-offset: 1px; }
  .treegrid { flex: 0 1 auto; border: 1px solid var(--line); border-radius: var(--r-sm); overflow: auto; background: var(--panel); min-height: 0; }
  .row, .head { display: grid; grid-template-columns: minmax(280px, 2.4fr) 70px minmax(200px, 2fr); align-items: center; min-width: 0; }
  .head {
    position: sticky; top: 0; z-index: 1; background: var(--panel-2); border-bottom: 1px solid var(--line);
    font: 600 0.65625rem var(--body); text-transform: uppercase; letter-spacing: 0.07em; color: var(--ink-faint);
  }
  .head .col, .row .col { padding: 7px 10px; min-width: 0; }
  .row { border-bottom: 1px solid var(--line-soft); cursor: pointer; outline: none; font-size: 0.8125rem; }
  .row:hover { background: var(--signal-hover); }
  .row:focus-visible { box-shadow: inset 3px 0 0 var(--signal-2); background: var(--signal-hover); }
  .row[aria-level='1'] { background: var(--panel); }
  .row[aria-level='1'] .title { font-weight: 600; }
  .row:not(.has-children) { cursor: default; }
  .chev { display: inline-block; width: 14px; color: var(--ink-faint); }
  .title.parent { font-weight: 600; }
  .row .col-1 { color: var(--ink-dim); font: 600 0.75rem var(--body); }
  .row .col-2 { color: var(--ink-dim); font-size: 0.75rem; }
  .keys { margin: 0; flex: none; color: var(--ink-dim); font-size: 0.75rem; }
</style>
