// The tree behind the Atlas 10 gap plan tab on /anchor: nodes with children, shown as a tree grid. Like the plan (ADR 0006), the
// content is a snapshot that is never committed (src/lib/anchor/gap-plan.json, gitignored); this file holds only the model and its checks.

/** One row of the tree. `size` and `detail` are the grid's other columns; both are optional text. */
export interface TreeNode { id: string; title: string; size?: string; detail?: string; children?: TreeNode[] }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const optionalText = (v: unknown, what: string, id: string): string | undefined => {
  if (v === undefined) return undefined;
  if (typeof v !== 'string') throw new Error(`${id}: ${what} must be text`);
  return v;
};

/**
 * Checks a tree snapshot and returns it as nodes. Throws on the first problem, so a bad snapshot fails the tests and the build:
 * every node needs an id and a title, IDs are unique across the whole tree, and children are a list of nodes.
 */
export function buildTree(raw: unknown): TreeNode[] {
  if (!isObject(raw) || !Array.isArray(raw.nodes)) throw new Error('The gap plan must be an object with a list of nodes');
  if (raw.nodes.length === 0) throw new Error('The gap plan has no nodes');
  const seen = new Set<string>();
  const readNode = (raw: unknown): TreeNode => {
    if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.title !== 'string' || !raw.title) {
      throw new Error('A node needs an id and a title');
    }
    if (seen.has(raw.id)) throw new Error(`Node ${raw.id} appears twice`);
    seen.add(raw.id);
    const node: TreeNode = { id: raw.id, title: raw.title };
    const size = optionalText(raw.size, 'size', raw.id);
    const detail = optionalText(raw.detail, 'detail', raw.id);
    if (size !== undefined) node.size = size;
    if (detail !== undefined) node.detail = detail;
    if (raw.children !== undefined) {
      if (!Array.isArray(raw.children)) throw new Error(`${raw.id}: children must be a list`);
      node.children = raw.children.map(readNode);
    }
    return node;
  };
  return raw.nodes.map(readNode);
}

/** One visible row: its node, how deep it sits (0 at the top), its parent's ID, and whether it has children and is open. */
export interface TreeRow {
  node: TreeNode;
  depth: number;
  parentId: string | null;
  /** 1-based position among its siblings, and how many siblings it has, for assistive technology. */
  posInSet: number;
  setSize: number;
  expandable: boolean;
  expanded: boolean;
}

/** The rows a reader sees: a node's children appear only when the node is in `expanded`. Order is the tree's order. */
export function visibleRows(nodes: TreeNode[], expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (list: TreeNode[], depth: number, parentId: string | null) => {
    list.forEach((node, i) => {
      const expandable = (node.children?.length ?? 0) > 0;
      const open = expandable && expanded.has(node.id);
      rows.push({ node, depth, parentId, posInSet: i + 1, setSize: list.length, expandable, expanded: open });
      if (open) walk(node.children!, depth + 1, node.id);
    });
  };
  walk(nodes, 0, null);
  return rows;
}

/** Every node that has children: the IDs that "expand all" opens. */
export function expandableIds(nodes: TreeNode[]): string[] {
  return nodes.flatMap((n) => (n.children?.length ? [n.id, ...expandableIds(n.children)] : []));
}
