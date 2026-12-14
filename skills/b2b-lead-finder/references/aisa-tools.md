# Pinned AIsa Tools — B2B & Local Lead Finder

Use these verified AIsa MCP tool names directly with `aisa_quote()` and `aisa_run()` — **do not call `aisa_search()` first** unless a tool returns `invalid_arguments` or is unavailable.

Every JSON object below is **one entry inside the `calls` array** passed to `aisa_quote` and `aisa_run`, e.g.:
```json
{
  "calls": [
    {
      "tool": "serpapi.google-local",
      "arguments": { "engine": "google_local", "q": "outdoor gear distributor", "location": "Munich, Germany", "gl": "de", "hl": "en" }
    }
  ]
}
```

## 1. Prospect Discovery

### `serpapi.google-local` (Local businesses, dealers, distributors, approx. $0.015/call)
Top-level arguments (no `body` wrapper; `engine: "google_local"` and `q` are required):
```json
{
  "tool": "serpapi.google-local",
  "arguments": {
    "engine": "google_local",
    "q": "outdoor gear distributor",
    "location": "Munich, Germany",
    "gl": "de",
    "hl": "en"
  }
}
```
- Returns `local_results` with business name, rating, reviews, address, phone, website, and category.

### `task_company.search` (Multi-source B2B company search, approx. $0.058/call)
Use for SaaS, manufacturing, or B2B firms filtered by country, industry, employee band, or tech stack.
```json
{
  "tool": "task_company.search",
  "arguments": {
    "body": {
      "input": {
        "keywords": ["outdoor gear", "camping equipment"],
        "countries": ["DE"],
        "limit": 10
      }
    }
  }
}
```
- Optional `body.input` keys: `industries`, `employee_ranges`, `technologies`, `countries` (ISO 3166-1 alpha-2 codes like `"US"`, `"DE"`, `"BR"`).

## 2. Website & Email Enrichment

### `web.markdown` (approx. $0.014/call — inspect prospect site / contact page first)
```json
{
  "tool": "web.markdown",
  "arguments": {
    "url": "https://prospect-company.example/contact"
  }
}
```

### `hunter.domain-search` (approx. $0.024/call — list verified emails for a company domain)
```json
{
  "tool": "hunter.domain-search",
  "arguments": {
    "body": {
      "domain": "prospect-company.example",
      "limit": 10
    }
  }
}
```
- Both `domain` and `limit` are required inside `body`. Optional: `department`, `seniority`, `type`.

### `hunter.email-finder` (approx. $0.024/call — find email for a specific decision-maker)
```json
{
  "tool": "hunter.email-finder",
  "arguments": {
    "body": {
      "domain": "prospect-company.example",
      "full_name": "Jane Doe"
    }
  }
}
```

### `leadmagic.people-email-find` (approx. $0.025/call — alternative person email lookup)
```json
{
  "tool": "leadmagic.people-email-find",
  "arguments": {
    "body": {
      "domain": "prospect-company.example",
      "full_name": "Jane Doe"
    }
  }
}
```

## 3. Official Registry Verification (Brazil)

### `get_cnpja_office_lookup` (approx. $0.029/call — Brazil CNPJ official company profile)
Top-level arguments (no `body` wrapper; 14-digit `taxId` required):
```json
{
  "tool": "get_cnpja_office_lookup",
  "arguments": {
    "taxId": "33000167000101"
  }
}
```

## 4. Decision Makers & Work Emails

### `post_apollo_mixed_people_api_search` (approx. $0.012/call — people at a company by title)
Top-level arguments (no `body` wrapper; bracketed keys are literal). One call per company domain:
```json
{
  "tool": "post_apollo_mixed_people_api_search",
  "arguments": {
    "q_organization_domains_list[]": ["typeform.com"],
    "person_titles[]": ["founder", "co-founder", "chief executive officer", "chief marketing officer", "vp marketing", "head of marketing", "marketing director"],
    "include_similar_titles": true,
    "per_page": 25
  }
}
```
- Returns `data.people[]` with `id` (Apollo person id), `first_name`, `last_name_obfuscated`, `title`, `has_email`, `organization.name`. No email or full name — pass the `id` to `post_apollo_people_match`.
- Results can include stale duplicates (two people with the same C-level title); pick one and let the match result confirm the current title.

### `post_apollo_people_match` (approx. $0.0198/call — reveal one person's work email)
```json
{
  "tool": "post_apollo_people_match",
  "arguments": {
    "body": { "id": "<Apollo person id from the search>" }
  }
}
```
- Returns `data.person` with `name`, `title`, `seniority`, `linkedin_url`, `email`, `email_status` (`verified`, `extrapolated`, `guessed`, `unavailable`, …), `email_domain_catchall`, `employment_history`, and `organization` (`name`, `primary_domain`, `estimated_num_employees`).
- `body` also accepts `first_name` + `last_name` + `domain` or `linkedin_url` when you already know the person. Leave `reveal_phone_number` and the waterfall flags unset.

### `findymail.search-employees` (approx. $0.0198 per contact returned, max 3 — fallback people finder)
```json
{
  "tool": "findymail.search-employees",
  "arguments": {
    "body": { "website": "typeform.com", "job_titles": ["Founder", "Head of Marketing"], "count": 3 }
  }
}
```
- Returns `data[]` with `name`, `jobTitle`, `linkedinUrl`, `companyName`. No emails. The quote is an upper bound (`count` × price).

### `blitzapi.people-email-find` (upper bound $0.001/call, $0 when nothing is found — fallback email finder)
```json
{
  "tool": "blitzapi.people-email-find",
  "arguments": {
    "body": { "person_linkedin_url": "https://www.linkedin.com/in/<handle>" }
  }
}
```
- Returns `data.found`, `data.email`, `data.all_emails`. Use the `https://` form of the `linkedin_url` from the match result. Mark any email from here **Unverified (fallback finder)**.

## Output Handling (Keep Raw Data Out of Context)
Large `aisa_run()` responses automatically save to a workspace file and return only the file path, record count, field list, and sample rows. Do **not** read the full file into chat (`read_file()`, `cat`, or raw stdout dumps). Filter, deduplicate, and extract key fields directly from the returned file path with Python or `jq` in `bash`, then generate `.xlsx` via `references/build_xlsx.py` (accepts a JSON spec path or `-` on stdin: `{"sheets":[{"name","headers","rows","formats"?}]}`). For the decision-maker path, run it with `--contacts plan.json` (plan format in the script's docstring) so it reads people and emails from the saved `post_apollo_people_match` results itself.

## Fallback Rule
If any pinned tool returns `invalid_arguments`, call `aisa_get_schema()` on that exact tool name once to inspect the updated schema, re-quote with `aisa_quote()`, and re-run. Never fabricate contact emails or company registrations.
