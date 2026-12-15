<script lang="ts">
  import { onMount } from 'svelte';
  import { LOGO, readTheme, THEME_KEY, type Theme } from '#lib/apps.ts';
  import SignOut from '#lib/SignOut.svelte';
  import { ago, onlyKnown, parseRecent, RECENT_KEY, recordOpen, type Recent } from '#lib/recent.ts';
  import { summarize, type AppStatus } from '#lib/status.ts';

  let { data } = $props();
  let theme = $state<Theme>('dark');
  let statuses = $state<AppStatus[]>([]);
  let live = $state<'connecting' | 'live' | 'reconnecting'>('connecting');
  let recent = $state<Recent[]>([]);
  let now = $state(Date.now());

  const byName = $derived(new Map(data.apps.map((a) => [a.name, a])));
  const statusOf = (name: string) => statuses.find((s) => s.name === name);
  const totals = $derived(summarize(statuses));
  const recentApps = $derived(onlyKnown(recent, data.apps.map((a) => a.name)));

  onMount(() => {
    try { theme = readTheme(localStorage.getItem(THEME_KEY)); } catch { /* keep dark */ }
    try { recent = parseRecent(localStorage.getItem(RECENT_KEY)); } catch { /* none remembered */ }
    const clock = setInterval(() => (now = Date.now()), 30_000);
    // EventSource reconnects by itself after a drop.
    const events = new EventSource('/dashboard/events');
    events.addEventListener('status', (e) => {
      statuses = JSON.parse((e as MessageEvent<string>).data);
      live = 'live';
    });
    events.onerror = () => (live = 'reconnecting');
    return () => { events.close(); clearInterval(clock); };
  });

  function opened(name: string) {
    recent = recordOpen(recent, name, Date.now());
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch { /* not remembered */ }
  }

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* not remembered */ }
  }
</script>

<svelte:head><title>Dashboard · Regno Apps</title></svelte:head>

<header>
  <img class="logo" src={LOGO} alt="Regno" width="32" height="32" />
  <h1>Dashboard</h1>
  <a class="nav" href="/">Apps</a>
  {#if data.user}<SignOut />{/if}
  <button type="button" onclick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>◐</button>
</header>

<main>
  <section aria-labelledby="h-you">
    <h2 id="h-you">You</h2>
    {#if data.user}
      <p>Signed in as <strong class="mono" data-testid="user">{data.user}</strong>.</p>
    {:else}
      <p>Signed-in account not shown.</p>
    {/if}
    <p class="dim">The Regno sign-in lets this account into the apps launcher. Each app decides for itself who may open it.</p>
  </section>

  <section aria-labelledby="h-health">
    <h2 id="h-health">App health</h2>
    <p class="dim" role="status" data-testid="live" data-state={live}>
      {#if live === 'connecting'}Checking the apps…
      {:else if live === 'reconnecting'}Connection lost, reconnecting…
      {:else}{totals.up} up, {totals.down} down. Updates by itself.{/if}
    </p>
    <ul class="rows">
      {#each data.apps as app (app.name)}
        {@const s = statusOf(app.name)}
        <li data-testid="row" data-app={app.name} data-health={s?.health ?? 'unknown'}>
          <span class="dot" aria-hidden="true"></span>
          <a href={app.url} target="_blank" rel="noopener noreferrer" onclick={() => opened(app.name)}>{app.name}</a>
          <span class="mono dim host">{new URL(app.url).host}</span>
          <span class="state">
            {#if !s}checking{:else if s.health === 'up'}up · {s.ms} ms{:else}down{/if}
          </span>
        </li>
      {/each}
    </ul>
  </section>

  <section aria-labelledby="h-recent">
    <h2 id="h-recent">Recently opened</h2>
    {#if recentApps.length}
      <ul class="rows" data-testid="recent">
        {#each recentApps as r (r.name)}
          {@const app = byName.get(r.name)}
          {#if app}
            <li>
              <a href={app.url} target="_blank" rel="noopener noreferrer" onclick={() => opened(app.name)}>{app.name}</a>
              <span class="dim state">{ago(r.at, now)}</span>
            </li>
          {/if}
        {/each}
      </ul>
    {:else}
      <p class="dim">Nothing yet. Apps you open from here or from the launcher show up here, in this browser only.</p>
    {/if}
  </section>

  <section aria-labelledby="h-build">
    <h2 id="h-build">This build</h2>
    <p class="mono" data-testid="build">v{data.build.version} · {data.build.commit} · built {data.build.builtAt}</p>
    <p class="dim">Other apps do not report their versions here yet.</p>
  </section>
</main>

<style>
  header {
    position: sticky; top: 0; display: flex; gap: 12px; align-items: center; padding: 14px 24px;
    background: var(--nav-bg); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px);
  }
  .logo { height: 32px; width: 32px; }
  h1 { margin: 0; flex: 1; font: 600 1.1rem var(--display); color: var(--ink-dim); }
  .nav { color: var(--ink); }
  button {
    background: var(--panel); color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-sm);
    padding: 8px 12px; font: inherit; cursor: pointer;
  }
  button:hover { background: var(--signal-hover); border-color: var(--signal); }
  main { padding: 24px; max-width: var(--maxw); margin: 0 auto; display: grid; gap: 16px; }
  section { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); padding: 20px; }
  h2 { margin: 0 0 8px; font: 600 1.05rem var(--display); }
  p { margin: 4px 0; }
  .dim { color: var(--ink-dim); font-size: 0.9rem; }
  .mono { font-family: var(--mono); overflow-wrap: anywhere; }
  .rows { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  .rows li { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .host { flex: 1; font-size: 0.8rem; }
  .state { margin-left: auto; font: 0.85rem var(--mono); }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ink-dim); }
  li[data-health='up'] .dot { background: #3fb950; }
  li[data-health='down'] .dot { background: #f85149; }
  a { color: var(--ink); }
</style>
