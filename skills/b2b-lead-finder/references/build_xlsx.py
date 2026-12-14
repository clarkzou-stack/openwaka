#!/usr/bin/env python3
"""Build a multi-sheet .xlsx from JSON: {"sheets":[{"name","headers","rows","formats"?}]}.
A formula must be passed as {"formula": "=..."}; every other value is written as data, so source text
starting with = + - @ can never run as a formula.

Decision-maker path: `build_xlsx.py --contacts <plan.json|-> <out.xlsx>` builds the Contacts and Summary
sheets straight from saved `post_apollo_people_match` results, so names, titles and emails are never retyped.
plan = {"results": [<saved aisa_run file>, ...], "spend_usd": 0.26, "date": "YYYY-MM-DD",
        "targets": [{"company", "domain", "role", "id"?: <Apollo person id>, "fit"?: <note>,
                     "email"?: <fallback email copied by script>, "email_source"?: <fallback tool>}]}
A target without a matched person stays as a gap row, so a role nobody fills is never hidden."""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

CONTACT_HEADERS = ["Company", "Domain", "Target Role", "Name", "Title", "Role Fit", "Work Email", "Email Status",
                   "Email Source", "LinkedIn", "Company Size", "Discovery Source", "Collection Date", "Outreach Status"]

def build_xlsx(spec: dict, out_path: str) -> None:
    wb = Workbook(); wb.remove(wb.active)
    hfont, bfont = Font(name="Arial", bold=True, color="FFFFFF"), Font(name="Arial")
    hfill = PatternFill("solid", fgColor="1F4E78")
    for s in spec["sheets"]:
        ws, headers, fmts = wb.create_sheet(title=s["name"][:31]), s["headers"], s.get("formats", {})
        ws.append(headers)
        for c in ws[1]: c.font, c.fill, c.alignment = hfont, hfill, Alignment(vertical="center")
        for row in s.get("rows", []):
            vals = [row.get(h) for h in headers] if isinstance(row, dict) else list(row)
            ws.append([None if v == "" else v["formula"] if isinstance(v, dict) else v for v in vals])
            for c, v in zip(ws[ws.max_row], vals):
                if isinstance(v, str) and v[:1] in "=+-@": c.value, c.data_type = v, "s"
        for r in ws.iter_rows(min_row=2):
            for c in r:
                c.font, c.alignment = bfont, Alignment(vertical="top", wrap_text=True)
                if (fmt := fmts.get(get_column_letter(c.column))): c.number_format = fmt
        ws.freeze_panes, ws.auto_filter.ref = "A2", ws.dimensions
        for i, col in enumerate(ws.columns, 1):
            w = max((len(line) for c in col for line in str(c.value or "").splitlines()), default=10)
            ws.column_dimensions[get_column_letter(i)].width = min(max(w + 3, 12), 45)
    wb.save(out_path)

def matched_people(paths: list) -> dict:
    """Apollo person records by id from saved aisa_run files ({"calls":[...]}) or CLI output ({"results":[...]})."""
    people = {}
    for path in paths:
        with open(path, encoding="utf-8") as f: saved = json.load(f)
        for call in saved.get("calls") or saved.get("results") or []:
            person = ((call or {}).get("data") or {}).get("person")
            if isinstance(person, dict) and person.get("id"): people[person["id"]] = person
    return people

def email_status(person: dict) -> str:
    if not person.get("email"): return "Unverified - no email returned"
    status = person.get("email_status") or "unknown"
    if status != "verified": return f"Unverified ({status})"
    return "Verified (catch-all domain)" if person.get("email_domain_catchall") else "Verified"

def contacts_spec(plan: dict) -> dict:
    people, date, rows = matched_people(plan.get("results", [])), plan.get("date", ""), []
    for t in plan["targets"]:
        p = people.get(t.get("id") or "", {})
        org = p.get("organization") or {}
        email, status, source = p.get("email") or "", email_status(p), "Apollo people match" if p.get("email") else ""
        if not email and t.get("email"):
            email, status, source = t["email"], "Unverified (fallback finder)", t.get("email_source", "")
        rows.append({"Company": t["company"], "Domain": t.get("domain") or org.get("primary_domain") or "",
                     "Target Role": t["role"], "Name": p.get("name") or "", "Title": p.get("title") or "",
                     "Role Fit": t.get("fit") or ("Exact" if p else "No match - Unverified"),
                     "Work Email": email, "Email Status": status, "Email Source": source,
                     "LinkedIn": p.get("linkedin_url") or "", "Company Size": org.get("estimated_num_employees") or "",
                     "Discovery Source": "Apollo people search" if p else "", "Collection Date": date,
                     "Outreach Status": "New" if email else ""})
    last = len(rows) + 1
    h = lambda col: f"{get_column_letter(CONTACT_HEADERS.index(col) + 1)}2:{get_column_letter(CONTACT_HEADERS.index(col) + 1)}{last}"
    summary = [["Companies", {"formula": f"=SUMPRODUCT(1/COUNTIF({h('Company')},{h('Company')}))"}],
               ["Roles targeted", {"formula": f"=COUNTA({h('Target Role')})"}],
               ["People found", {"formula": f"=COUNTA({h('Name')})"}],
               ["Verified email", {"formula": f'=COUNTIF({h("Email Status")},"Verified")'}],
               ["Verified email (catch-all domain)", {"formula": f'=COUNTIF({h("Email Status")},"Verified (catch-all*")'}],
               ["Unverified or no email", {"formula": f'=COUNTIF({h("Email Status")},"Unverified*")'}],
               ["AIsa spend (USD)", plan.get("spend_usd", "")]]
    return {"sheets": [{"name": "Contacts", "headers": CONTACT_HEADERS, "rows": rows},
                       {"name": "Summary", "headers": ["Metric", "Value"], "rows": summary}]}

if __name__ == "__main__":
    contacts = sys.argv[1] == "--contacts"
    src, out = sys.argv[1 + contacts], sys.argv[2 + contacts]
    with (sys.stdin if src == "-" else open(src, encoding="utf-8")) as f: spec = json.load(f)
    built = contacts_spec(spec) if contacts else spec
    build_xlsx(built, out)
    if contacts:
        # Counts for the chat reply, computed from the same rows the sheet holds: quote them, never recount by hand.
        statuses = [row["Email Status"] for row in built["sheets"][0]["rows"]]
        print(json.dumps({"roles": len(statuses), "people_found": sum(1 for row in built["sheets"][0]["rows"] if row["Name"]),
                          "verified": statuses.count("Verified"), "verified_catch_all": statuses.count("Verified (catch-all domain)"),
                          "unverified_or_none": sum(1 for status in statuses if status.startswith("Unverified"))}))
