import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "skills/amazon-category-report/scripts"))
from merchant_decisions import build_merchant_decisions, render_merchant_decisions_md


ASIN = "B0SUPPLIER"


def quote(offer_id, currency, price, **fields):
    return {
        "target_asin": ASIN,
        "offer_id": offer_id,
        "spec_match_status": "matched",
        "currency": currency,
        "unit_price": price,
        "price_unit": "per_set",
        "moq": 100,
        **fields,
    }


def decisions(offers, **inputs):
    rows = [{"ASIN": ASIN, "当前售价": 30, "FBA配送费": 3}]
    assumptions = {
        "referral_fee_pct": 10,
        "target_net_margin_pct": 15,
        "ad_acos_pct": 10,
        "return_loss_pct": 0,
        "storage_pct": 0,
        "sku_overrides": {ASIN: {"freight_per_unit_usd": 2}},
        **inputs,
    }
    stage2 = {
        "merchant_assumptions": assumptions,
        "supplier_quotes_files": [{"relative_path": "offers.json", "payload": {"quotes": offers}}],
    }
    return build_merchant_decisions({}, rows, stage2, explicit_target_asins=[ASIN])


class SupplierComparisonTest(unittest.TestCase):
    def test_compares_full_sets_in_usd_and_uses_the_winning_quote_in_profit(self):
        offers = [
            quote("usd", "USD", 8),
            quote("cny-piece", "CNY", 9, price_unit="per_piece", units_per_set=3,
                  pump_unit_price=3, fx_rate_cny_per_usd=6),
            quote("cny-set", "CNY", 28),
        ]
        # USD 8, (CNY 9 × 3 + 3) / 6 = USD 5, CNY 28 / 4 = USD 7.
        for ordered in [offers, list(reversed(offers))]:
            result = decisions(ordered, fx_rate_cny_per_usd=4)["economics"]["sku_economics"][0]
            self.assertEqual(result["selected_quote"]["offer_id"], "cny-piece")
            self.assertEqual(result["fx_rate_cny_per_usd"], 6)
            neutral = result["scenarios"]["neutral"]
            self.assertEqual(neutral["cogs_usd"], 5)
            self.assertEqual(neutral["net_profit_usd"], 14)
            self.assertEqual(result["breakeven_acos_pct"], 56.67)

    def test_unconvertible_offers_are_identified_and_do_not_displace_usd(self):
        offers = [quote("no-rate", "CNY", 1), quote("unsupported", "EUR", 2)]
        report = decisions([*offers, quote("usd", "USD", 8)])
        result = report["economics"]["sku_economics"][0]
        markdown = render_merchant_decisions_md(report)
        self.assertIn("未纳入美元整套比价", markdown)
        self.assertIn("no-rate", markdown)
        self.assertEqual(result["selected_quote"]["offer_id"], "usd")
        self.assertEqual(result["scenarios"]["neutral"]["cogs_usd"], 8)
        self.assertEqual(len(result["quote_comparison_gaps"]), 2)

        for invalid_rate in [None, -1, float("inf"), float("nan")]:
            report = decisions(offers, fx_rate_cny_per_usd=invalid_rate)
            result = report["economics"]["sku_economics"][0]
            markdown = render_merchant_decisions_md(report)
            self.assertIn("已匹配规格，但无法核算整套美元采购价", markdown)
            self.assertIn("约合人民币参考（待提供汇率）", markdown)
            self.assertIsNone(result["selected_quote"])
            self.assertIsNone(result["scenarios"]["neutral"]["net_profit_usd"])
            self.assertIsNone(result["breakeven_acos_pct"])
            self.assertIsNone(result["fx_rate_cny_per_usd"])
            self.assertEqual(result["matched_quote_count"], 2)
            gaps = " ".join(result["missing_inputs"])
            for detail in ["no-rate", "fx_rate_cny_per_usd", "unsupported", "EUR"]:
                self.assertIn(detail, gaps)


if __name__ == "__main__":
    unittest.main()
