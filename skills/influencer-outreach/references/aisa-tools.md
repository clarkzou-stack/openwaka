# Pinned AIsa Tools — Influencer Discovery & Outreach

Use these verified AIsa MCP tool names directly with `aisa_quote()` and `aisa_run()` — **do not call `aisa_search()` first** unless a tool returns `invalid_arguments` or is unavailable.

Every JSON object below is **one entry inside the `calls` array** passed to `aisa_quote` and `aisa_run`, e.g.:
```json
{
  "calls": [
    {
      "tool": "post_waveinflu_ai_search",
      "arguments": {
        "body": { "query": "Japan skincare routine creator", "platform": "tiktok", "regions": ["JP"], "limit": 20 }
      }
    }
  ]
}
```

## 1. Discovery Tools

### `post_waveinflu_ai_search` (Primary global creator search, approx. $0.06/call)
Best default for Instagram, TikTok, and YouTube across any region (including JP, BR, DE, US, SEA) with built-in view-count filtering.
```json
{
  "tool": "post_waveinflu_ai_search",
  "arguments": {
    "body": {
      "platform": "tiktok",
      "query": "Japanese skincare routine minimal dermatology",
      "limit": 20,
      "filters": {
        "regions": ["JP"],
        "minFollowers": 10000,
        "maxFollowers": 100000,
        "minPlayCount": 10000
      }
    }
  }
}
```
- `platform` enum: `"instagram"`, `"tiktok"`, `"youtube"`.
- Optional `filters` keys: `regions`, `languages`, `minFollowers`, `maxFollowers`, `minPlayCount`, `maxPlayCount`, `playCountMetric`, `genders`, `creatorTypes`.

### `task_creators.search` (Unified multi-source search, per delivered item)
Use for US/UK cross-source creator discovery or Chinese platforms (`douyin`, `xiaohongshu`, `bilibili`).
```json
{
  "tool": "task_creators.search",
  "arguments": {
    "body": {
      "input": {
        "platform": "youtube",
        "query": "AI productivity tools for founders",
        "creator_countries": ["US"],
        "followers_min": 10000,
        "followers_max": 200000,
        "limit": 15
      }
    }
  }
}
```
- `platform` enum: `"instagram"`, `"tiktok"`, `"youtube"`, `"douyin"`, `"xiaohongshu"`, `"bilibili"`.
- **Important V1 constraint**: `creator_countries` only accepts `["US"]` or `["GB"]` (`maxItems: 1`). For all other countries, either omit `creator_countries` or use `post_waveinflu_ai_search`.

### `post_fastmoss_apis_v1_fastmoss_creator_rank_topecommerce` (TikTok Shop GMV ranking, approx. $0.03/call)
Use specifically for TikTok Shop e-commerce / affiliate creators ranked by sales/GMV.
- Call `aisa_get_schema()` on this tool once before first use if you need exact `date_info` / `creator_category_id` values for the target region.

## 2. Seed-to-Similar Expansion

### `post_waveinflu_similar_creators` (approx. $0.12/call)
```json
{
  "tool": "post_waveinflu_similar_creators",
  "arguments": {
    "body": {
      "platform": "tiktok",
      "target_account": "seed_handle_without_at",
      "limit": 15
    }
  }
}
```

### `influencersclub.creators-similar` (approx. $0.03/call)
Cheaper alternative for finding creators similar to a known reference account. Call `aisa_get_schema()` once if passing extra filters beyond `body.paging.limit`.

## 3. Verification & Email Enrichment (Shortlisted Candidates Only)

### `post_waveinflu_email_lookup` (approx. $0.002/call — cheapest verified email lookup)
```json
{
  "tool": "post_waveinflu_email_lookup",
  "arguments": {
    "body": {
      "profile_url": "https://www.tiktok.com/@creator_handle"
    }
  }
}
```

### `crawl4ai.tiktok-user-profile` (approx. $0.0006/call — ultra-cheap TikTok stats check)
```json
{
  "tool": "crawl4ai.tiktok-user-profile",
  "arguments": {
    "body": {
      "username": "creator_handle"
    }
  }
}
```

### `influencersclub.creators-enrich-raw` (approx. $0.018/call — cross-platform raw profile)
```json
{
  "tool": "influencersclub.creators-enrich-raw",
  "arguments": {
    "body": {
      "platform": "instagram",
      "handle": "creator_handle"
    }
  }
}
```

### `web.markdown` (approx. $0.014/call — cross-check Linktree / bio website)
```json
{
  "tool": "web.markdown",
  "arguments": {
    "url": "https://creator-website.example"
  }
}
```

## Output Handling (Keep Raw Data Out of Context)
Large `aisa_run()` responses automatically save to a workspace file and return only the file path, record count, field list, and sample rows. Do **not** read the full file into chat (`read_file()`, `cat`, or raw stdout dumps). Filter, extract key fields, and compute stats directly from the returned file path with Python or `jq` in `bash`, then generate `.xlsx` via `references/build_xlsx.py` (accepts a JSON spec path or `-` on stdin: `{"sheets":[{"name","headers","rows","formats"?}]}`).

## Fallback Rule
If any pinned tool returns `invalid_arguments`, call `aisa_get_schema()` on that exact tool name once to inspect the updated parameter schema, re-quote with `aisa_quote()`, and re-run. Never fall back to guessing data.
