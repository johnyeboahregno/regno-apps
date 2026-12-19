<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { LOGO, readTheme, THEME_KEY, type Theme } from '#lib/apps.ts';
  import SignOut from '#lib/SignOut.svelte';
  import type { ItemState, Room } from '#lib/anchor/plan.ts';
  import { isComplete, overallPercent, roomPercent, roomState, stateOf, type Snapshot } from '#lib/anchor/progress.ts';
  import { fillEdge, fillRect, isStrip } from '#lib/anchor/draw.ts';

  let { data } = $props();
  let theme = $state<Theme>('dark');
  // Starts from the server's copy, then follows the event stream (ANC-5).
  let snapshot = $state<Snapshot>(untrack(() => data.snapshot));
  let live = $state<'connecting' | 'live' | 'reconnecting'>('connecting');
  let selectedId = $state<string>(untrack(() => data.rooms[0].id));
  // SVG animations can't be stopped from CSS: they are only drawn when the reader hasn't asked for reduced motion.
  let motion = $state(false);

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
    motion = window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false;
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

  /** The roof runs from (20,200) up to the ridge at (400,40) and down to (780,200); scaffold posts stand under it. */
  const roofY = (x: number) => 40 + (Math.abs(x - 400) * 160) / 380;
  const POSTS = [115, 210, 305, 400, 495, 590, 685];

  function keyOpen(e: KeyboardEvent, id: string) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectedId = id; }
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
</script>

<svelte:head><title>Anchor build · Regno Apps</title></svelte:head>

