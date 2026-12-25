<script lang="ts">
  import { filterMetros, filterSources, page as pageOf, sortBy, SOURCE_TYPES, type Metro, type Source } from '#lib/houseprices/houseprices.ts';

  let { data } = $props();

  const us = $derived(data.metros.find((m: Metro) => m.rank === 0));
  const regions = $derived([...new Set(data.sources.map((s: Source) => s.region))]);
  const bulk = $derived(data.sources.filter((s: Source) => s.type === 'Bulk').length);
  const countries = $derived(new Set(data.sources.map((s: Source) => s.country.split(' – ')[0])).size);

  let mq = $state('');
  let size = $state(50);
  let mIndex = $state(0);
  let mKey = $state<keyof Metro>('rank');
  let mDir = $state<1 | -1>(1);
  const metros = $derived(pageOf(sortBy(filterMetros(data.metros, mq), mKey, mDir), mIndex, size));
  const metroCount = $derived(filterMetros(data.metros, mq).length);

  let sq = $state('');
  let region = $state('');
  let type = $state('');
  let sKey = $state<keyof Source>('country');
  let sDir = $state<1 | -1>(1);
  const sources = $derived(sortBy(filterSources(data.sources, sq, region, type), sKey, sDir));

  const sortM = (k: keyof Metro) => { mDir = mKey === k ? (mDir === 1 ? -1 : 1) : 1; mKey = k; mIndex = 0; };
  const sortS = (k: keyof Source) => { sDir = sKey === k ? (sDir === 1 ? -1 : 1) : 1; sKey = k; };
  const money = (v: number | null | undefined) => (v == null ? '–' : '$' + v.toLocaleString('en-US'));
  const pct = (v: number | null) => (v == null ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);

  const metroCols: [keyof Metro, string, boolean][] = [['rank', '#', true], ['name', 'Metro', false], ['state', 'State', false], ['value', 'Home value', true], ['yoy', 'YoY', true], ['rent', 'Rent / month', true], ['rent_yoy', 'YoY', true]];
  const sourceCols: [keyof Source, string][] = [['country', 'Country'], ['source', 'Source'], ['type', 'Type'], ['coverage', 'Coverage'], ['licence', 'Licence']];
</script>

<svelte:head><title>House Prices · Regno Apps</title></svelte:head>

