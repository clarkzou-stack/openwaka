# Pinned AIsa Tools — Competitor Site Intel

Use these verified AIsa tool names directly with `aisa_quote()` and `aisa_run()` — **do not call `aisa_search()` first** unless a tool returns `invalid_arguments` or `not_found`. Prices are the quotes seen on 2026-12-07; always trust the live `aisa_quote()`.

Every JSON object below is **one entry inside the `calls` array**. Default batch = these 4 calls per domain (about **$0.065 per domain**, **$0.20 for 3 domains**), in one `aisa_quote()` → `aisa_run()`:

```json
{
  "calls": [
    { "tool": "get_semrush_domain_overview", "arguments": { "domain": "plausible.io", "database": "us" } },
    { "tool": "get_semrush_domain_rank_history", "arguments": { "domain": "plausible.io", "database": "us" } },
    { "tool": "post_dataforseo_backlinks_summary_live", "arguments": { "body": [{ "target": "plausible.io", "include_subdomains": true }] } },
    { "tool": "get_semrush_domain_organic_keywords", "arguments": { "domain": "plausible.io", "database": "us" } }
  ]
}
```

Pass bare hostnames (`plausible.io`, no scheme, path or `www.`). `aisa_run()` results come back in call order without the arguments, so `scripts/build_report.py` needs the exact `calls` list you ran to pair each result with its domain.

## 1. Search channel split — `get_semrush_domain_overview` (≈ $0.001)

- `domain`, `database` (lowercase country code, default `us`).
- Returns a `;`-separated text table: `Database;Domain;Rank;Organic Keywords;Organic Traffic;Organic Cost;Adwords Keywords`. `Organic Traffic` = estimated monthly visits from Google organic search in that country; `Organic Cost` = what that traffic would cost in ads (USD); `Adwords Keywords` = keywords the site buys ads on.

## 2. Search trend — `get_semrush_domain_rank_history` (≈ $0.02)

- `domain`, `database` (both required).
- Returns `Rank;Organic Keywords;Organic Traffic;Organic Cost` rows, **monthly, newest first, with no date column**. Report only "latest vs 6 / 12 months earlier" and say dates were not returned. If the latest row and the overview's `Organic Traffic` differ more than 2×, say the estimates disagree and mark that site's search traffic **Unverified**.

## 3. Authority & backlinks — `post_dataforseo_backlinks_summary_live` (≈ $0.024)

- `body` is an array with one object: `{ "target": "<domain>", "include_subdomains": true }`.
- Read `tasks[0].result[0]`: `rank` (0–1000 authority), `backlinks`, `referring_domains`, `referring_main_domains`, `referring_domains_nofollow`, `broken_backlinks`, `backlinks_spam_score`, `first_seen`, `referring_links_tld`.

## 4. Top organic keywords — `get_semrush_domain_organic_keywords` (≈ $0.02)

- `domain`, `database` (both required). Returns up to 20 rows of `Keyword;Position;Search Volume;CPC;Url` (the same keyword can appear twice for two URLs; keep the best position).

## Unavailable data (mark Unverified)

Total all-channel visits, non-search channel mix (direct, referral, social, email, display), and country traffic breakdown are not available in the pinned AIsa toolset (Similarweb tools are no longer published in AIsa). Never invent them; mark all-channel visits, channel mix, and top countries **Unverified (not available)** unless the user explicitly asks you to search AIsa for another data source.

## Output Handling (Keep Raw Data Out of Context)

Large `aisa_run()` responses are saved to a workspace file and return only the path plus a short summary. Never read the full file into chat. Pass the file path and the exact `calls` you ran to `scripts/build_report.py`, which parses every source, builds the workbook and prints a short digest.

## Fallback Rule

If a pinned tool returns `invalid_arguments` or `not_found`, call `aisa_get_schema()` on that exact tool once (or drop the unavailable tool and note the metric **Unverified**), re-quote, and re-run only the valid calls. Never fill a missing metric with a guess.
