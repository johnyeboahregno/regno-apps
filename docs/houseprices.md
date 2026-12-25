# /houseprices

A signed-in page at `apps.regno.ai/houseprices`, linked from the launcher as **House Prices**.

- **US metro prices:** Zillow Research ZHVI (typical home value) and ZORI (typical rent), metro level, with year-on-year change. Searchable, sortable, paged (25/50/100).
- **Sources by country:** about 46 property price sources from a 2026-12-25 search survey, typed Bulk / Lookup / Aggregate / Paid, with coverage, licence and link. Filter by region and type.

## Data

`src/lib/houseprices/data.json` is generated outside this repo by `~/projects/real-estate-data` (`fetch_datasets.py` downloads the Zillow CSVs; the source list is in `build_page.py`). It is checked at start-up by `parseHousePrices` (`src/lib/houseprices/houseprices.ts`). To refresh: re-run the fetcher, regenerate `data.json`, open a PR.

## Licences

Zillow Research data is shown with attribution; its terms for redistribution have not been verified. The page sits behind Sign in with Regno like every other page. Source licences marked "checked" were confirmed at the publisher; the rest are unverified.

## Tests

`tests/unit/houseprices.test.ts` (data and helpers), `tests/e2e/houseprices.spec.ts` (HP-1, HP-2), and the launcher host list in `tests/unit/apps.test.ts`.
