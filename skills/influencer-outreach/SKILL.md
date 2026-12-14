---
name: influencer-outreach
description: Find, vet, and shortlist creators on TikTok, Instagram, or YouTube using built-in AIsa creator data, verify public contact emails, build a ready-to-use Excel shortlist and summary doc, and optionally draft personalized Gmail outreach with approval before sending. Use when asked to find influencers, KOLs, creators, TikTok Shop affiliates, or prepare creator outreach and rate evaluation.
allowed-tools: aisa_quote aisa_run aisa_get_schema aisa_search bash write_file read_file publish_doc send_file
---

# Influencer Discovery & Outreach

Find, vet, and shortlist creators with verified AIsa data — zero external OAuth required to run discovery and produce deliverables. Optionally draft personalized outreach emails if the team has Gmail connected.

Read `references/aisa-tools.md` for pinned AIsa tool names and exact argument shapes, `references/practice-tips.md` for practitioner screening and pricing heuristics, and `references/build_xlsx.py` for the Excel builder script.

## Budget & Scope

- **Hard user caps**: Treat any user-stated creator count, follower/view filter, USD spend limit, or exclusion (e.g. "no outreach drafts") as a hard ceiling—never exceed the cap or run excluded steps.
- **Defaults when unspecified**: `10` vetted creators, max `$0.50` total AIsa spend.
- **Upfront estimate & consolidated approval**: Estimate total AIsa spend (discovery + shortlisted vetting/email lookup) before calling `aisa_run()`; if projected spend exceeds the user's cap, stop and ask or trim enrichment to stay strictly under budget. Combine discovery into **one** `aisa_quote()` → `aisa_run()` batch (`limit <= 2×` target count, max `20`), and combine all shortlisted enrichment/email calls (capped at target count) into **at most one** `aisa_quote()` → `aisa_run()` batch (up to 20 calls)—never split into repeated small approvals.
- **Minimal calls**: Prefer the fewest calls that answer the request; don't re-search or re-fetch what you already have.
- **Stop & deliver**: Once the budget or target-count cap is reached, stop collecting immediately, deliver with collected data, and mark unchecked rows/emails as **Unverified** (`Discovery Candidates (Unvetted)`).

## Core Rules

1. **Skip `aisa_search()` for pinned tools.** Call `aisa_quote()` then `aisa_run()` directly with the exact tool names and parameter shapes in `references/aisa-tools.md`. Only call `aisa_get_schema()` or `aisa_search()` if a pinned call returns `invalid_arguments` or an unrecognized tool error.
2. **Zero fabricated metrics, vetting claims, or emails.**
   - Every numeric claim (followers, average views, engagement rate, GMV) must include its **source platform/tool** and **collection date**.
   - Never copy a platform's self-reported database total as verified cross-source coverage.
   - **Never label discovery-only rows as "vetted".** If only the discovery search ran (no recency/profile check or independent site check), explicitly label rows as **Discovery Candidates (Unvetted)** and track **Content Language Match**, **30-Day Activity Status**, and **Email Verification Level** (`Independently verified on external site` vs. `Present in API + bio (not independently opened)` vs. `Not public`) as separate evidence columns.
   - Keep the raw API `region` field verbatim, and flag when a creator's content language differs from the target market language so buyers can verify actual audience fit.
   - Never guess or synthesize creator email addresses. If unverified, leave the email cell blank and note `"Unverified / not public"`.
3. **Never send outreach without explicit approval.** Only if the user wants outreach (never when excluded) and Gmail is connected, draft personalized emails and request confirmation before sending.
4. **Keep raw data out of context & script the spreadsheet.**
   - If `aisa_run()` returns a file path and summary, **do not read the full file into chat/context** (never open it with `read_file()`, `cat`, or raw JSON stdout dumps). Use Python or `jq` in `bash` directly on that file to filter, deduplicate, compute stats, and extract only key fields (`handle`, `display_name`, `platform`, `profile_url`, `region`, `language`, `followers`, `avg_views`, `likes`, `comments`, `bio`, `bio_links`, `email`, `latest_post_date`), printing at most a compact 1-line-per-creator digest (`<= 2 KB`, truncating bios in stdout while keeping full values on disk).
   - `web_fetch` returns full page content inline into context; prefer `web.markdown` inside the single batched `aisa_run()` enrichment call when budget allows (so large pages stay on disk and Python extracts emails/links). If budget requires `web_fetch`, use `format: "text"` only for creators still missing an email and never re-echo full page text.
   - Generate `.xlsx` with Python (`openpyxl`) directly from the on-disk result files using `references/build_xlsx.py` — **never write Excel rows cell-by-cell in model output** (pass only your short per-handle judgment notes such as tier, fit reason, and flags into the script).
   - Merge `bash` work into as few calls as possible (e.g. filter/extract together; merge enrichment, generate `.xlsx`, and verify sheets/row counts/formulas together).

## Workflow

