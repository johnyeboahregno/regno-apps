<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { LOGO, readTheme, THEME_KEY, type Theme } from '#lib/apps.ts';
  import SignOut from '#lib/SignOut.svelte';
  import type { ItemState, Room } from '#lib/anchor/plan.ts';
  import { isComplete, overallPercent, roomPercent, roomState, stateOf, type Snapshot } from '#lib/anchor/progress.ts';

  let { data } = $props();
  let theme = $state<Theme>('dark');
  // Starts from the server's copy, then follows the event stream (ANC-5).
  let snapshot = $state<Snapshot>(untrack(() => data.snapshot));
  let live = $state<'connecting' | 'live' | 'reconnecting'>('connecting');
  let selectedId = $state<string>(untrack(() => data.rooms[0].id));

  const rooms: Room[] = $derived(data.rooms);
  const overall = $derived(overallPercent(rooms, snapshot.states));
  const complete = $derived(isComplete(snapshot.states, rooms));
  const selected = $derived(rooms.find((r) => r.id === selectedId) ?? rooms[0]);
  const counts = $derived.by(() => {
    const all = rooms.flatMap((r) => r.items.map((i) => stateOf(snapshot.states, i.id)));
    return { done: all.filter((s) => s === 'done').length, doing: all.filter((s) => s === 'doing').length, total: all.length };
  });

  const LABEL: Record<ItemState, string> = { todo: 'Not started', doing: 'In progress', done: 'Complete' };

  onMount(() => {
    try { theme = readTheme(localStorage.getItem(THEME_KEY)); } catch { /* keep dark */ }
    // EventSource reconnects by itself after a drop (for example while a new version is deployed).
    const events = new EventSource('/anchor/events');
    events.addEventListener('progress', (e) => {
      snapshot = JSON.parse((e as MessageEvent<string>).data);
      live = 'live';
    });
    events.onerror = () => (live = 'reconnecting');
    return () => events.close();
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* not remembered */ }
  }

  /** Wide strips (attic, foundations, basement) fill from the left; rooms fill from the floor up. */
  function fillRect(room: Room, pct: number) {
    const { x, y, w, h } = room.rect;
    if (w / h > 4) return { x, y, w: (w * pct) / 100, h };
    const fh = (h * pct) / 100;
    return { x, y: y + h - fh, w, h: fh };
  }
  const isStrip = (room: Room) => room.rect.w / room.rect.h > 4;

  function keyOpen(e: KeyboardEvent, id: string) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectedId = id; }
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
</script>

<svelte:head><title>Anchor build · Regno Apps</title></svelte:head>

