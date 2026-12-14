# Apps launcher

Single-page app that lists every Regno app with its icon, link and summary.

## Phase 1: Static launcher (this change)
- Card grid driven by `apps.json` (name, icon, url, summary), search, dark/light toggle.
- No build step, no AI features, no backend.

## Phase 2: Real data and design system
- Replace placeholder names, URLs, summaries and icons in `apps.json`.
- Adopt the approved themes and tokens from `design/` and the Regno logos.

## Phase 3: Deploy
- Serve the static files alongside the other Regno apps.

## Notes
- No AI features are included, so shadow mode does not apply. If any are added later (e.g. AI-written summaries), they ship in shadow mode first.
- GitHub issues (one per phase, with labels repo:, customer:, agentic, area:, branch:) are not yet opened.
