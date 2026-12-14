#!/usr/bin/env python3
"""Build the competitor site report (.xlsx) from one saved aisa_run result.

Usage: python3 build_report.py <spec.json|-> <out.xlsx>

spec = {
  "own": "mysite.com",                 # optional: the user's own domain
  "calls": [{"tool": ..., "arguments": ...}, ...],  # the exact calls passed to aisa_run, same order
  "result": "/path/to/saved/aisa_run.json",          # aisa_run file ({"calls": [...]}) or CLI output ({"results": [...]})
  "collected": "YYYY-MM-DD",
  "notes": ["short Unverified / caveat lines", ...]
}
Prints a compact per-domain digest (no raw rows). Every cell is written as data, so page text that
starts with = + - @ can never run as a formula.
"""
import csv, io, json, sys
from collections import defaultdict
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

SIMILARWEB, OVERVIEW, HISTORY = "get_similarweb_traffic_engagement", "get_semrush_domain_overview", "get_semrush_domain_rank_history"
BACKLINKS, KEYWORDS = "post_dataforseo_backlinks_summary_live", "get_semrush_domain_organic_keywords"


def target(args):
    body = args.get("body")
    if isinstance(body, list) and body:
        return body[0].get("target")
    return args.get("domain") or args.get("target")


def semrush_rows(text):
    return list(csv.DictReader(io.StringIO(text or ""), delimiter=";")) if isinstance(text, str) else []


