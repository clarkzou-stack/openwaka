"""Offline checks for Amazon report and companion export languages."""
import csv
import json
from string import Formatter
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPTS = Path(__file__).resolve().parents[1] / "skills/amazon-category-report/scripts"
SOURCE_TITLE = "雨披 – Packable rain poncho"
LANGUAGES = ("zh", "en", "pt-BR")


def fixture(run, marketplace="US", keyword="rain poncho"):
    products = [
        {"asin": f"B{i:09}", "title": SOURCE_TITLE if i == 1 else f"2 pack {keyword}",
         "brand": f"Brand {i}", "price": 24.99, "fba": 3.25, "monthlySalesUnits": 1250,
         "monthlySalesRevenue": 31237.5, "rating": 4.2, "ratings": 125,
         "badge": {"bestSeller": "Y", "video": "Y"}, "packageWeight": "2 lb", "dataSnapshotMonth": "2026-11",
         "availableDateString": "2026-07-10", "variationNum": 2}
        for i in range(1, 8)
    ]
    parents = [{"asin": p["asin"], "parent": f"P{i:09}"} for i, p in enumerate(products[:5])]
    parents[-1]["parent"] = parents[-2]["parent"]
    stages = {
        "primary_search": {"products": products, "keyword": keyword, "dataSnapshotMonth": "2026-11"},
        "keepa_identity": {"projection": parents},
        "supplemental_search": {"products": [dict(products[1], asin="B100000001")], "keyword": keyword},
        "supplier_quotes": {"quotes": [{"target_asin": products[0]["asin"], "offer_id": "matched",
            "marketplace": marketplace, "spec_match_status": "matched", "currency": "USD",
            "unit_price": 4, "price_unit": "per_set", "moq": 100}]},
        "merchant_assumptions": {"referral_fee_pct": 15, "target_net_margin_pct": 10,
            "return_loss_pct": 2, "storage_pct": 1, "ad_acos_pct": 10,
            "sku_overrides": {products[0]["asin"]: {"freight_per_unit_usd": 2}}},
        "keyword_competition": {"keywords": [{"keyword": keyword, "marketplace": marketplace,
            "window": "2026-11", "cpc_avg_usd": 0.4, "aba_click_cvr_pct": 12,
            "search_volume": 15000, "organic_results": 500}]},
        "negative_reviews": {"reviews": [{"asin": products[0]["asin"], "marketplace": marketplace,
                                          "reviewId": "r1", "rating": 1, "text": "Poor quality, broke on first use."}]},
        "social_feedback": {"platform": "reddit", "source_url": "https://example.org/thread",
                            "collection_date": "2026-12-07", "status": "ok",
                            "records": [{"id": "c1", "text": f"My {keyword} broke on first use @demo_user."}]},
    }
    entries = []
    for stage, data in stages.items():
        source = f"{stage}.json"
        (run / source).write_text(json.dumps({"ok": True, "calls": [{"ok": True, "data": data}]}))
        entries.append({"stage": stage, "relative_path": source})
    (run / "run-manifest.json").write_text(json.dumps({
        "keyword": keyword, "marketplace": marketplace, "collection_date": "2026-12-07",
        "ingested_files": entries,
    }))


def build(run, lang=None, mode="first-batch"):
    out = run / f"{lang}-{mode}"
    args = [sys.executable, "-B", str(SCRIPTS / "build_first_batch.py"), "--run-dir", str(run),
            "--collection-date", "2026-12-07", "--output-dir", str(out), "--report-mode", mode]
    if lang:
        args += ["--lang", lang]
    subprocess.run(args, stdout=subprocess.DEVNULL, check=True)
    return out


