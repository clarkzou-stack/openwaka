# Pinned AIsa Tools — Keyword & Niche Research

Use these verified AIsa tool names directly with `aisa_quote()` and `aisa_run()` — **do not call `aisa_search()` first** unless a tool returns `invalid_arguments` or is unavailable.

Every JSON object below is **one entry inside the `calls` array** passed to `aisa_quote` and `aisa_run`. All five are DataForSEO tools: arguments go in a `body` array holding **exactly one task object**.

Prices: quotes are conservative estimates (`mayExceedEstimate: true`); the charge is settled from the data actually returned and was far lower in the verified run. Plan the budget on quotes, report spend from `costUsd` / `spentMicros`.

| Tool | Quote | Charged in verified run |
| --- | --- | --- |
| `post_dataforseo_labs_google_keyword_overview_live` | ~$0.084 | $0.0125 (4 keywords) |
| `post_dataforseo_labs_google_keyword_suggestions_live` | ~$0.132 | $0.018 (`limit` 50) |
| `post_dataforseo_keywords_trends_explore_live` | ~$0.0012 | $0.0012 |
| `post_dataforseo_serp_google_organic_live` | ~$0.05 | $0.002 per keyword |
| `post_dataforseo_backlinks_bulk_ranks_live` | ~$0.06 | $0.0248 (21 domains) |

Markets: `location_code` is the Google Ads geo target ID and `language_code` an ISO code. Verified: `2840` (United States) with `"en"`. Others follow the same IDs, e.g. `2826` United Kingdom, `2124` Canada, `2036` Australia, `2276` Germany, `2250` France, `2076` Brazil, `2356` India, `2392` Japan.

## 1. Demand

### `post_dataforseo_labs_google_keyword_overview_live` (seeds or keywords to compare, up to ~20)
```json
{
  "tool": "post_dataforseo_labs_google_keyword_overview_live",
  "arguments": { "body": [{ "keywords": ["ai headshot generator", "ai headshot", "headshot generator"], "location_code": 2840, "language_code": "en" }] }
}
```
- Per item: `keyword`, `keyword_info.search_volume` (monthly Google searches), `keyword_info.cpc` (USD), `keyword_info.competition_level` (ads competition), `keyword_info.search_volume_trend.{monthly,quarterly,yearly}` (% change), `keyword_info.monthly_searches[]`, `keyword_properties.keyword_difficulty` (0–100), `search_intent_info.main_intent`.

### `post_dataforseo_labs_google_keyword_suggestions_live` (long-tail ideas that contain the seed)
```json
{
  "tool": "post_dataforseo_labs_google_keyword_suggestions_live",
  "arguments": { "body": [{ "keyword": "headshot generator", "location_code": 2840, "language_code": "en", "limit": 50, "include_seed_keyword": true, "order_by": ["keyword_info.search_volume,desc"] }] }
}
```
- Same item fields as overview; the seed comes back in `seed_keyword_data`; `total_count` is how many ideas exist beyond `limit`.
- Use a short seed ("headshot generator") to catch both "ai headshot generator" and "free headshot generator" variants.

### `post_dataforseo_keywords_trends_explore_live` (relative interest, up to 5 terms)
```json
{
  "tool": "post_dataforseo_keywords_trends_explore_live",
  "arguments": { "body": [{ "keywords": ["ai headshot generator", "ai headshot", "headshot generator"], "location_code": 2840, "time_range": "past_12_months" }] }
}
```
- `items[0].averages` (one per keyword) and weekly `items[0].data[].values` are **relative 0–100 interest, not searches**. `time_range`: `past_30_days`, `past_90_days`, `past_12_months`, `past_5_years`.

## 2. Competition

### `post_dataforseo_serp_google_organic_live` (live Google top 10, one keyword per call)
```json
{
  "tool": "post_dataforseo_serp_google_organic_live",
  "arguments": { "body": [{ "keyword": "free ai headshot generator", "location_code": 2840, "language_code": "en", "depth": 10 }] }
}
```
- `items[]` with `type: "organic"` carry `rank_group` (position), `title`, `website_name`, `breadcrumb`. `item_types` lists other blocks on the page (`ai_overview`, `people_also_ask`, `discussions_and_forums`, …).
- Pitfall: `domain`/`url` can come back as `google.com` / `https://google.com/goto?url=…` redirects. The real site is in `breadcrumb`; `keyword_report.py` reads it from there.

### `post_dataforseo_backlinks_bulk_ranks_live` (authority of every ranking domain, up to 1,000 per call)
```json
{
  "tool": "post_dataforseo_backlinks_bulk_ranks_live",
  "arguments": { "body": [{ "targets": ["aipassportphotos.com", "techpilot.ai", "reddit.com"], "rank_scale": "one_hundred" }] }
}
```
- `items[]`: `{ "target", "rank" }`, rank 0–100 from DataForSEO's backlink index. Call it "authority (DataForSEO rank)"; it is not Moz DA or Ahrefs DR.
- Build `targets` with `python3 <skill-dir>/references/keyword_report.py domains <serp-result.json>`.

## Output Handling (Keep Raw Data Out of Context)
Large `aisa_run()` results are saved to `drafts/aisa/<uuid>.json` and only the path and a summary come back. Small results (often the authority call) come back inline: save that inline JSON verbatim with `write_file` to `drafts/aisa/<name>.json` so the scripts can read it. Then use `keyword_report.py digest` / `domains` / `build` on the files; never `cat` or `read_file` the raw results.

## Fallback Rule
If any pinned tool returns `invalid_arguments`, call `aisa_get_schema()` on that exact tool name once, re-quote with `aisa_quote()`, and re-run. A task inside `data.tasks[]` with `status_code` other than `20000` returned no data: say so for that keyword, never fill it in.
