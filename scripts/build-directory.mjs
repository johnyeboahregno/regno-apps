#!/usr/bin/env node
// Writes src/lib/directory.json: every repository I (johnyeboahregno) have committed to on the default branch, in the orgs below.
//   DIRECTORY_ORGS=org-one,org-two node scripts/build-directory.mjs     (needs the GitHub CLI, signed in as the author)
// The snapshot is NOT committed: it names private repositories, and this repository is public. It is written to
// src/lib/directory.json (ignored by git) and built into the server bundle only (src/lib/directory-data.ts).
// The organisations are read from DIRECTORY_ORGS for the same reason: they are not written into the repository.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kindOf, parseDirectory } from '../src/lib/directory.ts';

const ORGS = (process.env.DIRECTORY_ORGS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
if (ORGS.length === 0) {
  console.error('Set DIRECTORY_ORGS to a comma-separated list of organisations, for example DIRECTORY_ORGS=org-one,org-two');
  process.exit(1);
}
const AUTHOR = 'johnyeboahregno';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'directory.json');

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** Commits by AUTHOR on the default branch. The API returns pages; --paginate joins them as a sequence of arrays. */
function myCommits(org, name) {
  try {
    const pages = gh(['api', `repos/${org}/${name}/commits?author=${AUTHOR}&per_page=100`, '--paginate', '--jq', 'length']);
    return pages.split('\n').filter(Boolean).reduce((n, x) => n + Number(x), 0);
  } catch (error) {
    // An empty repository has no commits and GitHub answers 409 for it. Anything else is reported, and counted as none.
    if (!String(error.stderr ?? '').includes('empty')) console.error(`${org}/${name}: could not count commits (${String(error.stderr ?? error.message).trim().slice(0, 120)})`);
    return 0;
  }
}

const entries = [];
for (const org of ORGS) {
  const repos = JSON.parse(gh(['repo', 'list', org, '--limit', '500', '--json', 'name,visibility,isFork,primaryLanguage,pushedAt']));
  for (const r of repos) {
    const commits = myCommits(org, r.name);
    if (commits === 0) continue;
    entries.push({
      org,
      name: r.name,
      visibility: r.visibility.toLowerCase(),
      fork: Boolean(r.isFork),
      language: r.primaryLanguage?.name ?? '',
      pushedAt: r.pushedAt.slice(0, 10),
      commits,
      kind: kindOf(r.name)
    });
  }
}

const checked = parseDirectory(entries);
writeFileSync(OUT, JSON.stringify(checked, null, 2) + '\n');
console.log(`${checked.length} repositories with ${checked.reduce((n, e) => n + e.commits, 0)} commits -> ${OUT}`);
