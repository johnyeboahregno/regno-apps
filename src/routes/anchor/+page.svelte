<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { LOGO } from '#lib/apps.ts';
  import SignOut from '#lib/SignOut.svelte';
  import { dependentsOf, type ItemState, type Room } from '#lib/anchor/plan.ts';
  import { isComplete, overallPercent, roomPercent, roomState, stateOf, type Snapshot } from '#lib/anchor/progress.ts';
  import { BAND, barRect, HEAD_H, layoutLevels, wrapText } from '#lib/anchor/draw.ts';
  import TreeGrid from '#lib/anchor/TreeGrid.svelte';

  let { data } = $props();
  // Two tabs: the Anchor build (this work's progress) and the Atlas 10 gap plan (a tree). The first one opens.
  type TabId = 'work' | 'gap';
  let tab = $state<TabId>('work');
  const TABS: { id: TabId; label: string }[] = [
    { id: 'work', label: 'Anchor app work' },
    { id: 'gap', label: 'Atlas 10 gap plan' }
  ];
  function tabKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    tab = next.id;
    document.getElementById(`tab-${next.id}`)?.focus();
  }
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
  /** The selected phase's lines are drawn last, so no other line covers them. */
  const edgesInOrder = $derived([...layout.edges].sort((x, y) => Number(isOn(x)) - Number(isOn(y))));
  function isOn(e: { from: string; to: string }) { return e.from === selected.id || e.to === selected.id; }
  const counts = $derived.by(() => {
    const all = rooms.flatMap((r) => r.items.map((i) => stateOf(snapshot.states, i.id)));
    return { done: all.filter((s) => s === 'done').length, doing: all.filter((s) => s === 'doing').length, total: all.length };
  });

  const LABEL: Record<ItemState, string> = { todo: 'Not started', doing: 'In progress', done: 'Complete' };
  const titleOf = (r: Room) => r.summary || `Phase ${r.phase}`;

  onMount(() => {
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
</header>

<main>
  <div class="tabs" role="tablist" aria-label="Pages" tabindex="-1" onkeydown={tabKey}>
    {#each TABS as t (t.id)}
      <button
        type="button"
        role="tab"
        id="tab-{t.id}"
        class="tab"
        aria-selected={tab === t.id}
        aria-controls="panel-{t.id}"
        tabindex={tab === t.id ? 0 : -1}
        data-testid="tab-{t.id}"
        onclick={() => (tab = t.id)}
      >{t.label}</button>
    {/each}
  </div>

  <div class="panel work" role="tabpanel" id="panel-work" aria-labelledby="tab-work" hidden={tab !== 'work'} data-testid="panel-work">
  <section class="summary" aria-labelledby="h-overall">
    <div>
      <h2 id="h-overall">Anchor build progress</h2>
      <p class="dim">Read it from the bottom up. Each box is a phase of the work; a line means the phase above needs the one below first. Click a box to see its tasks.</p>
      {#if data.planMissing}<p class="dim" data-testid="example">This build has no plan snapshot, so it shows an example plan.</p>{/if}
    </div>
    <div class="overall">
      <span class="big" data-testid="overall">{overall}%</span>
      <span class="dim">{counts.done} of {counts.total} tasks done · {counts.doing} in progress</span>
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
        {#each layout.bandY as y, l (l)}
          <line class="band-line" x1="8" y1={y + BAND / 2} x2={layout.width - 8} y2={y + BAND / 2} />
          <text class="level" x="14" y={y + 5} data-testid="level-label">Step {l + 1}</text>
        {/each}

        <!-- Each line runs from a phase up to a phase that needs it. -->
        {#each edgesInOrder as e (e.from + '>' + e.to)}
          <path class="trace" class:on={isOn(e)}
            d={e.d} data-testid="link" data-from={e.from} data-to={e.to} />
        {/each}

        {#each rooms as room (room.id)}
          {@const r = layout.rect.get(room.id)!}
          {@const pct = roomPercent(room, snapshot.states)}
          {@const state = roomState(room, snapshot.states)}
          {@const bar = barRect(r, pct)}
          {@const lines = wrapText(titleOf(room), Math.max(10, Math.floor((r.w - 24) / 8)), 2)}
          <g
            class="room"
            class:selected={room.id === selected.id}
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
            <clipPath id="anc-card-{room.id}"><rect x={r.x} y={r.y} width={r.w} height={r.h} rx="12" /></clipPath>
            <g clip-path="url(#anc-card-{room.id})">
              <rect class="card" x={r.x} y={r.y} width={r.w} height={r.h} />
              <rect class="head {state}" x={r.x} y={r.y} width={r.w} height={HEAD_H} />
            </g>
            <rect class="frame {state}" x={r.x} y={r.y} width={r.w} height={r.h} rx="12" />
            <text class="key" x={r.x + 12} y={r.y + 20}>PHASE {room.phase}</text>
            {#if state === 'done'}
              <g class="tick" data-testid="tick">
                <circle cx={r.x + r.w - 15} cy={r.y + HEAD_H / 2} r="7.5" />
                <path d="M{r.x + r.w - 18.5} {r.y + HEAD_H / 2}l2.3 2.5 4.6-5" />
              </g>
            {:else}
              <text class="pct" x={r.x + r.w - 12} y={r.y + 20} text-anchor="end">{pct}%</text>
            {/if}
            {#each lines as line, i (i)}
              <text class="name" x={r.x + 12} y={r.y + HEAD_H + 19 + i * 16}>{line}</text>
            {/each}
            <rect class="meter-track" x={r.x + 12} y={r.y + r.h - 12} width={r.w - 24} height="5" rx="2.5" />
            <rect class="meter {state}" x={bar.x} y={bar.y} width={bar.w} height={bar.h} rx="2.5" />
            {#if room.id === selected.id}
              <rect class="selection" x={r.x - 3} y={r.y - 3} width={r.w + 6} height={r.h + 6} rx="13" />
            {/if}
          </g>
        {/each}

        {#if complete}
          <text class="done-note" x={layout.width / 2} y="18" text-anchor="middle" data-testid="complete">Every level complete</text>
        {/if}
      </svg>
      <ul class="legend" aria-label="Legend">
        <li><span class="swatch todo"></span>Not started</li>
        <li><span class="swatch doing"></span>In progress</li>
        <li><span class="swatch done"></span>Complete</li>
        <li><span class="swatch link"></span>Needed first by the phase above</li>
      </ul>
    </section>

    <aside>
      <section aria-labelledby="h-room" data-testid="panel">
        <h2 id="h-room">Phase {selected.phase} <span class="dim">· {roomPercent(selected, snapshot.states)}% done</span></h2>
        <p class="goal">{titleOf(selected)}</p>
        <dl class="relations">
          <dt>Needs first</dt>
          <dd data-testid="builds-on">
            {#each selected.dependsOn as id (id)}
              <button type="button" class="chip" data-state={roomState(byId.get(id)!, snapshot.states)} onclick={() => (selectedId = id)}
                title={titleOf(byId.get(id)!)}>Phase {id}</button>
            {:else}<span class="dim">Nothing: a starting point</span>{/each}
          </dd>
          <dt>Unlocks</dt>
          <dd data-testid="needed-by">
            {#each neededBy as id (id)}
              <button type="button" class="chip" data-state={roomState(byId.get(id)!, snapshot.states)} onclick={() => (selectedId = id)}
                title={titleOf(byId.get(id)!)}>Phase {id}</button>
            {:else}<span class="dim">Nothing: a final step</span>{/each}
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
  </div>

  <div class="panel gap" role="tabpanel" id="panel-gap" aria-labelledby="tab-gap" hidden={tab !== 'gap'} data-testid="panel-gap">
    <section class="gap-card" aria-labelledby="h-gap">
      <h2 id="h-gap">Atlas 10 gap plan</h2>
      <p class="dim">What the Atlas 10 displays have that VWR lacks, and the plan to close the gaps. Open a row to see its parts.</p>
      {#if data.gapMissing}<p class="dim" data-testid="gap-example">This build has no gap plan snapshot, so it shows an example.</p>{/if}
      <TreeGrid nodes={data.tree} label="Atlas 10 gap plan" />
    </section>
  </div>
</main>
</div>

<style>
  /* Regno Corporate style (design/styles/corporate/README.md): light warm paper, white cards, thin warm borders, one accent.
     Scoped to this page; the page does not offer theme switching. Mapped onto the page's tokens. */
  .page {
    --bg: #fbf9f4; --bg-alt: #f7f3ea; --bg-deep: #f7f3ea; --panel: #ffffff; --panel-2: #f7f3ea;
    --line: #e6e0d4; --line-soft: #f0ebe2; --ink: #15201d; --ink-dim: #404a46; --ink-faint: #5f6763;
    --signal: #8f6720; --signal-2: #17604d; --signal-glow: rgba(31, 122, 99, 0.22);
    --signal-active-glow: rgba(31, 122, 99, 0.28); --signal-hover: #e4f0ea; --good: #1f7a63;
    --telemetry: #b8862f; --nav-bg: #fbf9f4; --on-signal: #ffffff;
    --r: 8px; --r-sm: 6px; --maxw: 1360px;
    --display: 'Inter', 'Inter Variable', system-ui, -apple-system, 'Segoe UI', sans-serif;
    --body: var(--display);
    background: var(--bg); color: var(--ink); font: 400 0.8125rem / 1.45 var(--body); min-height: 100vh;
  }
  /* Cards: white, thin warm border, soft shadow; titles 14px semibold; labels 10.5px uppercase; 20px between sections. */
  .page section {
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r);
    box-shadow: 0 1px 0 rgba(21, 32, 29, 0.04), 0 10px 28px -16px rgba(15, 43, 39, 0.22); padding: 16px;
  }
  .page h2 { font: 600 0.875rem / 1.3 var(--display); color: var(--ink); margin: 0 0 8px; }
  .page .dim { color: var(--ink-dim); font-size: 0.75rem; }
  .page main { gap: 20px; padding: 20px 28px; }
  .page .layout { gap: 20px; }
  .page aside { gap: 20px; }
  .page .big { font: 600 1.625rem / 1 var(--display); letter-spacing: -0.02em; }
  .page .summary .dim { font-size: 0.8125rem; color: var(--ink-dim); }
  .page .live { font: 500 0.6875rem var(--display); color: var(--ink-dim); }
  .page .bar { background: #ece7dc; border-color: var(--line); }
  .page .bar span { background: var(--c-accent, #1f7a63); }
  .page button { background: var(--panel); border-color: var(--line); color: var(--ink); font-weight: 600; font-size: 0.75rem; }
  .page button:hover { background: var(--panel-2); border-color: var(--line); }
  /* Text that must pass contrast: faint is for borders only, so text uses the muted ink. */
  .page .level, .page .id, .page .badge, .page .feed time, .page .relations dt, .page .live .dot { color: var(--ink-faint); }
  .page .level { fill: var(--ink-faint); font: 600 0.75rem var(--display); }
  .page .relations dt { font: 600 0.65625rem var(--display); text-transform: uppercase; letter-spacing: 0.07em; }
  .page .key { font-family: var(--mono); letter-spacing: 0.07em; }
  .page .room[data-state='todo'] .key, .page .room[data-state='todo'] .pct { fill: var(--ink-dim); }
  .page .head.todo { fill: #efeade; }
  .page .tick circle { fill: #ffffff; }
  .page .meta, .page .meter-track { fill: var(--ink-faint); }
  .page .card { fill: #ffffff; }
  .page .frame { stroke: var(--line); }

  header {
    position: sticky; top: 0; z-index: 1; display: flex; gap: 12px; align-items: center; padding: 14px 24px;
    background: none; border-bottom: 1px solid var(--line);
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

  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--line); }
  /* .page .tab, so these win over the page's general .page button style. */
  .page .tab {
    background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 0; margin-bottom: -1px;
    padding: 8px 14px; color: var(--ink-dim); font: 500 0.8125rem var(--display);
  }
  .page .tab:hover { background: none; color: var(--ink); }
  .page .tab[aria-selected='true'] { color: var(--ink); font-weight: 600; border-bottom-color: var(--signal-2); }
  .page .tab:focus-visible { outline: 2px solid var(--signal-2); outline-offset: -2px; }
  .panel { display: grid; gap: 16px; align-content: start; min-height: 0; }
  .panel[hidden] { display: none; }
  .gap-card { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .gap-card :global(.tree-wrap) { flex: 1; min-height: 0; }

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
    .panel.work { min-height: 0; height: 100%; grid-template-rows: auto minmax(0, 1fr); gap: 12px; }
    .panel.gap { min-height: 0; height: 100%; grid-template-rows: minmax(0, 1fr); }
    .gap-card { padding: 14px 18px; }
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

  /* Levels: mind-map cards with a coloured header, and straight lines */
  .band-line { stroke: var(--line-soft); stroke-width: 1; stroke-dasharray: 4 6; }
  .level { fill: var(--ink-faint); font: 600 12px var(--body); }
  .done-note { fill: var(--good); font: 700 13px var(--body); letter-spacing: 0.08em; text-transform: uppercase; }
  /* Lines stay quiet; only the selected phase's lines stand out. */
  .trace { fill: none; stroke: var(--ink-faint); stroke-width: 1.5; stroke-opacity: 0.45; }
  .trace.on { stroke: var(--signal-2); stroke-opacity: 1; stroke-width: 2.6; }

  .room { cursor: pointer; outline: none; transition: opacity 0.2s ease; }
  .room:hover, .room:focus-visible { opacity: 1; }
  .card { fill: var(--panel); }
  .head.todo { fill: var(--ink-faint); }
  .head.doing { fill: var(--signal); }
  .head.done { fill: var(--good); }
  .frame { fill: none; stroke: var(--line); stroke-width: 1.5; }
  .frame.doing { stroke: var(--signal); }
  .frame.done { stroke: var(--good); }
  .room:hover .frame, .room:focus-visible .frame { stroke: var(--signal-2); }
  .key { fill: var(--on-signal); font: 700 11px var(--mono); letter-spacing: 0.06em; pointer-events: none; }
  .name { fill: var(--ink); font: 600 13px var(--display); pointer-events: none; }
  .pct { fill: var(--on-signal); font: 700 12px var(--mono); pointer-events: none; }
  .meter-track { fill: var(--bg-alt); }
  .meter { fill: var(--ink-faint); }
  .meter.doing { fill: var(--signal); }
  .meter.done { fill: var(--good); }
  .tick circle { fill: var(--on-signal); }
  .tick path { fill: none; stroke: var(--good); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .tick { pointer-events: none; }
  .selection { fill: none; stroke: var(--signal-2); stroke-width: 2; pointer-events: none; }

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
  .swatch.link { width: 22px; height: 0; border: 0; border-top: 2px solid var(--ink-faint); border-radius: 0; }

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
