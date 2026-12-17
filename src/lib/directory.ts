// The App Directory (#20): every repository I have committed to, in the orgs I belong to, as a tree of org > repo > kind.
// The data is a snapshot written by scripts/build-directory.mjs (never committed; see src/lib/directory-data.ts).

export type Kind = 'app' | 'website' | 'other';
export const KINDS: readonly Kind[] = ['app', 'website', 'other'];

export interface Entry {
  org: string;
  name: string;
  visibility: 'public' | 'private';
  fork: boolean;
  language: string;
  /** The day the repository was last pushed to (YYYY-MM-DD). */
  pushedAt: string;
  /** Commits I authored on the default branch. */
  commits: number;
  kind: Kind;
}

export interface OrgNode { org: string; repoCount: number; commitCount: number; repos: Entry[] }

const ORG = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A guess from the name, to be corrected by hand in the snapshot if it is wrong. Websites and documentation sites are "website";
 * publishers, converters, decoders, pipelines, shared libraries and tooling are "other"; everything else is an "app".
 */
export function kindOf(name: string): Kind {
  if (/website|documentation/i.test(name)) return 'website';
  if (/publisher|converter|decoder|exporter|connectors|simulat|replay|processor|devops|tools|poc|integration|components/i.test(name)) return 'other';
  return 'app';
}

/** Checks the snapshot and returns it sorted by org, then name. Throws on the first bad entry, so a broken snapshot fails the tests. */
export function parseDirectory(raw: unknown): Entry[] {
  if (!Array.isArray(raw)) throw new Error('The directory must be a list of repositories');
  const seen = new Set<string>();
  const entries = raw.map((item, i): Entry => {
    const e = (item ?? {}) as Record<string, unknown>;
    if (typeof e.org !== 'string' || !ORG.test(e.org)) throw new Error(`entry ${i + 1}: org is missing or not an organisation name`);
    if (typeof e.name !== 'string' || !NAME.test(e.name)) throw new Error(`entry ${i + 1}: name is missing or not a repository name`);
    if (e.visibility !== 'public' && e.visibility !== 'private') throw new Error(`${e.name}: visibility must be public or private`);
    if (typeof e.fork !== 'boolean') throw new Error(`${e.name}: fork must be true or false`);
    if (typeof e.language !== 'string' || e.language.length > 40) throw new Error(`${e.name}: language must be text`);
    if (typeof e.pushedAt !== 'string' || !DAY.test(e.pushedAt)) throw new Error(`${e.name}: pushedAt must be a date (YYYY-MM-DD)`);
    if (typeof e.commits !== 'number' || !Number.isInteger(e.commits) || e.commits < 0) throw new Error(`${e.name}: commits must be a whole number`);
    if (typeof e.kind !== 'string' || !(KINDS as readonly string[]).includes(e.kind)) throw new Error(`${e.name}: kind must be app, website or other`);
    const key = `${e.org}/${e.name}`.toLowerCase();
    if (seen.has(key)) throw new Error(`${e.org}/${e.name} is listed twice`);
    seen.add(key);
    return {
      org: e.org, name: e.name, visibility: e.visibility === 'public' ? 'public' : 'private', fork: e.fork, language: e.language,
      pushedAt: e.pushedAt, commits: e.commits, kind: e.kind as Kind
    };
  });
  return entries.sort((a, b) => a.org.localeCompare(b.org, 'en', { sensitivity: 'base' }) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

/** The side menu: one branch per org, each with its repositories in alphabetical order. */
export function buildTree(entries: Entry[]): OrgNode[] {
  const byOrg = new Map<string, Entry[]>();
  for (const e of entries) byOrg.set(e.org, [...(byOrg.get(e.org) ?? []), e]);
  return [...byOrg.keys()]
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    .map((org) => {
      const repos = (byOrg.get(org) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
      return { org, repoCount: repos.length, commitCount: repos.reduce((n, r) => n + r.commits, 0), repos };
    });
}

/** One repository by org and name, or null. Names are checked first, so a crafted path finds nothing. */
export function findEntry(tree: OrgNode[], org: string, name: string): Entry | null {
  if (!ORG.test(org) || !NAME.test(name)) return null;
  return tree.find((o) => o.org === org)?.repos.find((r) => r.name === name) ?? null;
}