<div class="page">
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
        <defs>
          <pattern id="anc-grid" width="25" height="25" patternUnits="userSpaceOnUse">
            <path class="grid-line" d="M25 0H0V25" />
          </pattern>
          <pattern id="anc-earth" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line class="earth-line" x1="0" y1="0" x2="0" y2="12" />
          </pattern>
          <!-- Construction tape over rooms in progress; it creeps along unless motion is reduced. -->
          <pattern id="anc-stripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect class="stripe" width="7" height="16" />
            {#if motion}
              <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="16 0" dur="1.6s"
                repeatCount="indefinite" additive="sum" />
            {/if}
          </pattern>
          <linearGradient id="anc-doing" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" class="stop-signal" /><stop offset="1" class="stop-signal-2" />
          </linearGradient>
          <linearGradient id="anc-done" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" class="stop-good" /><stop offset="1" class="stop-good-soft" />
          </linearGradient>
          <linearGradient id="anc-roof" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" class="stop-signal-2" /><stop offset="1" class="stop-good" />
          </linearGradient>
        </defs>

        <!-- Backdrop: a blueprint grid above the ground, earth below it. -->
        <rect class="sky" x="10" y="25" width="975" height="535" />
        <rect class="earth" x="10" y="560" width="975" height="105" />
        <rect class="earth-hatch" x="10" y="560" width="975" height="105" />

        <!-- Chimney, then the roof over it: scaffolding until every room is complete, then a finished roof (ANC-4). -->
        <polygon class="chimney" class:on={complete} points="600,86 640,86 640,141.5 600,124.6" data-testid="chimney" />
        {#if complete && motion}
          <g class="smoke" aria-hidden="true">
            <circle cx="620" cy="72" r="7" /><circle cx="630" cy="56" r="9" /><circle cx="622" cy="36" r="11" />
          </g>
        {/if}
        <polygon class="roof" class:on={complete} points="20,200 400,40 780,200" data-testid="roof" data-complete={complete} />
        {#if !complete}
          <g class="scaffold" aria-hidden="true" data-testid="scaffold">
            <line x1="20" y1="200" x2="780" y2="200" />
            {#each POSTS as x, i (x)}
              <line x1={x} y1="200" x2={x} y2={roofY(x)} />
              <!-- Braces lean in towards the ridge on both sides. -->
              {#if i < POSTS.length - 1}
                {@const b = POSTS[i + 1]}
                <line x1={x} y1={x < 400 ? 200 : roofY(x)} x2={b} y2={x < 400 ? roofY(b) : 200} />
              {/if}
            {/each}
          </g>
          <text class="roof-note" x="400" y="120" text-anchor="middle">The roof goes on at 100%</text>
        {/if}

        <!-- Ground line between the foundations and the basement, and the walkway to the factory wing. -->
        <line class="ground" x1="10" y1="560" x2="985" y2="560" />
        <rect class="walk" x="760" y="420" width="70" height="40" />
        <text class="caption" x="900" y="280" text-anchor="middle">Factory</text>
        <text class="caption below" x="400" y="655" text-anchor="middle">Below ground</text>

        {#each rooms as room (room.id)}
          {@const pct = roomPercent(room, snapshot.states)}
          {@const state = roomState(room, snapshot.states)}
          {@const f = fillRect(room, pct)}
          {@const edge = fillEdge(room, pct)}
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
            {#if state === 'doing'}
              <rect class="tape" x={f.x} y={f.y} width={f.w} height={f.h} data-testid="tape" />
            {/if}
            {#if edge}<line class="edge {state}" {...edge} />{/if}
            <rect class="walls" x={room.rect.x} y={room.rect.y} width={room.rect.w} height={room.rect.h} />
            {#if state === 'done'}
              {@const bx = room.rect.x + room.rect.w - 16}
              {@const by = isStrip(room) ? room.rect.y + room.rect.h / 2 : room.rect.y + room.rect.h - 16}
              <g class="tick" data-testid="tick">
                <circle cx={bx} cy={by} r="10" />
                <path d="M{bx - 4.5} {by}l3 3.2 6-6.4" />
              </g>
            {/if}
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
        <!-- Drawn last so no neighbouring wall covers part of it. -->
        <rect class="selection" x={selected.rect.x} y={selected.rect.y} width={selected.rect.w} height={selected.rect.h} />
      </svg>
      <ul class="legend" aria-label="Legend">
        <li><span class="swatch todo"></span>Not started</li>
        <li><span class="swatch doing"></span>In progress</li>
        <li><span class="swatch done"></span>Complete</li>
        <li><span class="swatch scaffold"></span>Roof: goes on at 100%</li>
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
</div>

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

  /* One screen, no page scrolling (desktop and tablet): the house scales to the height left over, and the room's items and the
     feed share the side column, each scrolling inside its own box only if it is long. Phones stack and scroll as usual. */
  @media (min-width: 901px) and (min-height: 560px) {
    .page { height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr); overflow: hidden; }
    main { width: 100%; max-width: 1720px; min-height: 0; grid-template-rows: auto minmax(0, 1fr); gap: 12px; padding: 12px 24px 16px; }
    .summary { padding: 12px 20px; gap: 6px 24px; }
    .summary h2 { margin-bottom: 2px; }
    .big { font-size: 2.1rem; }
    .layout { min-height: 0; height: 100%; align-items: stretch; gap: 12px; }
    .plan { min-height: 0; display: flex; flex-direction: column; }
    svg { flex: 1; min-height: 0; height: 100%; }
    aside { min-height: 0; grid-template-rows: minmax(0, 1.4fr) minmax(0, 1fr); gap: 12px; }
    aside section { min-height: 0; display: flex; flex-direction: column; padding: 14px 18px; }
    .items, .feed { min-height: 0; overflow: auto; flex: 1; max-height: none; }
  }
  aside { display: grid; gap: 16px; }
  .plan { padding: 12px; }
  svg { width: 100%; height: auto; display: block; }

  /* Backdrop */
  .sky { fill: url(#anc-grid); }
  .grid-line { fill: none; stroke: var(--line-soft); stroke-width: 1; }
  .earth { fill: var(--bg-deep); }
  .earth-hatch { fill: url(#anc-earth); }
  .earth-line { stroke: var(--line-soft); stroke-width: 2; }
  .stripe { fill: var(--on-signal); fill-opacity: 0.14; }
  .stop-signal { stop-color: var(--signal); }
  .stop-signal-2 { stop-color: var(--signal-2); }
  .stop-good { stop-color: var(--good); }
  .stop-good-soft { stop-color: var(--good); stop-opacity: 0.55; }

  /* Roof and chimney */
  .roof { fill: none; stroke: var(--ink-faint); stroke-width: 3; stroke-dasharray: 10 8; stroke-linejoin: round; transition: fill 0.6s ease; }
  .roof.on { fill: url(#anc-roof); fill-opacity: 0.85; stroke: var(--good); stroke-dasharray: none; filter: drop-shadow(0 0 14px var(--good)); }
  .scaffold line { stroke: var(--line); stroke-width: 2; }
  .chimney { fill: var(--bg-alt); stroke: var(--ink-faint); stroke-width: 2; stroke-dasharray: 6 5; }
  .chimney.on { fill: var(--panel-2); stroke: var(--good); stroke-dasharray: none; }
  .smoke circle { fill: var(--ink-faint); opacity: 0; animation: smoke 3.6s ease-out infinite; }
  .smoke circle:nth-child(2) { animation-delay: 1.2s; }
  .smoke circle:nth-child(3) { animation-delay: 2.4s; }
  @keyframes smoke { 0% { opacity: 0; transform: translateY(12px); } 30% { opacity: 0.45; } 100% { opacity: 0; transform: translateY(-18px); } }
  .roof-note { fill: var(--ink-dim); font: 600 14px var(--body); letter-spacing: 0.02em; paint-order: stroke; stroke: var(--panel); stroke-width: 6px; }
  .ground { stroke: var(--ink-faint); stroke-width: 2; }
  .walk { fill: var(--bg-alt); stroke: var(--line); stroke-width: 2; stroke-dasharray: 6 4; }
  .caption { fill: var(--ink-faint); font: 600 13px var(--body); text-transform: uppercase; letter-spacing: 0.08em; }
  .caption.below { fill: var(--ink-dim); }

  /* Rooms */
  .room { cursor: pointer; outline: none; transition: filter 0.2s ease; }
  .room:hover, .room:focus-visible { filter: drop-shadow(0 0 10px var(--signal-glow)); }
  .room.selected { filter: drop-shadow(0 0 16px var(--signal-active-glow)); }
  .floor { fill: var(--bg-alt); }
  .fill { transition: all 0.6s ease; }
  .fill.todo { fill: transparent; }
  .fill.doing { fill: url(#anc-doing); fill-opacity: 0.6; }
  .fill.done { fill: url(#anc-done); fill-opacity: 0.55; }
  .tape { fill: url(#anc-stripes); pointer-events: none; transition: all 0.6s ease; }
  .edge { stroke-width: 3; stroke-linecap: round; pointer-events: none; }
  .edge.doing { stroke: var(--signal-2); filter: drop-shadow(0 0 6px var(--signal-2)); }
  .edge.done { stroke: var(--good); }
  .walls { fill: none; stroke: var(--line); stroke-width: 5; stroke-linejoin: round; }
  .room[data-state='doing'] .walls { stroke: var(--signal); animation: pulse 2.4s ease-in-out infinite; }
  .room[data-state='done'] .walls { stroke: var(--good); stroke-opacity: 0.7; }
  .room:hover .walls, .room:focus-visible .walls { stroke: var(--signal-2); }
  .selection { fill: none; stroke: var(--signal-2); stroke-width: 6; stroke-linejoin: round; pointer-events: none; }
  @keyframes pulse { 50% { stroke-opacity: 0.45; } }
  .tick circle { fill: var(--good); }
  .tick path { fill: none; stroke: var(--bg); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .tick { pointer-events: none; }
  .name { fill: var(--ink); font: 600 16px var(--display); pointer-events: none; }
  .meta { fill: var(--ink-dim); font: 12px var(--body); pointer-events: none; }
  .pct { fill: var(--ink); font: 700 26px var(--display); pointer-events: none; }
  @media (prefers-reduced-motion: reduce) {
    .room[data-state='doing'] .walls, .smoke circle { animation: none; }
    .fill, .tape, .room { transition: none; }
  }

  .legend { display: flex; gap: 16px; list-style: none; padding: 8px 8px 0; margin: 0; font-size: 0.85rem; color: var(--ink-dim); flex-wrap: wrap; }
  .legend li { display: inline-flex; gap: 6px; align-items: center; }
  .swatch { width: 14px; height: 14px; border-radius: 3px; border: 1px solid var(--line); }
  .swatch.todo { background: var(--bg-alt); }
  .swatch.doing { background: var(--signal); }
  .swatch.done { background: var(--good); }
  .swatch.scaffold { background: transparent; border: 2px dashed var(--ink-faint); }

  .items, .feed { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  .items li { position: relative; display: grid; grid-template-columns: 22px 38px 1fr; gap: 8px; align-items: baseline; font-size: 0.9rem; }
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
