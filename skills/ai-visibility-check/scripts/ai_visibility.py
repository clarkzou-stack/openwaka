#!/usr/bin/env python3
"""Analyze saved `task_seo.get_ai_answer` results and build the AI visibility workbook.

  python3 ai_visibility.py digest <run.json> [<run.json> ...]
      Compact digest (<= ~2 KB): per answer status/cost/sources, bold terms (candidate brands),
      and most-cited domains. Use it to pick the competitor list; never print raw answers.

  python3 ai_visibility.py build <spec.json> <out.xlsx>
      spec = {
        "brand": "Asana",                       # the user's brand (display name)
        "brand_aliases": ["Asana"],             # case-sensitive names to match in answers
        "brand_domains": ["asana.com"],         # owned domains (subdomains match)
        "competitors": {"monday.com": {"aliases": ["monday.com", "Monday.com"], "domains": ["monday.com"]}},
        "run_files": [".../run.json"],          # saved aisa_run outputs (task_seo.get_ai_answer)
        "collection_date": "2026-12-07",
        "spend_usd": 0.4314                     # optional; otherwise summed from customer_cost_micros_usd
      }
      Writes sheets Summary, Answers, Brands, Mentions, Sources and prints a verification digest.

Matching is case-sensitive on the given aliases. A brand named in the question itself is marked
"in question" and is not ranked. Rank = order of first mention among tracked brands in the answer.
Every count in Summary and Brands is an Excel formula over the Answers / Mentions sheets.
"""
import json
import re
import sys
from collections import Counter, defaultdict

ENGINE_LABEL = {
    "chatgpt": "ChatGPT",
    "gemini": "Gemini",
    "perplexity": "Perplexity",
    "google_ai_mode": "Google AI Mode",
    "google_ai_overview": "Google AI Overview",
    "claude": "Claude",
}


def load_answers(paths):
    """Yield one dict per call from saved aisa_run outputs (batch JSON or a list of results)."""
    out = []
    for path in paths:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        results = data.get("results", data) if isinstance(data, dict) else data
        for r in results:
            res = ((r.get("data") or {}).get("result")) or {}
            out.append({
                "call_id": r.get("call_id", ""),
                "ok": bool(r.get("successful")) and bool(res.get("answer")),
                "status": (r.get("data") or {}).get("status") or r.get("error") or "",
                "cost": (r.get("customer_cost_micros_usd") or 0) / 1e6,
                "engine": res.get("assistant") or "",
                "model": res.get("model") or "",
                "prompt": res.get("prompt") or "",
                "answer": res.get("answer") or "",
                "sources": res.get("sources") or [],
            })
    return out


def plain(text):
    text = re.sub(r"\]\((https?://[^)]*)\)", "]", text)  # drop link targets
    text = re.sub(r"https?://\S+", "", text)
    return re.sub(r"[*_`#>\[\]]", "", text)


def first_pos(text, aliases):
    best = None
    for a in aliases:
        m = re.search(r"(?<![\w.])" + re.escape(a) + r"(?![\w])", text)
        if m and (best is None or m.start() < best):
            best = m.start()
    return best


def sentence_at(text, pos, limit=300):
    start = max(text.rfind(".", 0, pos), text.rfind("\n", 0, pos)) + 1
    ends = [i for i in (text.find(".", pos), text.find("\n", pos)) if i != -1]
    end = min(ends) + 1 if ends else len(text)
    s = " ".join(text[start:end].split())
    return s if len(s) <= limit else s[: limit - 1] + "…"


def domain_owner(domain, owners):
    d = (domain or "").lower().removeprefix("www.")
    for name, doms in owners.items():
        if any(d == x or d.endswith("." + x) for x in doms):
            return name
    return ""


def digest(paths):
    answers = load_answers(paths)
    bold, domains = Counter(), Counter()
    for a in answers:
        tag = f"{a['call_id'] or a['engine']}: {'ok' if a['ok'] else 'FAILED ' + str(a['status'])}"
        cited = sum(1 for s in a["sources"] if s.get("cited"))
        print(f"{tag} ${a['cost']:.4f} chars={len(a['answer'])} sources={len(a['sources'])} cited={cited}")
        for t in re.findall(r"\*\*([^*\n]{2,30})\*\*", a["answer"]):
            t = t.strip(" :")
            if t and len(t.split()) <= 3 and not t.endswith(":"):
                bold[t] += 1
        for s in a["sources"]:
            if s.get("cited") and s.get("domain"):
                domains[s["domain"].lower().removeprefix("www.")] += 1
    print(f"answers={len(answers)} ok={sum(a['ok'] for a in answers)} spend=${sum(a['cost'] for a in answers):.4f}")
    print("bold terms:", ", ".join(f"{k}×{v}" for k, v in bold.most_common(25)))
    print("cited domains:", ", ".join(f"{k}×{v}" for k, v in domains.most_common(15)))