<header>
  <img class="logo" src={LOGO} alt="Regno" width="32" height="32" />
  <h1>Anchor build</h1>
  <a class="nav" href="/">Apps</a>
  {#if data.user}<SignOut />{/if}
  <button type="button" onclick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>◐</button>
</header>

<main>
  <section class="summary" aria-labelledby="h-overall">
    <div>
      <h2 id="h-overall">Anchor and the Regno live data platform</h2>
      <p class="dim">Each room is a phase of the work plan. Rooms fill in as their parts are built; the roof goes on when everything is done.</p>
      {#if data.planMissing}<p class="dim" data-testid="example">This build has no plan snapshot, so it shows example rooms.</p>{/if}
    </div>
    <div class="overall">
      <span class="big" data-testid="overall">{overall}%</span>
      <span class="dim">{counts.done} done · {counts.doing} in progress · {counts.total} items</span>
      <span class="live" data-testid="live" data-state={live}>
        <span class="dot"></span>{live === 'live' ? 'Live' : live === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
      </span>
    </div>
    <div class="bar" role="progressbar" aria-label="Overall progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={overall}>
      <span style:width="{overall}%"></span>
    </div>
  </section>

  <div class="layout">
    <section class="plan" aria-label="Floor plan">
      <svg viewBox="10 25 975 640" role="group" aria-label="Floor plan of the Anchor platform">
        <!-- Roof: an outline until every room is complete (ANC-4). -->
        <polygon class="roof" class:on={complete} points="20,200 400,40 780,200" data-testid="roof" data-complete={complete} />
        {#if !complete}<text class="roof-note" x="400" y="120" text-anchor="middle">The roof goes on at 100%</text>{/if}

        <!-- Ground line between the foundations and the basement, and the walkway to the factory wing. -->
        <line class="ground" x1="0" y1="560" x2="1000" y2="560" />
        <rect class="walk" x="760" y="420" width="70" height="40" />
        <text class="caption" x="900" y="280" text-anchor="middle">Factory</text>
        <text class="caption" x="400" y="655" text-anchor="middle">Below ground</text>

        {#each rooms as room (room.id)}
          {@const pct = roomPercent(room, snapshot.states)}
          {@const state = roomState(room, snapshot.states)}
          {@const f = fillRect(room, pct)}
          <g
            class="room"
            class:selected={room.id === selected.id}
            data-testid="room"
            data-room={room.id}
            data-state={state}
            data-percent={pct}
            role="button"
            tabindex="0"
            aria-label="{room.name}, Phase {room.phase}, {pct}% complete"
            aria-pressed={room.id === selected.id}
            onclick={() => (selectedId = room.id)}
            onkeydown={(e) => keyOpen(e, room.id)}
          >
            <rect class="floor" x={room.rect.x} y={room.rect.y} width={room.rect.w} height={room.rect.h} />
            <rect class="fill {state}" x={f.x} y={f.y} width={f.w} height={f.h} />
            <rect class="walls" x={room.rect.x} y={room.rect.y} width={room.rect.w} height={room.rect.h} />
            {#if isStrip(room)}
              <text class="name" x={room.rect.x + 12} y={room.rect.y + room.rect.h / 2 + 5}>{room.name}
                <tspan class="meta"> · Phase {room.phase} · {pct}%</tspan></text>
            {:else}
              <text class="name" x={room.rect.x + room.rect.w / 2} y={room.rect.y + 28} text-anchor="middle">{room.name}</text>
              <text class="meta" x={room.rect.x + room.rect.w / 2} y={room.rect.y + 46} text-anchor="middle">Phase {room.phase}</text>
              <text class="pct" x={room.rect.x + room.rect.w / 2} y={room.rect.y + room.rect.h / 2 + 30} text-anchor="middle">{pct}%</text>
            {/if}
          </g>
        {/each}
      </svg>
      <ul class="legend" aria-label="Legend">
        <li><span class="swatch todo"></span>Not started</li>
        <li><span class="swatch doing"></span>In progress</li>
        <li><span class="swatch done"></span>Complete</li>
      </ul>
    </section>

    <aside>
      <section aria-labelledby="h-room" data-testid="panel">
        <h2 id="h-room">{selected.name} <span class="dim">· Phase {selected.phase}</span></h2>
        <p class="dim">{selected.summary} · {roomPercent(selected, snapshot.states)}%</p>
        <ul class="items">
          {#each selected.items as item (item.id)}
            {@const s = stateOf(snapshot.states, item.id)}
            <li data-testid="item" data-item={item.id} data-state={s}>
              <span class="badge {s}" title={LABEL[s]}>{s === 'done' ? '✓' : s === 'doing' ? '◐' : '○'}</span>
              <span class="mono id">{item.id}</span>
              <span>{item.title}</span>
              <span class="sr">{LABEL[s]}</span>
            </li>
          {/each}
        </ul>
      </section>

      <section aria-labelledby="h-feed">
        <h2 id="h-feed">Latest</h2>
        {#if snapshot.activity.length === 0}
          <p class="dim">Nothing yet.</p>
        {:else}
          <ol class="feed" data-testid="feed">
            {#each snapshot.activity as a, i (i + a.at)}
              <li><time datetime={a.at}>{when(a.at)}</time><span>{a.text}</span></li>
            {/each}
          </ol>
        {/if}
        <p class="dim build">Build v{data.build.version}{data.build.commit ? ` · ${data.build.commit}` : ''}</p>
      </section>
    </aside>
  </div>
</main>

<style>
  header {
    position: sticky; top: 0; z-index: 1; display: flex; gap: 12px; align-items: center; padding: 14px 24px;
    background: var(--nav-bg); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px);
  }
  .logo { height: 32px; width: 32px; }
  h1 { margin: 0; flex: 1; font: 600 1.1rem var(--display); color: var(--ink-dim); }
  .nav, a { color: var(--ink); }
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
  .mono { font-family: var(--mono); }

  .summary { display: grid; grid-template-columns: 1fr auto; gap: 12px 24px; align-items: center; }
  .overall { display: grid; justify-items: end; gap: 2px; }
  .big { font: 700 2.6rem/1 var(--display); color: var(--ink); }
  .live { display: inline-flex; gap: 6px; align-items: center; font: 0.8rem var(--mono); color: var(--ink-dim); }
  .live .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ink-faint); }
  .live[data-state='live'] .dot { background: var(--good); }
  .live[data-state='reconnecting'] .dot { background: var(--telemetry); }
  .bar { grid-column: 1 / -1; height: 10px; border-radius: 999px; background: var(--bg-alt); border: 1px solid var(--line); overflow: hidden; }
  .bar span { display: block; height: 100%; background: linear-gradient(90deg, var(--signal), var(--good)); transition: width 0.6s ease; }

  .layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 16px; align-items: start; }
  aside { display: grid; gap: 16px; }
  .plan { padding: 12px; }
  svg { width: 100%; height: auto; display: block; }

  .roof { fill: none; stroke: var(--ink-faint); stroke-width: 3; stroke-dasharray: 10 8; transition: fill 0.6s ease; }
  .roof.on { fill: var(--good); fill-opacity: 0.35; stroke: var(--good); stroke-dasharray: none; }
  .roof-note { fill: var(--ink-faint); font: 15px var(--body); }
  .ground { stroke: var(--ink-faint); stroke-width: 2; stroke-dasharray: 2 6; }
  .walk { fill: var(--bg-alt); stroke: var(--line); stroke-width: 2; stroke-dasharray: 6 4; }
  .caption { fill: var(--ink-faint); font: 600 13px var(--body); text-transform: uppercase; letter-spacing: 0.08em; }

  .room { cursor: pointer; outline: none; }
  .floor { fill: var(--bg-alt); }
  .fill { transition: all 0.6s ease; fill-opacity: 0.45; }
  .fill.todo { fill: transparent; }
  .fill.doing { fill: var(--signal); }
  .fill.done { fill: var(--good); }
  .walls { fill: none; stroke: var(--line); stroke-width: 5; }
  .room:hover .walls, .room:focus-visible .walls { stroke: var(--signal-2); }
  .room.selected .walls { stroke: var(--signal); stroke-width: 6; }
  .name { fill: var(--ink); font: 600 16px var(--display); pointer-events: none; }
  .meta { fill: var(--ink-dim); font: 12px var(--body); pointer-events: none; }
  .pct { fill: var(--ink); font: 700 26px var(--display); pointer-events: none; }

  .legend { display: flex; gap: 16px; list-style: none; padding: 8px 8px 0; margin: 0; font-size: 0.85rem; color: var(--ink-dim); flex-wrap: wrap; }
  .legend li { display: inline-flex; gap: 6px; align-items: center; }
  .swatch { width: 14px; height: 14px; border-radius: 3px; border: 1px solid var(--line); }
  .swatch.todo { background: var(--bg-alt); }
  .swatch.doing { background: var(--signal); }
  .swatch.done { background: var(--good); }

  .items, .feed { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  .items li { display: grid; grid-template-columns: 22px 38px 1fr; gap: 8px; align-items: baseline; font-size: 0.9rem; }
  .id { color: var(--ink-faint); font-size: 0.8rem; }
  .badge { text-align: center; color: var(--ink-faint); }
  .badge.doing { color: var(--signal-2); }
  .badge.done { color: var(--good); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .feed li { display: grid; gap: 2px; font-size: 0.88rem; padding-bottom: 8px; border-bottom: 1px solid var(--line-soft); }
  .feed time { font: 0.75rem var(--mono); color: var(--ink-faint); }
  .feed { max-height: 420px; overflow: auto; }
  .build { margin-top: 12px; font-size: 0.75rem; }

  @media (max-width: 900px) {
    .layout { grid-template-columns: 1fr; }
    .summary { grid-template-columns: 1fr; }
    .overall { justify-items: start; }
    main { padding: 12px; }
  }
</style>
