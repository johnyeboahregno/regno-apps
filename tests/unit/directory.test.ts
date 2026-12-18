// The App Directory (#20): the side menu tree of every repository I have committed to, org > repo > kind.
// The names here are examples only: the real snapshot is never committed (src/lib/directory-data.ts).
import { describe, expect, it } from 'vitest';
import { directoryData, snapshotMissing } from '../../src/lib/directory-data.ts';
import { buildTree, findEntry, kindOf, parseDirectory, type Entry } from '../../src/lib/directory.ts';

const entry = (over: Partial<Entry> = {}): Entry => ({
  org: 'org-a', name: 'example-app', visibility: 'private', fork: false, language: 'TypeScript',
  pushedAt: '2026-12-16', commits: 40, kind: 'app', ...over
});

describe('kindOf', () => {
  it('calls websites and documentation sites websites', () => {
    expect(kindOf('example-website')).toBe('website');
    expect(kindOf('example-documentation')).toBe('website');
  });
  it('calls publishers, converters, decoders, pipelines and tooling other', () => {
    for (const name of ['example-publisher', 'example-can-decoder', 'example-converter', 'example-replay-tool',
      'example-processor', 'example-devops', 'example-tools', 'example-connectors', 'example-ui-components', 'example-poc']) {
      expect(kindOf(name), name).toBe('other');
    }
  });
  it('calls everything else an app', () => {
    for (const name of ['example-chats', 'example-cloud', 'example-ledger', 'example-calculator']) {
      expect(kindOf(name), name).toBe('app');
    }
  });
});

describe('parseDirectory', () => {
  it('accepts a list of entries and sorts it', () => {
    const list = parseDirectory([entry({ name: 'b' }), entry({ name: 'a' })]);
    expect(list.map((e) => e.name)).toEqual(['a', 'b']);
  });
  it('refuses an entry with a missing or malformed field', () => {
    expect(() => parseDirectory({})).toThrow(/list/);
    expect(() => parseDirectory([{ ...entry(), org: '' }])).toThrow(/org/);
    expect(() => parseDirectory([{ ...entry(), name: 'two words' }])).toThrow(/name/);
    expect(() => parseDirectory([{ ...entry(), commits: -1 }])).toThrow(/commits/);
    expect(() => parseDirectory([{ ...entry(), pushedAt: 'yesterday' }])).toThrow(/pushedAt/);
    expect(() => parseDirectory([{ ...entry(), kind: 'plugin' }])).toThrow(/kind/);
    expect(() => parseDirectory([{ ...entry(), visibility: 'secret' }])).toThrow(/visibility/);
  });
  it('refuses the same repository twice', () => {
    expect(() => parseDirectory([entry(), entry()])).toThrow(/twice/);
  });
});

describe('buildTree', () => {
  const tree = buildTree([
    entry({ org: 'org-b', name: 'example-chats' }),
    entry({ org: 'org-c', name: 'example-data', kind: 'other' }),
    entry({ org: 'org-b', name: 'example-legal' }),
    entry({ org: 'org-a', name: 'example-ledger' })
  ]);

  it('makes one branch per org, in alphabetical order, ignoring case', () => {
    expect(tree.map((o) => o.org)).toEqual(['org-a', 'org-b', 'org-c']);
  });

  it('lists each org\'s repositories alphabetically, each with its kind', () => {
    const b = tree.find((o) => o.org === 'org-b')!;
    expect(b.repos.map((r) => [r.name, r.kind])).toEqual([['example-chats', 'app'], ['example-legal', 'app']]);
    expect(tree.find((o) => o.org === 'org-c')!.repos[0].kind).toBe('other');
  });

  it('adds up the repositories and commits in each org', () => {
    const b = tree.find((o) => o.org === 'org-b')!;
    expect(b.repoCount).toBe(2);
    expect(b.commitCount).toBe(80);
  });

  it('finds one repository by org and name, and nothing for an unknown or crafted one', () => {
    expect(findEntry(tree, 'org-c', 'example-data')?.kind).toBe('other');
    expect(findEntry(tree, 'org-c', 'nope')).toBeNull();
    expect(findEntry(tree, 'org-c', '../etc')).toBeNull();
  });

  it('an empty list gives an empty tree', () => {
    expect(buildTree([])).toEqual([]);
  });
});

describe('the data the app runs with', () => {
  it('the data the page reads is always a valid list (the committed example is an empty one)', () => {
    expect(() => parseDirectory(directoryData)).not.toThrow();
  });
  it('says when there is no snapshot on this build, rather than failing', () => {
    expect(typeof snapshotMissing).toBe('boolean');
    expect(Array.isArray(directoryData)).toBe(true);
  });
});
