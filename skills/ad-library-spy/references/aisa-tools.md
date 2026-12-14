# Pinned AIsa Tools — Competitor Ad Library Spy

Use these verified AIsa MCP tool names directly with `aisa_quote()` and `aisa_run()` — **do not call `aisa_search()` first** unless a tool returns `invalid_arguments` or is unavailable.

Every JSON object below is **one entry inside the `calls` array** passed to `aisa_quote` and `aisa_run`, e.g.:
```json
{
  "calls": [
    {
      "tool": "crawl4ai.meta-ads-library-search",
      "arguments": {
        "body": { "query": "Allbirds", "country": "US", "active_status": "active", "limit": 20 }
      }
    }
  ]
}
```

## 1. Meta Ad Library (Facebook & Instagram)

### `adyntel.meta-ads-library-advertiser` (Best for known brand domains, approx. $0.011/call)
```json
{
  "tool": "adyntel.meta-ads-library-advertiser",
  "arguments": {
    "body": {
      "company_domain": "allbirds.com",
      "country_code": "US"
    }
  }
}
```
- Optional `body` fields: `facebook_url`, `active_status` (`"inactive"` | `"all"`), `media_type` (`"image"` | `"meme"` | `"image_and_meme"` | `"video"`), `continuation_token`.

### `crawl4ai.meta-ads-library-search` (Cheapest keyword / brand search, approx. $0.00165/call)
```json
{
  "tool": "crawl4ai.meta-ads-library-search",
  "arguments": {
    "body": {
      "query": "Allbirds",
      "country": "US",
      "active_status": "active",
      "limit": 20
    }
  }
}
```

### `upspring.advertisers.search` & `upspring.ads.detail` (Deep creative & hook breakdown, approx. $0.005/call)
```json
{
  "tool": "upspring.advertisers.search",
  "arguments": {
    "body": {
      "domain": "allbirds.com",
      "limit": 5
    }
  }
}
```
- Once you have an Upspring ad `id`, call `upspring.ads.detail` (`{"body": {"id": "<ad_id>"}}`) for hook, offer, and landing-page alignment, or `upspring.ads.similar` (`{"body": {"id": "<ad_id>"}}`) for similar competitor creatives.

## 2. TikTok Ad Library

### `tiktok.ad-library.ads.search` (approx. $0.042/call)
Top-level arguments (no `body` wrapper):
```json
{
  "tool": "tiktok.ad-library.ads.search",
  "arguments": {
    "query": "Allbirds"
  }
}
```
- Optional top-level fields: `advertiserName`, `advertiserBusinessId`, `cursor`.

## 3. Google Ads Transparency Center

### `serpapi.google-ads-transparency` (approx. $0.015/call)
Top-level arguments (no `body` wrapper; `engine`, `async`, `output`, `zero_trace` are required):
```json
{
  "tool": "serpapi.google-ads-transparency",
  "arguments": {
    "engine": "google_ads_transparency_center",
    "text": "allbirds.com",
    "async": false,
    "output": "json",
    "zero_trace": false
  }
}
```
- Optional top-level fields: `advertiser_id`, `region`, `creative_format`, `platform`, `start_date`, `end_date`, `num`.

## 4. Landing Page & Domain Resolution

### `web.search` (Resolve official domains when only brand names are given)
```json
{
  "tool": "web.search",
  "arguments": {
    "query": "Brand Name official website"
  }
}
```

### `web.markdown` (approx. $0.014/call — inspect top ad landing pages)
```json
{
  "tool": "web.markdown",
  "arguments": {
    "url": "https://competitor.example/landing-page"
  }
}
```

## Output Handling (Keep Raw Data Out of Context)
Large `aisa_run()` responses automatically save to a workspace file and return only the file path, record count, field list, and sample rows. Do **not** read the full file into chat (`read_file()`, `cat`, or raw stdout dumps). Filter, compute stats, and extract key fields directly from the returned file path with Python or `jq` in `bash`, then generate `.xlsx` via `references/build_xlsx.py` (accepts a JSON spec path or `-` on stdin: `{"sheets":[{"name","headers","rows","formats"?}]}`).

## Fallback Rule
If any pinned tool returns `invalid_arguments`, call `aisa_get_schema()` on that exact tool name once to verify updated fields, re-quote with `aisa_quote()`, and re-run. Never fabricate ad copy, dates, or spend metrics.