class ReportLanguageTests(unittest.TestCase):
    def check_json_values(self, base, translated):
        if isinstance(base, dict):
            self.assertEqual(base.keys(), translated.keys())
            for key in base:
                self.check_json_values(base[key], translated[key])
        elif isinstance(base, list):
            self.assertEqual(len(base), len(translated))
            for expected, actual in zip(base, translated):
                self.check_json_values(expected, actual)
        elif isinstance(base, str):
            self.assertIsInstance(translated, str)
            self.assertNotRegex(translated.replace(SOURCE_TITLE, ""), r"[\u3400-\u9fff]")
        else:
            self.assertEqual(base, translated)

    def check_outputs(self, run, mode):
        outputs = [build(run, lang, mode) for lang in LANGUAGES]
        for name in ("first-batch-metrics.json", "merchant-decisions.json"):
            if (outputs[0] / name).exists():
                base = json.loads((outputs[0] / name).read_text())
                for out in outputs[1:]:
                    self.check_json_values(base, json.loads((out / name).read_text()))
        for name in ("candidate-audit.csv", "top100-candidates-47col.csv", "supplemental-candidates.csv"):
            tables = []
            for out in outputs:
                with (out / name).open(encoding="utf-8-sig", newline="") as fh:
                    tables.append(list(csv.reader(fh)))
            self.assertEqual(tables[0][0], tables[1][0])
            self.assertEqual(tables[0][0], tables[2][0])
            self.assertGreater(len(tables[0]), 1)
            for rows in tables[1:]:
                for row in rows[1:]:
                    for value in row:
                        if value != SOURCE_TITLE:
                            self.assertNotRegex(value, r"[\u3400-\u9fff]")
            if name == "top100-candidates-47col.csv":
                badge_column = tables[0][0].index("Badge标识")
                self.assertEqual([table[1][badge_column] for table in tables],
                                 ["bestSeller:Y; video:Y", "Best Seller; Video", "Mais vendido; Vídeo"])
            if name == "candidate-audit.csv":
                columns = tables[0][0]
                for field in ("price_usd", "parent_level_monthly_sales_units", "parent_level_monthly_sales_revenue"):
                    self.assertEqual(len({tuple(row[columns.index(field)] for row in table[1:]) for table in tables}), 1)
        for lang, out in zip(LANGUAGES, outputs):
            report = (out / "first-batch-report.md").read_text()
            self.assertIn(SOURCE_TITLE, report)
            if lang != "zh":
                for file in out.glob("*.md"):
                    body = file.read_text().replace(SOURCE_TITLE, "")
                    self.assertNotRegex(body, r"[\u3400-\u9fff]", file.name)
                    self.assertNotRegex(body, r"(?i)\bfrozen\b")
            if mode == "full":
                decisions = json.loads((out / "merchant-decisions.json").read_text())
                sku = decisions["economics"]["sku_economics"][0]
                self.assertEqual(sku["selected_quote"]["offer_id"], "matched")
                profit = sku["scenarios"]["neutral"]["net_profit_usd"]
                self.assertIsNotNone(profit)
                formatted = f"US$ {profit:.2f}".replace(".", ",") if lang == "pt-BR" else f"${profit:.2f}"
                self.assertIn(formatted, report)
            total = {"zh": "$93,712", "en": "$93,712", "pt-BR": "US$ 93.712"}[lang]
            self.assertIn(total, report)
            self.assertIn("3.750" if lang == "pt-BR" else "3,750", report)
        return outputs

    def test_message_catalog(self):
        catalog = json.loads((SCRIPTS / "report_messages.json").read_text())
        formatter = Formatter()
        for key, translations in catalog.items():
            with self.subTest(key=key):
                self.assertEqual(set(translations), set(LANGUAGES))
                fields = []
                for lang, template in translations.items():
                    fields.append({field for _, field, _, _ in formatter.parse(template)
                                   if field and field.isdigit()})
                    if lang != "zh":
                        self.assertNotRegex(template, r"[\u3400-\u9fff]|(?i:\bfrozen\b|\bcongelad[oa]s?\b)")
                self.assertEqual(fields[0], fields[1])
                self.assertEqual(fields[0], fields[2])

    def test_first_batch_and_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp)
            fixture(run)
            zh, _, _ = self.check_outputs(run, "first-batch")
            default = build(run)
            for file in zh.iterdir():
                self.assertEqual(file.read_bytes(), (default / file.name).read_bytes())

    def test_full_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp)
            fixture(run)
            self.check_outputs(run, "full")

    def test_jp_full_report_opening_card_shows_usd_profit(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp)
            fixture(run, marketplace="JP")
            expected_profit = {"zh": "8.74 美元", "en": "USD 8.74", "pt-BR": "US$ 8,74"}
            for lang in LANGUAGES:
                with self.subTest(lang=lang):
                    out = build(run, lang, "full")
                    decisions = json.loads((out / "merchant-decisions.json").read_text())
                    sku = decisions["economics"]["sku_economics"][0]
                    self.assertEqual(sku["scenarios"]["neutral"]["net_profit_usd"], 8.74)
                    report = (out / "first-batch-report.md").read_text()
                    verdict = next(line for line in report.splitlines() if line.startswith("| **1. "))
                    self.assertIn(sku["asin"], verdict)
                    self.assertIn(f"**{expected_profit[lang]}**", verdict)
                    self.assertIn("JP¥ 93.712" if lang == "pt-BR" else "¥93,712", verdict)

    def test_currency_follows_marketplace(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp)
            fixture(run, marketplace="UK", keyword="travel vacuum bags")
            for lang in LANGUAGES:
                out = build(run, lang)
                report = (out / "first-batch-report.md").read_text().replace(SOURCE_TITLE, "")
                self.assertIn("£24.99" if lang != "pt-BR" else "£ 24,99", report)
                if lang != "zh":
                    self.assertNotRegex(report, r"[\u3400-\u9fff]")


if __name__ == "__main__":
    unittest.main()
