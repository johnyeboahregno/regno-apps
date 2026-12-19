// Reads the work plan's Markdown (kept in a private repository) into a plan snapshot (ADR 0006).
// Phases are the "## Phase <key>: ..." sections; items are the table rows whose first cell is "<key>.<n>"; each phase's summary
// is the Goal column of the overview table ("| Phase | … | Goal | Depends on |") and its dependencies the phase keys named in the
// Depends on column ("1, 2 (hub)" → 1 and 2; "—" → none). Columns are found by their headings.
import type { PlanData } from './plan.ts';

/** Inline Markdown that has no place in a title: code ticks, bold, links (kept as their text). */
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function parsePlanMarkdown(md: string): PlanData {
  const plan: PlanData = {};
  const summaries = new Map<string, string>();
  const deps = new Map<string, string>();
  let phase: string | null = null;
  let overview = false;
  let goalCol = 2;
  let depsCol = 3;

  for (const line of md.split(/\r?\n/)) {
    const heading = /^##\s+Phase\s+([A-Z0-9]+)\s*:/i.exec(line);
    if (heading) { phase = heading[1].toUpperCase(); plan[phase] ??= { summary: '', items: [] }; overview = false; continue; }
    if (/^##\s/.test(line)) { phase = null; overview = /phase overview/i.test(line); continue; }
    if (!line.trim().startsWith('|')) continue;
    const c = cells(line);
    if (overview && /^phase$/i.test(c[0])) {
      const find = (re: RegExp, fallback: number) => { const i = c.findIndex((h) => re.test(h)); return i >= 0 ? i : fallback; };
      goalCol = find(/^goal$/i, 2);
      depsCol = find(/^depends/i, 3);
      continue;
    }
    if (overview && c.length > goalCol && /^[A-Z0-9]+$/i.test(c[0])) {
      summaries.set(c[0].toUpperCase(), plain(c[goalCol]));
      deps.set(c[0].toUpperCase(), c[depsCol] ?? '');
    }
    if (phase && c.length >= 2 && new RegExp(`^${phase}\\.\\d+$`, 'i').test(c[0])) plan[phase].items.push({ id: c[0].toUpperCase(), title: plain(c[1]) });
  }
  for (const [key, entry] of Object.entries(plan)) {
    entry.summary = summaries.get(key) ?? '';
    // Only words that are phase keys count, so a note such as "(hub)" is ignored.
    const named = (deps.get(key) ?? '').toUpperCase().match(/[A-Z0-9]+/g) ?? [];
    entry.dependsOn = [...new Set(named.filter((k) => k in plan && k !== key))];
  }
  return plan;
}
