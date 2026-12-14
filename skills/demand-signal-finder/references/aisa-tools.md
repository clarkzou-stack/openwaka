# Pinned AIsa Tools — Demand Signal Finder

Verified with real calls on 2026-12-08. Use these names and argument shapes directly with `aisa_quote()` and `aisa_run()` — **do not call `aisa_search()` first** unless a tool returns `invalid_arguments` or is unavailable. Prices are the observed per-call charge; always rely on the live quote.

Every JSON object below is **one entry inside the `calls` array**, with only `tool` and `arguments`:
```json
{ "calls": [ { "tool": "get_reddit_search", "arguments": { "query": "calendly alternative", "sort": "relevance", "timeframe": "year", "limit": "25", "trim": "true" } } ] }
```

`scripts/signals.py collect` reads the saved result files of every tool below.

## Reddit

### `get_reddit_search` (~$0.00188/call, 25 threads)
Site-wide thread search. All values are strings.
```json
{ "tool": "get_reddit_search", "arguments": { "query": "calendly alternative", "sort": "relevance", "timeframe": "year", "limit": "25", "trim": "true" } }
```
- `sort`: `relevance`, `new`, `top`, `comment_count`. `timeframe`: `all`, `day`, `week`, `month`, `year`.
- **Use `relevance`** (weekly mode: `new` + `week`). In testing, `"alternative to calendly"` with `sort: "top"` returned 25 of 25 unrelated viral posts (memes, politics), while `"calendly alternative"` with `relevance` returned 25 on-topic threads.
- Plain needs work well: `"best scheduling app booking link"` returned 25 small-business "which app should I use?" threads.
- Returns `posts[]` with `title`, `selftext`, `subreddit`, `score`, `num_comments`, `created_utc`, `url` (the thread link for text posts). No `permalink` in trimmed results; the script uses `url`.

### `get_reddit_post_comments` (~$0.00188/call)
```json
{ "tool": "get_reddit_post_comments", "arguments": { "url": "https://www.reddit.com/r/selfhosted/comments/1vi5qsi/alternative_to_calendly/", "trim": true } }
```
- `trim` is a boolean here. Returns `post` and `comments[]` (`body`, `score`, `created_utc`, `url`, `stickied`, `distinguished`) with nested `replies.items[]`; the script flattens replies and drops moderator / stickied comments.
- One of 8 threads (70 comments on Reddit) returned 0 comments and an empty `post`: report it as "comments unavailable".

## X (Twitter)

### `get_twitter_tweet_advanced_search` (~$0.003/call, ~20 posts per page)
Both `query` and `queryType` are required; all values are strings.
```json
{
  "tool": "get_twitter_tweet_advanced_search",
  "arguments": {
    "query": "(\"calendly alternative\" OR \"alternative to calendly\" OR \"replace calendly\" OR \"instead of calendly\" OR \"switch from calendly\") lang:en -filter:retweets since:2026-11-08 until:2026-12-08",
    "queryType": "Latest"
  }
}
```
- Use quoted demand phrases with `Latest`. A loose query (`calendly (expensive OR pricing OR "looking for" …)`) with `Top` returned 19 posts, almost all marketing threads that mention the tool in passing.
- Even phrase queries return copy-pasted "N GitHub repos that replace X" roundups; the script counts each text once and tags list-style posts as Mention.
- Operators that work: quoted phrases, `OR`, `lang:xx`, `-filter:retweets`, `-filter:replies`, `since:` / `until:` (exclusive), `min_faves:N`.
- Page 2: pass the returned `next_cursor` as `cursor` when `has_next_page` is true.
- Returns `tweets[]` with `text`, `url`, `createdAt`, `likeCount`, `replyCount`, `retweetCount`, `quoteCount`.

## Output Handling
Large `aisa_run()` responses are saved to a workspace file and return its path plus a short summary. Never read the full file into chat. Pass the paths to `scripts/signals.py collect`, which accepts both Waka's saved `aisa_run` files and `aisa call --json` output, and sums the actual spend from them.

## Fallback Rule
If a pinned tool returns `invalid_arguments`, call `aisa_get_schema()` on that exact name once, re-quote and re-run. If a platform has no working tool, mark it **Not checked**.