<main>
  <header>
    <h1>House Prices</h1>
    <p class="dim">Where property prices are published, country by country, plus US metro prices from Zillow Research.</p>
  </header>

  <nav><a href="#prices">US metro prices</a><a href="#sources">Sources by country</a></nav>

  <section id="prices">
    <h2>US metro home values and rents</h2>
    <p class="note">Zillow Home Value Index as of {data.zhvi_date}; Zillow Observed Rent Index as of {data.zori_date}. YoY is the change on 12 months earlier.</p>
    <div class="stats">
      <div class="stat"><b data-testid="us-value">{money(us?.value)}</b><span>US typical home value</span></div>
      <div class="stat"><b>{money(us?.rent)}</b><span>US typical rent / month</span></div>
      <div class="stat"><b>{countries}</b><span>Countries and regions listed</span></div>
      <div class="stat"><b>{bulk}</b><span>Sources with bulk sale data</span></div>
    </div>
    <div class="controls">
      <input placeholder="Search metro or state…" bind:value={mq} oninput={() => (mIndex = 0)} data-testid="metro-search" />
      <select bind:value={size} onchange={() => (mIndex = 0)}><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select>
    </div>
    <div class="scroll"><table>
      <thead><tr>{#each metroCols as [k, label, num]}<th class:num onclick={() => sortM(k)}>{label}{mKey === k ? (mDir === 1 ? ' ▲' : ' ▼') : ''}</th>{/each}</tr></thead>
      <tbody>
        {#each metros.rows as m (m.name)}
          <tr data-testid="metro">
            <td class="num">{m.rank}</td><td>{m.name}</td><td>{m.state}</td><td class="num">{money(m.value)}</td>
            <td class="num" class:up={(m.yoy ?? 0) >= 0} class:down={(m.yoy ?? 0) < 0}>{pct(m.yoy)}</td>
            <td class="num">{money(m.rent)}</td>
            <td class="num" class:up={(m.rent_yoy ?? 0) >= 0} class:down={(m.rent_yoy ?? 0) < 0}>{pct(m.rent_yoy)}</td>
          </tr>
        {/each}
      </tbody>
    </table></div>
    <div class="pager">
      <button disabled={metros.index === 0} onclick={() => (mIndex = metros.index - 1)}>‹ Prev</button>
      <span data-testid="metro-page">Page {metros.index + 1} of {metros.pages} · {metroCount} metros</span>
      <button disabled={metros.index >= metros.pages - 1} onclick={() => (mIndex = metros.index + 1)} data-testid="metro-next">Next ›</button>
    </div>
  </section>

  <section id="sources">
    <h2>Property price sources by country</h2>
    <p class="note">
      {#each SOURCE_TYPES as t}<span class="badge {t}">{t}</span>{/each}
      Bulk: individual sales to download. Lookup: one search at a time. Aggregate: averages or indices. Paid: fee or agreement.
    </p>
    <div class="controls">
      <input placeholder="Search country, source, licence…" bind:value={sq} data-testid="source-search" />
      <select bind:value={region}><option value="">All regions</option>{#each regions as r}<option>{r}</option>{/each}</select>
      <select bind:value={type} data-testid="source-type"><option value="">All types</option>{#each SOURCE_TYPES as t}<option>{t}</option>{/each}</select>
    </div>
    <div class="scroll"><table>
      <thead><tr>{#each sourceCols as [k, label]}<th onclick={() => sortS(k)}>{label}{sKey === k ? (sDir === 1 ? ' ▲' : ' ▼') : ''}</th>{/each}</tr></thead>
      <tbody>
        {#each sources as s (s.country + s.source)}
          <tr data-testid="source">
            <td>{s.country}</td>
            <td><a href={s.url} target="_blank" rel="noopener noreferrer">{s.source}</a></td>
            <td><span class="badge {s.type}">{s.type}</span></td>
            <td>{s.coverage}</td><td>{s.licence}</td>
          </tr>
        {/each}
      </tbody>
    </table></div>
    <p class="note" data-testid="source-count">{sources.length} of {data.sources.length} sources</p>
  </section>

  <footer class="note">Licences marked "checked" were confirmed at the publisher on 2026-12-25; others need verifying before use. US prices: Zillow Research. The list comes from a search survey and is not exhaustive.</footer>
</main>

<style>
  main { max-width: 1200px; margin: auto; padding: 24px; }
  h1 { margin: 0; } h2 { margin: 0 0 4px; font-size: 1.25rem; }
  .dim, .note { opacity: 0.7; } .note { font-size: 0.85rem; margin: 0 0 12px; }
  nav { display: flex; gap: 18px; margin: 12px 0 8px; } section { margin: 28px 0; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 16px 0; }
  .stat { border: 1px solid color-mix(in srgb, currentColor 18%, transparent); border-radius: 10px; padding: 14px; }
  .stat b { display: block; font-size: 1.5rem; } .stat span { opacity: 0.7; font-size: 0.85rem; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
  input, select, button { font: inherit; padding: 7px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); background: transparent; color: inherit; }
  input { flex: 1; min-width: 220px; } button { cursor: pointer; } button:disabled { opacity: 0.4; cursor: default; }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid color-mix(in srgb, currentColor 14%, transparent); vertical-align: top; }
  th { cursor: pointer; user-select: none; white-space: nowrap; font-size: 0.85rem; opacity: 0.8; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .up { color: #3fb950; } .down { color: #f85149; }
  .badge { display: inline-block; padding: 1px 8px; border-radius: 99px; font-size: 0.75rem; font-weight: 600; color: #0e1116; margin-right: 6px; }
  .Bulk { background: #3fb950; } .Lookup { background: #58a6ff; } .Aggregate { background: #d29922; } .Paid { background: #f85149; }
  .pager { display: flex; gap: 8px; align-items: center; justify-content: flex-end; margin-top: 10px; }
</style>
