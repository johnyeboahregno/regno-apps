<script lang="ts">
  import { KINDS } from '#lib/directory.ts';
  let { data } = $props();

  const key = (org: string, name: string) => `${org}/${name}`;
  const selectedKey = $derived(data.selected ? key(data.selected.org, data.selected.name) : '');
  const totals = $derived({
    repos: data.tree.reduce((n, o) => n + o.repoCount, 0),
    commits: data.tree.reduce((n, o) => n + o.commitCount, 0)
  });
</script>

<svelte:head><title>App Directory · Regno Apps</title></svelte:head>

<header>
  <a class="back" href="/">← Apps</a>
  <h1>App Directory</h1>
  <span class="who">{data.user ?? ''}</span>
</header>

<div class="shell">
  <nav aria-label="Organisations and repositories">
    {#if data.snapshotMissing}
      <p class="summary">No snapshot on this build. Run scripts/build-directory.mjs and rebuild.</p>
    {:else}
      <p class="summary">{totals.repos} repositories · {totals.commits.toLocaleString('en-GB')} commits</p>
    {/if}
    {#each data.tree as org (org.org)}
      <details open>
        <summary>
          <span class="org">{org.org}</span>
          <span class="count">{org.repoCount}</span>
        </summary>
        <ul>
          {#each org.repos as repo (repo.name)}
            <li>
              <a
                href={`/directory?repo=${encodeURIComponent(key(org.org, repo.name))}`}
                aria-current={selectedKey === key(org.org, repo.name) ? 'page' : undefined}
              >
                <span class="repo">{repo.name}</span>
                <span class="kind kind-{repo.kind}">{repo.kind}</span>
              </a>
            </li>
          {/each}
        </ul>
      </details>
    {/each}
  </nav>

  <main>
    {#if data.selected}
      {@const r = data.selected}
      <article>
        <p class="eyebrow">{r.org}</p>
        <h2>{r.name}</h2>
        <dl>
          <dt>Kind</dt><dd><span class="kind kind-{r.kind}">{r.kind}</span> <span class="muted">(a guess from the name; correct it in the snapshot)</span></dd>
          <dt>Visibility</dt><dd>{r.visibility}{r.fork ? ' · fork' : ''}</dd>
          <dt>Language</dt><dd>{r.language || '—'}</dd>
          <dt>Last pushed</dt><dd>{r.pushedAt}</dd>
          <dt>My commits</dt><dd>{r.commits.toLocaleString('en-GB')}</dd>
        </dl>
        <p><a class="gh" href={`https://github.com/${r.org}/${r.name}`} target="_blank" rel="noopener noreferrer">Open on GitHub ↗</a></p>
      </article>
    {:else}
      <h2>Everything I have committed to</h2>
      <p class="muted">Choose a repository in the menu. Kinds: {KINDS.join(', ')}.</p>
      <table>
        <thead><tr><th scope="col">Organisation</th><th scope="col">Repositories</th><th scope="col">My commits</th></tr></thead>
        <tbody>
          {#each data.tree as org (org.org)}
            <tr><th scope="row">{org.org}</th><td>{org.repoCount}</td><td>{org.commitCount.toLocaleString('en-GB')}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </main>
</div>

<style>
  header {
    position: sticky; top: 0; z-index: 1; display: flex; gap: 16px; align-items: center; padding: 12px 20px;
    background: var(--nav-bg); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px);
  }
  h1 { margin: 0; flex: 1; font: 600 1.05rem var(--display); color: var(--ink-dim); }
  .back, .who { font-size: 0.9rem; color: var(--ink-dim); text-decoration: none; }
  .back:hover { color: var(--signal-2); }
  .who { font: 0.8rem var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 30vw; }

  .shell { display: grid; grid-template-columns: 280px 1fr; min-height: calc(100vh - 57px); }
  nav {
    border-right: 1px solid var(--line); padding: 14px 10px; background: var(--bg-alt);
    overflow-y: auto; max-height: calc(100vh - 57px); position: sticky; top: 57px;
  }
  .summary { margin: 0 6px 10px; font-size: 0.8rem; color: var(--ink-faint); }
  details { margin-bottom: 6px; }
  summary {
    display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: var(--r-sm); cursor: pointer;
    font: 600 0.9rem var(--display); list-style-position: inside;
  }
  summary:hover { background: var(--signal-hover); }
  .org { flex: 1; overflow-wrap: anywhere; }
  .count { font: 0.75rem var(--mono); color: var(--ink-faint); }
  ul { list-style: none; margin: 2px 0 6px; padding: 0 0 0 12px; border-left: 1px solid var(--line); }
  li a {
    display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: var(--r-sm);
    color: var(--ink); text-decoration: none; font-size: 0.875rem;
  }
  li a:hover { background: var(--signal-hover); }
  li a[aria-current='page'] { background: var(--signal-bg); color: var(--ink); box-shadow: inset 2px 0 0 var(--signal); }
  .repo { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .kind {
    font: 0.68rem var(--mono); text-transform: uppercase; letter-spacing: 0.04em; padding: 1px 6px; border-radius: 999px;
    border: 1px solid var(--line); color: var(--ink-dim);
  }
  .kind-app { color: var(--good); border-color: var(--good); }
  .kind-website { color: var(--signal-blue); border-color: var(--signal-blue); }
  .kind-other { color: var(--telemetry); border-color: var(--telemetry); }

  main { padding: 28px 32px; max-width: 900px; }
  .eyebrow { margin: 0; font: 0.8rem var(--mono); color: var(--ink-faint); }
  h2 { margin: 4px 0 14px; font: 600 1.4rem var(--display); overflow-wrap: anywhere; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 10px 24px; margin: 0; }
  dt { color: var(--ink-dim); }
  dd { margin: 0; }
  .muted { color: var(--ink-faint); font-size: 0.875rem; }
  .gh { color: var(--signal-2); }
  table { border-collapse: collapse; width: 100%; max-width: 560px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); }
  thead th { color: var(--ink-dim); font-size: 0.85rem; }
  td { font-variant-numeric: tabular-nums; }

  @media (max-width: 720px) {
    .shell { grid-template-columns: 1fr; }
    nav { position: static; max-height: none; border-right: 0; border-bottom: 1px solid var(--line); }
    main { padding: 20px 16px; }
  }
</style>
