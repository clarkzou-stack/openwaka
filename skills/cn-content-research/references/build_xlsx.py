#!/usr/bin/env python3
"""Build a multi-sheet .xlsx from JSON: {"sheets":[{"name","headers","rows","formats"?}]}.
A formula must be passed as {"formula": "=..."}; every other value is written as data, so source text
starting with = + - @ can never run as a formula."""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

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

if __name__ == "__main__":
    with (sys.stdin if sys.argv[1] == "-" else open(sys.argv[1], encoding="utf-8")) as f: build_xlsx(json.load(f), sys.argv[2])
