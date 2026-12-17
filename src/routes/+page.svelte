<script lang="ts">
  import { onMount } from 'svelte';
  import { filterApps, isImageIcon, LOGO, readTheme, THEME_KEY, type Theme } from '#lib/apps.ts';
  import SignOut from '#lib/SignOut.svelte';
  import { parseRecent, RECENT_KEY, recordOpen } from '#lib/recent.ts';

  let { data } = $props();
  let query = $state('');
  let theme = $state<Theme>('dark');
  const shown = $derived(filterApps(data.apps, query));

  onMount(() => {
    try { theme = readTheme(localStorage.getItem(THEME_KEY)); } catch { /* storage blocked: keep dark */ }
  });

  // Remembered in this browser only, for the dashboard's "Recently opened".
  function opened(name: string) {
    try {
      const list = recordOpen(parseRecent(localStorage.getItem(RECENT_KEY)), name, Date.now());
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch { /* not remembered */ }
  }

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* not remembered */ }
  }
</script>

<svelte:head><title>Regno Apps</title></svelte:head>

<header>
  <div class="bar">
    <img class="logo" src={LOGO} alt="Regno" width="32" height="32" />
    <h1>Apps</h1>
    <input type="search" placeholder="Search apps…" aria-label="Search apps" bind:value={query} />
    <nav>
      <a class="nav" href="/dashboard">Dashboard</a>
      {#if data.user}<SignOut />{/if}
      <button type="button" class="theme" onclick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>◐</button>
    </nav>
  </div>
</header>

<main>
  {#if shown.length}
    <ul class="grid">
      {#each shown as app (app.name)}
        <li>
          <a class="card" href={app.url} target="_blank" rel="noopener noreferrer" onclick={() => opened(app.name)}>
            <span class="icon" aria-hidden="true">
              {#if isImageIcon(app.icon)}<img src={app.icon} alt="" width="44" height="44" />{:else}{app.icon}{/if}
            </span>
            <span class="text">
              <h2>{app.name}</h2>
              <p>{app.summary}</p>
              <span class="host">{new URL(app.url).host}</span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">No apps match “{query}”.</p>
  {/if}
</main>

{#if data.user}
  <footer>Signed in as <span class="user" title="Signed in with the Regno sign-in">{data.user}</span> · <a class="dir" href="/directory">App Directory</a></footer>
{/if}

<style>
  header {
    position: sticky; top: 0; z-index: 1; background: var(--nav-bg); border-bottom: 1px solid var(--line);
    backdrop-filter: blur(8px);
  }
  .bar {
    display: grid; grid-template-columns: auto 1fr minmax(200px, 340px) auto; gap: 16px; align-items: center;
    max-width: var(--maxw); margin: 0 auto; padding: 12px 24px;
  }
  .logo { display: block; height: 32px; width: 32px; }
  h1 { margin: 0; font: 600 1.05rem var(--display); color: var(--ink-dim); }
  nav { display: flex; gap: 8px; align-items: center; }
  .nav, input, .theme {
    height: 38px; background: var(--panel); color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-sm);
    font: inherit; font-size: 0.9rem;
  }
  .nav { display: inline-flex; align-items: center; padding: 0 12px; text-decoration: none; }
  .theme { width: 38px; padding: 0; cursor: pointer; }
  input { width: 100%; min-width: 0; padding: 0 12px; }
  .nav:hover, .theme:hover { background: var(--signal-hover); border-color: var(--signal); }
  /* Phones: logo, title and controls on one row; search on its own full-width row below. */
  @media (max-width: 640px) {
    .bar { grid-template-columns: auto 1fr auto; gap: 10px 12px; padding: 10px 16px; }
    input { grid-column: 1 / -1; grid-row: 2; }
  }

  main { max-width: var(--maxw); margin: 0 auto; padding: 24px; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
  .card {
    display: flex; gap: 14px; align-items: flex-start; height: 100%; padding: 16px; color: inherit; text-decoration: none;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r);
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .card:hover { border-color: var(--signal); box-shadow: 0 0 0 3px var(--signal-glow); }
  .icon {
    flex: none; display: grid; place-items: center; width: 44px; height: 44px; font-size: 1.5rem; line-height: 1;
    background: var(--panel-2); border-radius: var(--r-sm);
  }
  .icon { overflow: hidden; }
  .icon img { display: block; width: 44px; height: 44px; object-fit: contain; }
  .text { display: flex; flex-direction: column; min-width: 0; }
  h2 { margin: 0 0 2px; font: 600 1rem var(--display); }
  p {
    margin: 0; color: var(--ink-dim); font-size: 0.875rem; line-height: 1.4;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .host { margin-top: 6px; color: var(--ink-faint); font: 0.75rem var(--mono); }
  .empty { color: var(--ink-dim); text-align: center; }
  footer { max-width: var(--maxw); margin: 0 auto; padding: 8px 24px 32px; color: var(--ink-faint); font-size: 0.8rem; }
  .dir { color: var(--signal-2); }
  .user { color: var(--ink-dim); font-family: var(--mono); overflow-wrap: anywhere; }
  @media (max-width: 640px) {
    main { padding: 16px; }
    .grid { grid-template-columns: 1fr; gap: 10px; }
    .card { padding: 14px; }
    footer { padding: 4px 16px 24px; }
  }
  @media (prefers-reduced-motion: reduce) { .card { transition: none; } }
</style>