def num(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def collect(spec):
    with open(spec["result"], encoding="utf-8") as f:
        saved = json.load(f)
    results = saved.get("calls") or saved.get("results") or []
    if len(results) != len(spec["calls"]):
        sys.exit(f"result has {len(results)} calls but spec lists {len(spec['calls'])}; pass the exact aisa_run calls")
    by_domain = defaultdict(dict)
    spent = 0.0
    for call, res in zip(spec["calls"], results):
        ok = res.get("ok", res.get("successful"))
        cost = res.get("costUsd")
        spent += cost if isinstance(cost, (int, float)) else (res.get("customer_cost_micros_usd") or 0) / 1e6
        by_domain[target(call["arguments"])][call["tool"]] = (call["arguments"], res.get("data") if ok else None)
    return by_domain, spent


def change(latest, earlier):
    return None if not latest or not earlier else round(latest / earlier - 1, 3)


def build(spec, out_path):
    by_domain, spent = collect(spec)
    collected, own = spec.get("collected", ""), spec.get("own")
    overview, channels, trend, keywords, backlinks, digest = [], [], [], [], [], []
    seen_kw = defaultdict(dict)
    for domain, tools in by_domain.items():
        role = "Yours" if domain == own else "Competitor"
        args, sw = tools.get(SIMILARWEB, ({}, None))
        visits = month = None
        if isinstance(sw, dict) and sw.get("data"):
            visits, month = sw["data"][-1].get("visits"), sw["data"][-1].get("date", "")[:7]
        ov = (semrush_rows(tools.get(OVERVIEW, ({}, None))[1]) or [{}])[0]
        hist = [num(r.get("Organic Traffic")) for r in semrush_rows(tools.get(HISTORY, ({}, None))[1])]
        org = num(ov.get("Organic Traffic"))
        latest = hist[0] if hist else None
        flag = "Estimates disagree: overview vs latest history row" if org and latest and max(org, latest) > 2 * min(org, latest) else ""
        bl_data = tools.get(BACKLINKS, ({}, None))[1]
        bl = (((bl_data or {}).get("tasks") or [{}])[0].get("result") or [{}])[0] if isinstance(bl_data, dict) else {}
        sources = "Similarweb (worldwide, main domain); Semrush (US); DataForSEO" if visits else "Semrush (US); DataForSEO"
        overview.append([domain, role, round(visits) if visits else "Not checked", month or "", org, num(ov.get("Organic Keywords")),
                         num(ov.get("Organic Cost")), num(ov.get("Adwords Keywords")), change(latest, hist[6] if len(hist) > 6 else None),
                         change(latest, hist[12] if len(hist) > 12 else None), bl.get("rank"), bl.get("referring_domains"), flag,
                         sources, collected])
        channels += [[domain, "All channels (worldwide)", "Visits", round(visits) if visits else "Unverified", month or "", "Similarweb" if visits else "Not available"],
                     [domain, "Organic search (US)", "Estimated monthly visits", org, "latest", "Semrush"],
                     [domain, "Paid search (US)", "Keywords with ads", num(ov.get("Adwords Keywords")), "latest", "Semrush"],
                     [domain, "Direct, referral, social, email, display", "Share of visits", "Unverified", "", "Not available"]]
        trend.append([domain] + [hist[i] if i < len(hist) else None for i in range(13)])
        rows = sorted(semrush_rows(tools.get(KEYWORDS, ({}, None))[1]), key=lambda r: num(r.get("Position")) or 999)
        for r in rows:
            kw = r.get("Keyword", "").strip().lower()
            if kw and kw not in seen_kw[domain]:
                seen_kw[domain][kw] = r
        backlinks.append([domain, bl.get("rank"), bl.get("backlinks"), bl.get("referring_domains"), bl.get("referring_main_domains"),
                          bl.get("referring_domains_nofollow"), bl.get("broken_backlinks"), bl.get("backlinks_spam_score"),
                          (bl.get("first_seen") or "")[:10],
                          ", ".join(f".{k} {v}" for k, v in list((bl.get("referring_links_tld") or {}).items())[:5]), "DataForSEO", collected])
        top_urls = defaultdict(int)
        for r in seen_kw[domain].values():
            top_urls[r.get("Url", "").split("://")[-1]] += 1
        page, hits = max(top_urls.items(), key=lambda x: x[1]) if top_urls else ("", 0)
        digest.append(f"{domain} [{role}] visits={overview[-1][2]} {month or ''} | US organic={org} kw={ov.get('Organic Keywords')} ads_kw={ov.get('Adwords Keywords')}"
                      f" | 6row={overview[-1][8]} 12row={overview[-1][9]} | rank={bl.get('rank')} ref_domains={bl.get('referring_domains')}"
                      f" backlinks={bl.get('backlinks')} | top page {page} ({hits}/{len(seen_kw[domain])} kw){' | ' + flag if flag else ''}")
    domains_by_kw = defaultdict(list)
    for domain, kws in seen_kw.items():
        for kw, r in kws.items():
            domains_by_kw[kw].append(f"{domain} #{r.get('Position')}")
    for domain, kws in seen_kw.items():
        for kw, r in kws.items():
            others = [d for d in domains_by_kw[kw] if not d.startswith(domain + " ")]
            keywords.append([domain, r.get("Keyword"), num(r.get("Position")), num(r.get("Search Volume")), num(r.get("CPC")),
                             r.get("Url"), "; ".join(others), "Semrush (US)", collected])
    shared = sorted(k for k, v in domains_by_kw.items() if len(v) > 1)
    digest.append("shared keywords: " + "; ".join(f"{k} ({', '.join(domains_by_kw[k])})" for k in shared))
    digest.append(f"AIsa spend: ${spent:.4f}")

    sheets = [
        ("Overview", ["Domain", "Role", "Monthly visits", "Month", "US organic search visits (est.)", "US organic keywords",
                      "Organic traffic value (USD/mo)", "US keywords with ads", "Search trend vs 6 months earlier",
                      "Search trend vs 12 months earlier", "Authority rank (0-1000)", "Referring domains", "Check", "Sources", "Collected"],
         overview, {"C": "#,##0", "E": "#,##0", "F": "#,##0", "G": "$#,##0", "I": "0%", "J": "0%", "L": "#,##0"}),
        ("Channels", ["Domain", "Channel", "Metric", "Value", "Period", "Source"], channels, {"D": "#,##0"}),
        ("Search Trend", ["Domain"] + ["Latest"] + [f"{i} months earlier" for i in range(1, 13)], trend,
         {get_column_letter(i): "#,##0" for i in range(2, 15)}),
        ("Keywords", ["Domain", "Keyword", "Position", "US monthly searches", "CPC (USD)", "Ranking page", "Also ranking", "Source", "Collected"],
         keywords, {"D": "#,##0", "E": "0.00"}),
        ("Backlinks", ["Domain", "Authority rank (0-1000)", "Backlinks", "Referring domains", "Referring main domains",
                       "Nofollow referring domains", "Broken backlinks", "Spam score", "First seen", "Top referring TLDs", "Source", "Collected"],
         backlinks, {"C": "#,##0", "D": "#,##0", "E": "#,##0", "F": "#,##0", "G": "#,##0"}),
        ("Notes", ["Note"], [[f"Collected {collected}. AIsa spend ${spent:.4f}."],
                             ["Search history rows are monthly, newest first; the source returns no dates."],
                             ["Search figures are Semrush US estimates; authority and backlinks are DataForSEO estimates."]]
         + [[n] for n in spec.get("notes", [])], {}),
    ]
    wb = Workbook()
    wb.remove(wb.active)
    hfont, bfont, hfill = Font(name="Arial", bold=True, color="FFFFFF"), Font(name="Arial"), PatternFill("solid", fgColor="1F4E78")
    for name, headers, rows, fmts in sheets:
        ws = wb.create_sheet(title=name)
        ws.append(headers)
        for c in ws[1]:
            c.font, c.fill, c.alignment = hfont, hfill, Alignment(vertical="center", wrap_text=True)
        for row in rows:
            ws.append([None if v in ("", None) else v for v in row])
            for c in ws[ws.max_row]:
                if isinstance(c.value, str) and c.value[:1] in "=+-@":
                    c.data_type = "s"
                c.font, c.alignment = bfont, Alignment(vertical="top", wrap_text=True)
                if (fmt := fmts.get(get_column_letter(c.column))):
                    c.number_format = fmt
        ws.freeze_panes, ws.auto_filter.ref = "A2", ws.dimensions
        for i, col in enumerate(ws.columns, 1):
            w = max((len(str(c.value or "")) for c in col), default=10)
            ws.column_dimensions[get_column_letter(i)].width = min(max(w + 3, 12), 48)
    wb.save(out_path)
    print("\n".join(digest))
    print(f"sheets: " + ", ".join(f"{n}={len(r)}" for n, _, r, _ in sheets))


if __name__ == "__main__":
    with (sys.stdin if sys.argv[1] == "-" else open(sys.argv[1], encoding="utf-8")) as f:
        build(json.load(f), sys.argv[2])