### Step 1: Confirm Brief (or proceed with stated defaults)
Extract from the user's request (respecting user caps or defaults above):
- **Platform(s)**: TikTok, Instagram, YouTube (or TikTok Shop e-commerce)
- **Market / Country & Language** (e.g. Japan / `JP`, Brazil / `BR`, US / `US`)
- **Niche / Product**, **target count** (default `10`, hard ceiling if specified), and **budget / exclusions**
- **Size / Quality criteria**: follow user follower/view bounds strictly; otherwise apply the optional practitioner benchmarks in `references/practice-tips.md` (labeled as defaults, never silently overridden).

If the request already names niche, platform, and market, start discovery immediately without unnecessary back-and-forth.

### Step 2: Discover Candidates (Cheap & Direct First)
Pick the pinned discovery tool from `references/aisa-tools.md` matching the brief and run **one** quoted batch:
- **Global / Regional TikTok, Instagram, or YouTube discovery**: `post_waveinflu_ai_search` (supports `regions`, `languages`, `minFollowers`, `maxFollowers`, `minPlayCount`).
- **US / UK cross-source discovery or Chinese platforms (`douyin`, `xiaohongshu`, `bilibili`)**: `task_creators.search` (`creator_countries` only accepts `["US"]` or `["GB"]`; omit for other regions).
- **TikTok Shop e-commerce GMV creators**: `post_fastmoss_apis_v1_fastmoss_creator_rank_topecommerce`.
- **Seed-to-similar expansion** (when given 1–3 benchmark creators): `influencersclub.creators-similar` or `post_waveinflu_similar_creators`.

If `aisa_run()` returns a file path and summary, run a `bash` Python/`jq` command directly on that file to deduplicate by `(normalized handle, platform)`, apply follower/view filters, and print a compact 1-line-per-creator digest (`<= 2 KB`) to pick the shortlist (up to target count).

### Step 3: Vet Quality & Cross-Verify Contact Emails
For the top shortlisted candidates only (up to target count and within remaining budget), batch needed paid lookups into **one** `aisa_quote()` → `aisa_run()` call:
1. Check recency (active within 30 days), average views vs. follower count, content relevance, and red flags (pure AI-voice/slideshow farms, bot comments, or direct competitor founders — flag competitors as `"Exclude — competitor"`).
2. Enrich only shortlisted candidates using:
   - `post_waveinflu_email_lookup` (~`$0.002`/creator) for contact email lookup from profile URL.
   - `crawl4ai.tiktok-user-profile` (~`$0.0006`/creator) or `influencersclub.creators-enrich-raw` (~`$0.018`/creator) when profile metrics need confirmation.
   - `web.markdown` (~`$0.014`/call, preferred inside the batch so large pages stay on disk) or `web_fetch` (`format: "text"`, only when budget is tight) on the creator's public bio link / Linktree / website to cross-verify business email.
3. Deduplicate by normalized handle + platform and extract emails/activity directly from the returned file(s) in Python without reading raw JSON into chat.

### Step 4: Deliver Decision-Ready Assets
Produce deliverables in the user's language:
1. **Editable Excel Shortlist (`.xlsx`)** built directly from the on-disk AIsa result files via Python (`openpyxl`) using `python3 <skill-dir>/references/build_xlsx.py <spec.json|-> outputs/influencer-shortlist.xlsx` (merge only your short per-handle tier/fit/flags notes in Python; never write full rows cell-by-cell in model output), then verify sheet names/row counts/formulas in the same `bash` call and attach with `send_file()`: Pass a formula only as `{"formula": "=COUNTA(...)"}`; every other value is written as plain text, so source text starting with `=`/`+`/`-`/`@` never runs.
   - **Sheet 1 (`Shortlist`)**: Priority Tier (`High` / `Medium` / `Watch` / `Exclude`), Handle, Display Name, Platform, Profile URL, Region, Content Language, Followers, Avg Views (real value only; blank if unavailable), Engagement Rate (formula when likes+comments+views exist), 30-Day Activity Evidence, Public Email (verified only; blank if none), Email Verification Level, Fit Reason (specific to recent content), Red Flags / Notes, Source & Collection Date, Outreach Status (`Pending`).
   - **Sheet 2 (`Summary`)**: Formula-driven counts by stage (`Discovery Candidates` vs `Vetted Shortlist` — never count unvetted discovery rows as vetted), Tier, Email Verification Level, and Language Match + total AIsa cost spent + exact screening rules applied.
2. **Waka Doc (`publish_doc()`)**: Only for 15+ creators or when explicitly requested; pass `outputs/influencer-shortlist.xlsx` in `attachments` so Doc readers can download it directly.

## Chat Reply Format

Keep the final chat message short and phone-readable, in the **user's language**. Put full metrics, fit notes, and screening tables in Excel/Doc—never paste long write-ups into chat:
- **Line 1**: What was delivered — Excel filename (and Doc link if created), creator count (vetted vs. unvetted), verified email count, and actual AIsa spend.
- **3–5 one-line bullets**: Top picks (handle + 1-line fit) plus key exclusions/risks or **Unverified** items.
- **Final line**: One natural next step (e.g. asking which creators to draft outreach for—omit if excluded—or offering CPM rate evaluation via `references/practice-tips.md`).
