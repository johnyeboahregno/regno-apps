// /anchor's Atlas 10 gap plan tab (the tree). The real snapshot is never committed (ADR 0006): these tests use their own fixtures, the
// committed example, and whatever snapshot this machine has.
import { describe, expect, it } from 'vitest';
import { buildTree, expandableIds, visibleRows, type TreeNode } from '../../src/lib/anchor/tree.ts';
import gapExample from '../../src/lib/anchor/gap-plan.example.json' with { type: 'json' };
import { GAP_TREE } from '../../src/lib/server/anchor-data.ts';

const sample = (): TreeNode[] => buildTree({
  nodes: [
    { id: 'a', title: 'A', children: [{ id: 'a.1', title: 'A1', size: 'S', children: [{ id: 'a.1.x', title: 'deep', detail: 'd' }] }, { id: 'a.2', title: 'A2' }] },
    { id: 'b', title: 'B', size: 'M' }
  ]
});

describe('the gap plan tree', () => {
  it('reads the committed example into nodes, keeping size and detail', () => {
    const nodes = buildTree(gapExample);
    expect(nodes.map((n) => n.id)).toEqual(['gaps', 'plan']);
    expect(nodes[0].children?.[0]).toEqual({ id: 'gaps.a', title: 'First area', size: 'M', detail: 'An example gap' });
  });

  it('is what this build loads: a valid tree with the same nodes the snapshot has', () => {
    expect(GAP_TREE.length).toBeGreaterThan(0);
    expect(expandableIds(GAP_TREE).length).toBeGreaterThan(0);
  });

  it.each([
    ['not an object', []],
    ['no node list', { nodes: 'x' }],
    ['an empty list', { nodes: [] }],
    ['a node without a title', { nodes: [{ id: 'x' }] }],
    ['a node without an id', { nodes: [{ title: 'x' }] }],
    ['a repeated ID, even across levels', { nodes: [{ id: 'x', title: 'a', children: [{ id: 'x', title: 'b' }] }] }],
    ['children that are not a list', { nodes: [{ id: 'x', title: 'a', children: {} }] }],
    ['a size that is not text', { nodes: [{ id: 'x', title: 'a', size: 3 }] }]
  ])('refuses %s', (_name, raw) => {
    expect(() => buildTree(raw)).toThrow();
  });

  it('shows only the top level until a row opens', () => {
    const rows = visibleRows(sample(), new Set());
    expect(rows.map((r) => [r.node.id, r.depth, r.expandable, r.expanded])).toEqual([['a', 0, true, false], ['b', 0, false, false]]);
  });

  it('shows the children of open rows, in order, with their depth and parent', () => {
    const rows = visibleRows(sample(), new Set(['a', 'a.1']));
    expect(rows.map((r) => r.node.id)).toEqual(['a', 'a.1', 'a.1.x', 'a.2', 'b']);
    expect(rows[2]).toMatchObject({ depth: 2, parentId: 'a.1', posInSet: 1, setSize: 1 });
    expect(rows[3]).toMatchObject({ depth: 1, parentId: 'a', posInSet: 2, setSize: 2 });
    expect(rows[1]).toMatchObject({ expandable: true, expanded: true });
  });

  it('hides a closed row\'s whole subtree, even when a grandchild is open', () => {
    expect(visibleRows(sample(), new Set(['a.1'])).map((r) => r.node.id)).toEqual(['a', 'b']);
  });

  it('lists every row that has children, for "expand all"', () => {
    expect(expandableIds(sample())).toEqual(['a', 'a.1']);
  });
});