def build(spec_path, out_path):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    with open(spec_path, encoding="utf-8") as f:
        spec = json.load(f)
    brand = spec["brand"]
    tracked = {brand: {"aliases": spec.get("brand_aliases") or [brand], "domains": spec.get("brand_domains") or []}}
    for name, cfg in (spec.get("competitors") or {}).items():
        tracked[name] = {"aliases": cfg.get("aliases") or [name], "domains": cfg.get("domains") or []}
    owners = {n: [d.lower() for d in c["domains"]] for n, c in tracked.items()}
    date = spec.get("collection_date", "")
    answers = load_answers(spec["run_files"])
    spend = spec.get("spend_usd")
    if spend is None:
        spend = round(sum(a["cost"] for a in answers), 4)

    questions = list(dict.fromkeys(a["prompt"] for a in answers if a["prompt"]))
    engines = list(dict.fromkeys(a["engine"] for a in answers if a["engine"]))
    qid = {q: f"Q{i + 1}" for i, q in enumerate(questions)}

    answer_rows, mention_rows, source_rows = [], [], []
    stats = defaultdict(lambda: {"mentioned": 0, "first": 0})
    rank_grid, gap_domains = {}, Counter()
    for a in answers:
        q, eng = qid.get(a["prompt"], "?"), ENGINE_LABEL.get(a["engine"], a["engine"])
        if not a["ok"]:
            answer_rows.append([q, a["prompt"] or a["call_id"], eng or a["call_id"], "Failed", "", "", "", "", "", "", "", a["model"], "task_seo.get_ai_answer", date])
            rank_grid[(q, a["engine"])] = "Failed"
            continue
        text = plain(a["answer"])
        in_q = {n for n, c in tracked.items() if first_pos(a["prompt"], c["aliases"]) is not None}
        found = sorted(
            ((p, n) for n, c in tracked.items() if n not in in_q and (p := first_pos(text, c["aliases"])) is not None)
        )
        order = [n for _, n in found]
        for rank, (pos, name) in enumerate(found, 1):
            mention_rows.append([q, eng, name, rank, sentence_at(text, pos)])
            stats[name]["mentioned"] += 1
            stats[name]["first"] += rank == 1
        brand_rank = order.index(brand) + 1 if brand in order else None
        cited = [s for s in a["sources"] if s.get("cited")]
        brand_cited = any(domain_owner(s.get("domain"), {brand: owners[brand]}) for s in cited)
        if brand_rank != 1:
            for s in cited:
                d = (s.get("domain") or "").lower().removeprefix("www.")
                if d and not domain_owner(d, {brand: owners[brand]}):
                    gap_domains[d] += 1
        desc = sentence_at(text, first_pos(text, tracked[brand]["aliases"])) if brand_rank else ""
        if brand in in_q:
            status = "In question"
        elif brand_rank:
            status = "Yes"
        else:
            status = "No"
        answer_rows.append([
            q, a["prompt"], eng, status, brand_rank or "", len(order), order[0] if order else "",
            ", ".join(order), "Yes" if brand_cited else "No", len(cited), desc, a["model"], "task_seo.get_ai_answer", date,
        ])
        rank_grid[(q, a["engine"])] = "in question" if brand in in_q else (f"#{brand_rank} of {len(order)}" if brand_rank else "not mentioned")
        for s in a["sources"]:
            d = (s.get("domain") or "").lower().removeprefix("www.")
            source_rows.append([
                q, eng, s.get("position", ""), "Yes" if s.get("cited") else "No", d,
                domain_owner(d, owners) or "Third party", s.get("title", ""), s.get("url", ""),
            ])

    wb = Workbook()
    wb.remove(wb.active)
    hfont, bfont = Font(name="Arial", bold=True, color="FFFFFF"), Font(name="Arial")
    hfill = PatternFill("solid", fgColor="1F4E78")

    def sheet(name, headers, rows):
        ws = wb.create_sheet(title=name)
        ws.append(headers)
        for c in ws[1]:
            c.font, c.fill = hfont, hfill
        for row in rows:
            vals = [v["formula"] if isinstance(v, dict) else v for v in row]
            ws.append(vals)
            for c, v in zip(ws[ws.max_row], row):
                if isinstance(v, str) and v[:1] in "=+-@":
                    c.value, c.data_type = v, "s"  # source text never runs as a formula
        for r in ws.iter_rows(min_row=2):
            for c in r:
                c.font, c.alignment = bfont, Alignment(vertical="top", wrap_text=True)
        ws.freeze_panes = "A2"
        for i, col in enumerate(ws.columns, 1):
            w = max((len(line) for c in col for line in str(c.value or "").splitlines()), default=10)
            ws.column_dimensions[get_column_letter(i)].width = min(max(w + 3, 10), 60)
        return ws

    n = len(answer_rows) + 1
    summary = [
        ["Brand", brand],
        ["Questions asked", len(questions)],
        ["AI answers collected", {"formula": f'=COUNTA(Answers!A2:A{n})-COUNTIF(Answers!D2:D{n},"Failed")'}],
        [f"Answers naming {brand} (question excluded)", {"formula": f'=COUNTIF(Answers!D2:D{n},"Yes")'}],
        [f"Answers naming {brand} first", {"formula": f"=COUNTIF(Answers!E2:E{n},1)"}],
        [f"Answers citing {brand}'s own site", {"formula": f'=COUNTIF(Answers!I2:I{n},"Yes")'}],
        ["AIsa spend (USD)", spend],
        ["Collection date", date],
        ["", ""],
        ["Rank of " + brand, *[ENGINE_LABEL.get(e, e) for e in engines]],
    ]
    for q in questions:
        summary.append([f"{qid[q]}: {q}", *[rank_grid.get((qid[q], e), "Unverified") for e in engines]])
    sheet("Summary", ["Metric", "Value", *[""] * max(len(engines) - 1, 0)], summary)
    sheet("Answers", [
        "Question", "Question text", "AI engine", f"{brand} named", f"{brand} rank", "Brands named", "First brand named",
        "Brands in order", f"{brand} site cited", "Sources cited", f"How {brand} is described", "Model", "Source tool", "Collection date",
    ], answer_rows)
    m = len(mention_rows) + 1
    sheet("Brands", ["Brand", "Answers naming it", "Times named first", "Cited links to its site"], [
        [name, {"formula": f'=COUNTIF(Mentions!C2:C{m},A{i + 2})'},
         {"formula": f'=COUNTIFS(Mentions!C2:C{m},A{i + 2},Mentions!D2:D{m},1)'},
         {"formula": f'=COUNTIFS(Sources!F2:F{len(source_rows) + 1},A{i + 2},Sources!D2:D{len(source_rows) + 1},"Yes")'}]
        for i, name in enumerate(tracked)
    ])
    sheet("Mentions", ["Question", "AI engine", "Brand", "Rank", "Sentence"], mention_rows)
    sheet("Sources", ["Question", "AI engine", "Position", "Cited", "Domain", "Owner", "Title", "URL"], source_rows)
    wb.save(out_path)

    print(f"saved {out_path}: sheets={wb.sheetnames} answers={len(answer_rows)} mentions={len(mention_rows)} sources={len(source_rows)} spend=${spend}")
    for q in questions:
        print(f"{qid[q]} " + " | ".join(f"{ENGINE_LABEL.get(e, e)}: {rank_grid.get((qid[q], e), 'Unverified')}" for e in engines))
    ranked = sorted(tracked, key=lambda x: (-stats[x]["mentioned"], -stats[x]["first"]))
    print("brands (answers naming / first):", ", ".join(f"{x} {stats[x]['mentioned']}/{stats[x]['first']}" for x in ranked))
    print(f"cited where {brand} is not named first:", ", ".join(f"{k}×{v}" for k, v in gap_domains.most_common(10)) or "none")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "digest":
        digest(sys.argv[2:])
    elif len(sys.argv) == 4 and sys.argv[1] == "build":
        build(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
