<script lang="ts">
  import { onMount } from 'svelte';
  import { filterApps, isImageIcon, logoFor, readTheme, THEME_KEY, type Theme } from '#lib/apps.ts';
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
  <img class="logo" src={logoFor(theme)} alt="Regno" width="123" height="24" />
  <h1>Apps</h1>
  {#if data.user}<span class="user" title="Signed in with the Regno sign-in">{data.user}</span>{/if}
  <a class="nav" href="/dashboard">Dashboard</a>
  <input type="search" placeholder="Search apps…" aria-label="Search apps" bind:value={query} />
  <button type="button" onclick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>◐</button>
</header>

<main>
  {#if shown.length}
    <ul class="grid">
      {#each shown as app (app.name)}
        <li>
          <a class="card" href={app.url} target="_blank" rel="noopener noreferrer" onclick={() => opened(app.name)}>
            <span class="icon" aria-hidden="true">
              {#if isImageIcon(app.icon)}<img src={app.icon} alt="" width="32" height="32" />{:else}{app.icon}{/if}
            </span>
            <h2>{app.name}</h2>
            <p>{app.summary}</p>
            <span class="host">{new URL(app.url).host}</span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">No apps match “{query}”.</p>
  {/if}
</main>

<style>
  header {
    position: sticky; top: 0; display: flex; gap: 12px; align-items: center; padding: 14px 24px;
    background: var(--nav-bg); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px);
  }
  .logo { height: 24px; width: auto; }
  .nav { color: var(--ink); }
  .user { color: var(--ink-dim); font: 0.8rem var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 30vw; }
  h1 { margin: 0; flex: 1; font: 600 1.1rem var(--display); color: var(--ink-dim); }
  input, button {
    background: var(--panel); color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-sm);
    padding: 8px 12px; font: inherit;
  }
  input { width: 280px; min-width: 0; }
  /* Phones: search gets its own full-width row, so it never covers the theme button. */
  @media (max-width: 600px) {
    header { flex-wrap: wrap; padding: 12px 16px; }
    input { order: 1; flex: 1 0 100%; width: auto; }
  }
  button { cursor: pointer; }
  button:hover { background: var(--signal-hover); border-color: var(--signal); }
  main { padding: 24px; max-width: var(--maxw); margin: 0 auto; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
  .card {
    display: flex; flex-direction: column; height: 100%; padding: 20px; color: inherit; text-decoration: none;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r);
    transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
  }
  .card:hover { border-color: var(--signal); box-shadow: 0 0 0 3px var(--signal-glow); transform: translateY(-2px); }
  .icon { font-size: 2rem; line-height: 1; }
  .icon img { display: block; }
  h2 { margin: 12px 0 4px; font: 600 1.05rem var(--display); }
  p { margin: 0; color: var(--ink-dim); font-size: 0.9rem; flex: 1; }
  .host { margin-top: 12px; color: var(--ink-dim); font: 0.8rem var(--mono); }
  .empty { color: var(--ink-dim); text-align: center; }
  @media (prefers-reduced-motion: reduce) { .card { transition: none; } .card:hover { transform: none; } }
</style>
