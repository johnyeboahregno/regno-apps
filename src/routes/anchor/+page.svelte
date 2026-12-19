<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { LOGO, readTheme, THEME_KEY, type Theme } from '#lib/apps.ts';
  import SignOut from '#lib/SignOut.svelte';
  import { dependentsOf, type ItemState, type Room } from '#lib/anchor/plan.ts';
  import { isComplete, overallPercent, roomPercent, roomState, stateOf, type Snapshot } from '#lib/anchor/progress.ts';
  import { fillEdge, fillRect, layoutLevels, wrapText } from '#lib/anchor/draw.ts';

  let { data } = $props();
  let theme = $state<Theme>('dark');
  // Starts from the server's copy, then follows the event stream (ANC-5).
  let snapshot = $state<Snapshot>(untrack(() => data.snapshot));
  let live = $state<'connecting' | 'live' | 'reconnecting'>('connecting');
  // Opens on the phase being worked on, else the lowest one not finished.
  let selectedId = $state<string>(untrack(() => {
    const at = (s: string) => data.rooms.find((r: Room) => roomState(r, data.snapshot.states) === s);
    return (at('doing') ?? at('todo') ?? data.rooms[0]).id;
  }));
  // SVG animations can't be stopped from CSS: they are only drawn when the reader hasn't asked for reduced motion.
  let motion = $state(false);

  const rooms: Room[] = $derived(data.rooms);
  const byId = $derived(new Map(rooms.map((r) => [r.id, r])));
  const layout = $derived(layoutLevels(rooms));
  const overall = $derived(overallPercent(rooms, snapshot.states));
  const complete = $derived(isComplete(snapshot.states, rooms));
  const selected = $derived(byId.get(selectedId) ?? rooms[0]);
  const neededBy = $derived(dependentsOf(rooms, selected.id));
  /** The selected phase and the phases directly linked to it, highlighted together. */
  const related = $derived(new Set([selected.id, ...selected.dependsOn, ...neededBy]));
  const counts = $derived.by(() => {
    const all = rooms.flatMap((r) => r.items.map((i) => stateOf(snapshot.states, i.id)));
    return { done: all.filter((s) => s === 'done').length, doing: all.filter((s) => s === 'doing').length, total: all.length };
  });

  const LABEL: Record<ItemState, string> = { todo: 'Not started', doing: 'In progress', done: 'Complete' };
  const titleOf = (r: Room) => r.summary || `Phase ${r.phase}`;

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
      <p class="dim">Each block is a phase of the work plan, filling as its parts are built. A phase sits one level above the highest phase it depends on; the lines show what builds on what.</p>
      {#if data.planMissing}<p class="dim" data-testid="example">This build has no plan snapshot, so it shows an example plan.</p>{/if}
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
    <section class="plan" aria-label="Levels of the solution">
      <svg viewBox="0 0 {layout.width} {layout.height}" role="group" aria-label="Phases of the Anchor platform by level"
        data-testid="levels" data-levels={layout.levels} data-complete={complete}>
        <defs>
          <pattern id="anc-grid" width="25" height="25" patternUnits="userSpaceOnUse">
            <path class="grid-line" d="M25 0H0V25" />
          </pattern>
          <!-- Construction tape over phases in progress; it creeps along unless motion is reduced. -->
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
          <marker id="anc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path class="arrow" d="M0 1L9 5L0 9z" />
          </marker>
        </defs>

        <rect class="grid" width={layout.width} height={layout.height} />

        <!-- One band per level, the foundation at the bottom. -->
        {#each layout.bandY as y, l (l)}
          <line class="band-line" x1="8" y1={y + 42} x2={layout.width - 8} y2={y + 42} />
          <text class="level" x="14" y={y + 4} data-testid="level-label">L{l}</text>
        {/each}

        <!-- What builds on what: a line from each phase up to every phase that depends on it. -->
        {#each layout.edges as e (e.from + '>' + e.to)}
          {@const fromDone = roomState(byId.get(e.from)!, snapshot.states) === 'done'}
          <path class="link" class:ready={fromDone} class:on={e.from === selected.id || e.to === selected.id}
            d={e.d} marker-end="url(#anc-arrow)" data-testid="link" data-from={e.from} data-to={e.to} />
        {/each}

        {#each rooms as room (room.id)}
          {@const r = layout.rect.get(room.id)!}
          {@const pct = roomPercent(room, snapshot.states)}
          {@const state = roomState(room, snapshot.states)}
          {@const f = fillRect(r, pct)}
          {@const edge = fillEdge(r, pct)}
          {@const lines = wrapText(titleOf(room), Math.max(8, Math.floor((r.w - 20) / 7.4)), 2)}
          <g
            class="room"
            class:selected={room.id === selected.id}
            class:dim={!related.has(room.id)}
            data-testid="room"
            data-room={room.id}
            data-level={layout.level.get(room.id)}
            data-state={state}
            data-percent={pct}
            role="button"
            tabindex="0"
            aria-label="Phase {room.phase}: {titleOf(room)}, level {layout.level.get(room.id)}, {pct}% complete"
            aria-pressed={room.id === selected.id}
            onclick={() => (selectedId = room.id)}
            onkeydown={(e) => keyOpen(e, room.id)}
          >
            <title>Phase {room.phase}: {titleOf(room)}</title>
            <rect class="floor" x={r.x} y={r.y} width={r.w} height={r.h} rx="8" />
            <clipPath id="anc-clip-{room.id}"><rect x={r.x} y={r.y} width={r.w} height={r.h} rx="8" /></clipPath>
            <g clip-path="url(#anc-clip-{room.id})">
              <rect class="fill {state}" x={f.x} y={f.y} width={f.w} height={f.h} />
              {#if state === 'doing'}
                <rect class="tape" x={f.x} y={f.y} width={f.w} height={f.h} data-testid="tape" />
              {/if}
              {#if edge}<line class="edge {state}" {...edge} />{/if}
            </g>
            <rect class="walls" x={r.x} y={r.y} width={r.w} height={r.h} rx="8" />
            <text class="meta" x={r.x + 10} y={r.y + 17}>PHASE {room.phase}</text>
            {#if state === 'done'}
              <g class="tick" data-testid="tick">
                <circle cx={r.x + r.w - 16} cy={r.y + 13} r="8" />
                <path d="M{r.x + r.w - 19.5} {r.y + 13}l2.4 2.6 4.8-5.2" />
              </g>
            {:else}
              <text class="pct" x={r.x + r.w - 10} y={r.y + 18} text-anchor="end">{pct}%</text>
            {/if}
            {#each lines as line, i (i)}
              <text class="name" x={r.x + 10} y={r.y + 38 + i * 16}>{line}</text>
            {/each}
          </g>
        {/each}
        <!-- Drawn last so no neighbouring block covers part of it. -->
        {#if layout.rect.get(selected.id)}
          {@const sr = layout.rect.get(selected.id)!}
          <rect class="selection" x={sr.x} y={sr.y} width={sr.w} height={sr.h} rx="8" />
        {/if}
        {#if complete}
          <text class="done-note" x={layout.width / 2} y="18" text-anchor="middle" data-testid="complete">Every level complete</text>
        {/if}
      </svg>
      <ul class="legend" aria-label="Legend">
        <li><span class="swatch todo"></span>Not started</li>
        <li><span class="swatch doing"></span>In progress</li>
        <li><span class="swatch done"></span>Complete</li>
        <li><span class="swatch link"></span>Builds on (arrow points to the phase that needs it)</li>
      </ul>
    </section>

    <aside>
      <section aria-labelledby="h-room" data-testid="panel">
        <h2 id="h-room">Phase {selected.phase} <span class="dim">· Level {layout.level.get(selected.id)} · {roomPercent(selected, snapshot.states)}%</span></h2>
        <p class="goal">{titleOf(selected)}</p>
        <dl class="relations">
          <dt>Builds on</dt>
          <dd data-testid="builds-on">
            {#each selected.dependsOn as id (id)}
              <button type="button" class="chip" data-state={roomState(byId.get(id)!, snapshot.states)} onclick={() => (selectedId = id)}
                title={titleOf(byId.get(id)!)}>Phase {id}</button>
            {:else}<span class="dim">Nothing: a starting point</span>{/each}
          </dd>
          <dt>Needed by</dt>
          <dd data-testid="needed-by">
            {#each neededBy as id (id)}
              <button type="button" class="chip" data-state={roomState(byId.get(id)!, snapshot.states)} onclick={() => (selectedId = id)}
                title={titleOf(byId.get(id)!)}>Phase {id}</button>
            {:else}<span class="dim">Nothing: a top level</span>{/each}
          </dd>
        </dl>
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

  /* Backdrop and levels */
  .grid { fill: url(#anc-grid); }
  .grid-line { fill: none; stroke: var(--line-soft); stroke-width: 1; }
  .band-line { stroke: var(--line); stroke-width: 1; stroke-dasharray: 3 6; }
  .level { fill: var(--ink-faint); font: 700 13px var(--mono); letter-spacing: 0.04em; }
  .stripe { fill: var(--on-signal); fill-opacity: 0.14; }
  .stop-signal { stop-color: var(--signal); }
  .stop-signal-2 { stop-color: var(--signal-2); }
  .stop-good { stop-color: var(--good); }
  .stop-good-soft { stop-color: var(--good); stop-opacity: 0.55; }
  .done-note { fill: var(--good); font: 700 13px var(--body); letter-spacing: 0.08em; text-transform: uppercase; }

  /* What builds on what */
  .link { fill: none; stroke: var(--ink-faint); stroke-width: 1.6; stroke-opacity: 0.45; transition: stroke 0.3s ease, stroke-opacity 0.3s ease; }
  .link.ready { stroke: var(--good); stroke-opacity: 0.4; }
  .link.on { stroke: var(--signal-2); stroke-opacity: 1; stroke-width: 2.4; filter: drop-shadow(0 0 4px var(--signal-glow)); }
  .arrow { fill: context-stroke; }

  /* Phases */
  .room { cursor: pointer; outline: none; transition: filter 0.2s ease, opacity 0.3s ease; }
  .room.dim { opacity: 0.55; }
  .room:hover, .room:focus-visible { opacity: 1; filter: drop-shadow(0 0 10px var(--signal-glow)); }
  .room.selected { filter: drop-shadow(0 0 16px var(--signal-active-glow)); }
  .floor { fill: var(--bg-alt); }
  .fill { transition: all 0.6s ease; }
  .fill.todo { fill: transparent; }
  .fill.doing { fill: url(#anc-doing); fill-opacity: 0.6; }
  .fill.done { fill: url(#anc-done); fill-opacity: 0.5; }
  .tape { fill: url(#anc-stripes); pointer-events: none; transition: all 0.6s ease; }
  .edge { stroke-width: 3; pointer-events: none; }
  .edge.doing { stroke: var(--signal-2); filter: drop-shadow(0 0 6px var(--signal-2)); }
  .edge.done { stroke: var(--good); }
  .walls { fill: none; stroke: var(--line); stroke-width: 2.5; }
  .room[data-state='doing'] .walls { stroke: var(--signal); animation: pulse 2.4s ease-in-out infinite; }
  .room[data-state='done'] .walls { stroke: var(--good); stroke-opacity: 0.7; }
  .room:hover .walls, .room:focus-visible .walls { stroke: var(--signal-2); }
  .selection { fill: none; stroke: var(--signal-2); stroke-width: 3.5; pointer-events: none; }
  @keyframes pulse { 50% { stroke-opacity: 0.45; } }
  .tick circle { fill: var(--good); }
  .tick path { fill: none; stroke: var(--bg); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .tick { pointer-events: none; }
  .name { fill: var(--ink); font: 600 13px var(--display); pointer-events: none; }
  .meta { fill: var(--ink-dim); font: 700 10.5px var(--mono); letter-spacing: 0.06em; pointer-events: none; }
  .pct { fill: var(--ink); font: 700 14px var(--display); pointer-events: none; }
  @media (prefers-reduced-motion: reduce) {
    .room[data-state='doing'] .walls { animation: none; }
    .fill, .tape, .room, .link { transition: none; }
  }

  /* Side panel: how the selected phase relates to the others */
  .goal { margin: 2px 0 10px; font-weight: 600; }
  .relations { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0 0 10px; font-size: 0.85rem; align-items: center; }
  .relations dt { color: var(--ink-faint); font: 600 0.72rem var(--body); text-transform: uppercase; letter-spacing: 0.06em; }
  .relations dd { margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 2px 9px; font: 600 0.78rem var(--mono); border-radius: 999px; }
  .chip[data-state='done'] { border-color: var(--good); color: var(--good); }
  .chip[data-state='doing'] { border-color: var(--signal-2); color: var(--signal-2); }

  .legend { display: flex; gap: 16px; list-style: none; padding: 8px 8px 0; margin: 0; font-size: 0.85rem; color: var(--ink-dim); flex-wrap: wrap; }
  .legend li { display: inline-flex; gap: 6px; align-items: center; }
  .swatch { width: 14px; height: 14px; border-radius: 3px; border: 1px solid var(--line); }
  .swatch.todo { background: var(--bg-alt); }
  .swatch.doing { background: var(--signal); }
  .swatch.done { background: var(--good); }
  .swatch.link { width: 22px; height: 0; border: 0; border-top: 2px solid var(--signal-2); border-radius: 0; }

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
