// Reads the work plan's Markdown (kept in a private repository) into a plan snapshot (ADR 0006).
// Phases are the "## Phase <key>: ..." sections; items are the table rows whose first cell is "<key>.<n>"; each phase's summary
// is the Goal column of the overview table ("| Phase | Room in tracker | Goal | Depends on |").
import type { PlanData } from './plan.ts';

/** Inline Markdown that has no place in a title: code ticks, bold, links (kept as their text). */
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function parsePlanMarkdown(md: string): PlanData {
  const plan: PlanData = {};
  const summaries = new Map<string, string>();
  let phase: string | null = null;
  let overview = false;

  for (const line of md.split(/\r?\n/)) {
    const heading = /^##\s+Phase\s+([A-Z0-9]+)\s*:/i.exec(line);
    if (heading) { phase = heading[1].toUpperCase(); plan[phase] ??= { summary: '', items: [] }; overview = false; continue; }
    if (/^##\s/.test(line)) { phase = null; overview = /phase overview/i.test(line); continue; }
    if (!line.trim().startsWith('|')) continue;
    const c = cells(line);
    if (overview && c.length >= 3 && /^[A-Z0-9]+$/i.test(c[0])) summaries.set(c[0].toUpperCase(), plain(c[2]));
    if (phase && c.length >= 2 && new RegExp(`^${phase}\\.\\d+$`, 'i').test(c[0])) plan[phase].items.push({ id: c[0].toUpperCase(), title: plain(c[1]) });
  }
  for (const [key, entry] of Object.entries(plan)) entry.summary = summaries.get(key) ?? '';
  return plan;
}
