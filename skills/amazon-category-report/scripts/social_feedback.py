#!/usr/bin/env python3
"""
Social media word-of-mouth ingestion, hygiene, deduplication, and reporting
for Reddit, TikTok, and YouTube (`stage = "social_feedback"`).

Design principles:
- Pure Python stdlib; Python 3.9+/3.11+ compatible (zero f-string backslash/quote traps).
- Works for any category (no hardcoded sample counts, ASINs, or vacuum-only assumptions).
- Strictly separates:
  1) Platform status: collected (with valid records) vs empty (0 records) vs unavailable vs uncollected.
  2) Collection mode: live collection (`live`) vs authorized archive replay (`archive_replay`) vs authorized historical summary (`authorized_historical_summary`).
  3) Social user discussions (purchaser identity unverified) vs promotional/affiliate/distributor video content (promo NEVER counts as social user discussion).
  4) Real per-record evidence vs user-authorized historical summaries (NEVER fabricates individual records).
- Privacy: NEVER renders usernames, handles, or author fields (redacts `@handle` and `u/user`).
- Traceability: Every selection, QC, and listing/marketing recommendation cites exact `record.id`,
  sanitized excerpt, and clickable `https://` source URL.
- Non-sales boundary: NEVER treats social discussion volume, views, or likes as Amazon sales or CVR,
  and NEVER claims unverified social commenters are verified buyers.
"""

from __future__ import annotations

import hashlib
import re
from collections import Counter, defaultdict
from typing import Any

from report_locale import ReportText, display, join_messages, message, report_format, tr
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

SOCIAL_PLATFORMS: tuple[str, ...] = ("reddit", "tiktok", "youtube")
PLATFORM_LABELS_ZH: dict[str, str] = {
    "reddit": "Reddit",
    "tiktok": "TikTok",
    "youtube": "YouTube",
}

VALID_SOCIAL_STATUSES: set[str] = {"ok", "empty", "unavailable", "error"}

PROMO_RECORD_TYPES: set[str] = {
    "video_promo",
    "promo",
    "sponsored",
    "affiliate",
    "distributor_promo",
    "distributor",
    "ad",
    "brand_promo",
    "seller_promo",
    "creator_showcase",
    "shop_promo",
    "ugc_ad",
    "commercial",
}

_PROMO_TEXT_RE = re.compile(
    r"(#ad\b|#sponsored\b|#affiliate\b|#tiktokmademebuyit\b|#commissionsearned\b|"
    r"tiktok\s*shop|link\s+in\s+(my\s+)?bio|commission\s+earned|paid\s+partnership|"
    r"affiliate\s+link|use\s+(my\s+)?code|discount\s+code|promo\s+code|"
    r"dm\s+for\s+wholesale|factory\s+direct|wholesale\s+price|oem\s*/\s*odm|dropship|"
    r"小黄车|橱窗|下单链接|带货|源头工厂|一件代发|批发拿货|联系客服拿货)",
    re.I,
)

_GENERIC_FILLER_EXACT: set[str] = {
    "nice", "cool", "lol", "lmao", "rofl", "wow", "amazing", "awesome", "great",
    "thanks", "thank you", "thx", "ty", "first", "subbed", "subscribed", "following",
    "need this", "want this", "love this", "great video", "nice video", "cool video",
    "thanks for sharing", "good video", "where to buy", "where to buy?", "link",
    "link?", "link please", "drop the link", "saved", "bookmarked", "same", "true",
    "agree", "agreed", "facts", "fire", "100%", "yes", "no", "ok", "okay", "bump",
    "好看", "不错", "厉害", "求链接", "蹲链接", "同款", "收藏了", "马住", "666", "牛",
}

_GENERIC_FILLER_RE = re.compile(
    r"^(nice|cool|great|good|love\s+this|awesome|amazing|thanks(\s+for\s+sharing)?|lol+|lmao+|wow+|"
    r"where\s+(can\s+i|to)\s+(buy|get)\s*(this|it)?|link(\s+please)?|need\s+this|want\s+this|"
    r"first|subbed|following|great\s+video|nice\s+video|求链接|蹲链接|同款|收藏了|不错|好看)[!.?~\s]*$",
    re.I,
)

_STOPWORDS: set[str] = {
    "for", "with", "and", "the", "that", "this", "from", "your", "have", "just",
    "best", "good", "very", "more", "some", "into", "about", "what", "when",
    "they", "them", "been", "were", "will", "would", "could", "should", "pack",
    "set", "kit", "item", "product", "amazon", "buy", "bought", "using", "used",
}

_EXPERIENCE_SIGNAL_RE = re.compile(
    r"(?:\b(?:leak(?:s|ed|ing|y)?|re-?inflat(?:e|es|ed|ing)|seal(?:s|ed|ing)?|suction|pump|battery|charg(?:e|ed|ing|er)|"
    r"zipper|torn|tore|ripped|ripping|punctur(?:e|ed|es|ing)|valve|overheat(?:s|ed|ing)?|noisy|loud|smell|odor|fumes?|"
    r"wrinkl(?:e|es|ed|ing)|overweight|weight\s+limit|carry[\s-]*on|suitcase|luggage|"
    r"pressure|extract(?:ion|ed)?|brew(?:ed|ing)?|espresso|coffee|gasket|grind|motor|broken|broke|died|"
    r"failed|defect(?:ive)?|flimsy|cheap|sturdy|durable|too\s+small|too\s+big|refund|"
    r"overpriced|expensive|quality|worked|working|stopped\s+working|missing|damaged)\b|"
    r"漏气|保压|吸力|电泵|充电|拉链|破损|气阀|过热|噪音|异味|起皱|超重|登机箱|尺寸|做工|坏了|退货|值得|好用|差评|痛点)",
    re.I,
)

_UNRELATED_DOMAIN_GROUPS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("gaming_pc", re.compile(r"\b(gpu|rtx|nvidia|fps|steam\s+deck|playstation|xbox|cyberpunk|valorant|fortnite|motherboard|cpu\s+cooler)\b", re.I)),
    ("crypto_finance", re.compile(r"\b(bitcoin|ethereum|crypto|blockchain|altcoin|memecoin|forex|options\s+trading|dividend\s+stock)\b", re.I)),
    ("skincare_makeup", re.compile(r"\b(retinol|niacinamide|serum|moisturizer|foundation\s+shade|lipstick|mascara|acne\s+cream|sunscreen\s+spf)\b", re.I)),
    ("automotive", re.compile(r"\b(catalytic\s+converter|spark\s+plug|brake\s+pad|engine\s+oil|transmission\s+fluid|car\s+tire)\b", re.I)),
    ("pet_food", re.compile(r"\b(cat\s+litter|dog\s+kibble|puppy\s+food|veterinarian|flea\s+collar)\b", re.I)),
)

_TRACKING_PARAMS: set[str] = {
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "si", "feature", "pp", "share_id", "is_from_webapp", "sender_device",
    "ref", "ref_src", "fbclid", "gclid", "igshid",
}

_NEG_SENTIMENT_RE = re.compile(
    r"(?:\b(?:leak(?:s|ed|ing|y)?|re-?inflat(?:e|es|ed|ing)|broke|broken|died|fail(?:s|ed|ure)?|useless|terrible|worst|"
    r"garbage|trash|scam|ripped|ripping|torn|tore|punctur(?:e|ed|es|ing)|weak\s+(?:suction|pump|motor|pressure)|"
    r"overheat(?:s|ed|ing)?|fumes?|bad\s+smell|wrinkl(?:e|es|ed|ing)|overweight|weight\s+limit|too\s+heavy|too\s+small|"
    r"return(?:ed|ing)\s+(?:it|this|them)|refund|disappoint(?:ed|ing)?|waste\s+of\s+money|avoid|don'?t\s+buy|do\s+not\s+buy|"
    r"stopped\s+working|problem|issue|annoying|hassle|popped\s+off|fell\s+apart|flimsy)\b|"
    r"漏气|坏了|太弱|过热|异味|太重|超重|太小|退货|踩坑|失望|不行|起皱|垃圾|别买)",
    re.I,
)
_POS_SENTIMENT_RE = re.compile(
    r"(?:\b(?:love(?:d)?|great|saved\s+(?:so\s+much|half)|fits\s+great|works?\s+(?:well|great)|compress(?:es)?\s+well|"
    r"game\s+changer|solid|sturdy|durable|recommend|worth\s+it|easy\s+to\s+use|impressed|reliable|held\s+(?:a\s+)?seal)\b|"
    r"省空间|好用|推荐|扎实|耐用|稳定|方便|满意)",
    re.I,
)

# Strict fault/concern theme rules (fallback ONLY when no verified Agent `evidence_cards` exist).
# Deliberately excludes bare non-fault nouns (`bag`, `zipper`, `pump`, `hotel`, `size`, `plastic`, etc.)
# and enforces `\b` word boundaries on English terms to prevent false attribution (`trip` != `rip`, `think` != `thin`, `hotel` != `hot`).
SOCIAL_THEMES: list[dict[str, Any]] = [
    {
        "theme_id": "seal_leakage",
        "theme_name": message("leaks_loss_of_vacuum"),
        "domains": {"travel_vacuum_bags"},
        "pattern": re.compile(
            r"(?:\b(?:leak(?:s|ed|ing|y)?|re-?inflat(?:e|es|ed|ing)|los(?:e|es|t|ing)\s+(?:suction|seal|vacuum|air)|"
            r"won'?t\s+(?:stay\s+(?:sealed|compressed|flat)|hold\s+(?:a\s+)?(?:seal|vacuum|air))|"
            r"doesn'?t\s+hold\s+(?:a\s+)?(?:seal|vacuum|air)|seal\s+fail(?:s|ed|ure)?|puff(?:ed|s)?\s+(?:back\s+)?up)\b|"
            r"漏气|回弹|保压失效|吸不住)",
            re.I,
        ),
        "qc_check": message("test_overnight_leakage_under_full_load_for_72"),
        "marketing_angle": message("film_the_72_hour_retention_test_and_double"),
    },
    {
        "theme_id": "pump_power_safety",
        "theme_name": message("weak_pump_battery_life_and_failures"),
        "domains": {"travel_vacuum_bags"},
        "pattern": re.compile(
            r"(?:\b(?:(?:weak|poor|slow|no)\s+suction|"
            r"(?:pump|motor)\s+(?:died|dead|broke|broken|failed|stopped|overheat(?:s|ed|ing)?|burned|burnt|is\s+too\s+(?:loud|noisy|weak|slow))|"
            r"overheat(?:s|ed|ing)?|burning\s+smell|toxic\s+fumes?|"
            r"(?:battery|pump)\s+(?:died|dead|drains?\s+fast|won'?t\s+charge)|won'?t\s+charge|"
            r"(?:too\s+|very\s+|super\s+|made\s+a\s+)(?:loud|noisy)(?:\s+noise)?|"
            r"(?:forget|forgot|lost)\s+(?:the\s+|my\s+)?pump)\b|"
            r"吸力弱|电泵坏|充不了电|续航太短|严重发热|过热|异味|太吵|噪音大)",
            re.I,
        ),
        "qc_check": message("measure_bags_per_charge_noise_and_continuous_use"),
        "marketing_angle": message("publish_time_per_bag_bags_per_charge_and"),
    },
    {
        "theme_id": "bag_durability_zipper",
        "theme_name": message("thin_film_damaged_zipper_or_valve"),
        "domains": {"travel_vacuum_bags"},
        "pattern": re.compile(
            r"(?:\b(?:ripped|ripping|rips?\s+(?:easily|open|apart)|torn|tore|tears?\s+(?:easily|open|apart)|"
            r"punctur(?:e|ed|es|ing)|holes?\s+in\s+(?:the\s+)?(?:bag|bags|seam)|"
            r"seam\s+(?:split|ripped|burst|opened|broke)|split\s+open|too\s+thin|flimsy|"
            r"(?:zipper|slider|valve|cap)\s+(?:slider\s+)?(?:broke|broken|failed|popped\s+off|came\s+off|fell\s+off|leaks?|leaking|won'?t\s+(?:close|seal|stay))|"
            r"(?:broken|cracked|damaged|faulty|loose)\s+(?:zipper|slider|valve|cap))\b|"
            r"拉链坏|拉链爆边|滑片脱落|气阀破损|气阀脱落|袋子破|破洞|撕裂|材质太薄|太薄易破)",
            re.I,
        ),
        "qc_check": message("measure_film_thickness_in_m_cycle_the_zipper"),
        "marketing_angle": message("show_film_construction_measured_pa_pe_thickness_spare"),
    },
    {
        "theme_id": "travel_weight_wrinkle_tsa",
        "theme_name": message("travel_concerns_weight_wrinkles_repacking_and_security"),
        "domains": {"travel_vacuum_bags"},
        "pattern": re.compile(
            r"(?:\b(?:wrinkl(?:e|es|ed|ing)|creased|overweight|weight\s+limit|exceed(?:s|ed|ing)?\s+(?:the\s+)?weight|"
            r"(?:still|too)\s+heavy|same\s+weight|re-?compress(?:ing)?\s+(?:on\s+the\s+way\s+back|at\s+the\s+hotel|for\s+return)|"
            r"repacking\s+at\s+the\s+hotel|no\s+vacuum\s+(?:at\s+the\s+hotel|on\s+return)|"
            r"tsa\s+(?:search|open|inspect|cut|rip))\b|"
            r"起皱|褶皱|超重|限重|返程抽气|返程复压|安检拆开)",
            re.I,
        ),
        "qc_check": message("weigh_the_full_kit_with_the_pump_check"),
        "marketing_angle": message("show_how_to_pack_soft_clothing_check_the"),
    },
    {
        "theme_id": "performance_reliability",
        "theme_name": message("performance_or_reliability_failures"),
        "domains": {"any"},
        "pattern": re.compile(
            r"(?:\b(?:stopped\s+working|doesn'?t\s+work|did\s+not\s+work|won'?t\s+work|broke\s+(?:after|on)|broken|"
            r"died\s+(?:after|on)|defective|defect|malfunction(?:s|ed|ing)?|failed\s+(?:after|on)|useless|"
            r"pressure\s+dropped|dropped\s+pressure|weak\s+(?:pressure|extraction|power|motor)|under-?extracted|"
            r"no\s+pressure|won'?t\s+heat|not\s+hot\s+enough)\b|"
            r"故障|失灵|坏了|用不了|无法工作|不稳定)",
            re.I,
        ),
        "qc_check": message("test_the_reported_failure_under_load_for_10"),
        "marketing_angle": message("show_an_unboxing_and_repeated_use_test_with"),
    },
    {
        "theme_id": "durability_materials",
        "theme_name": message("materials_or_workmanship_defects"),
        "domains": {"any"},
        "pattern": re.compile(
            r"(?:\b(?:cheap(?:ly)?\s+made|feels?\s+cheap|flimsy|cracked|cracking|broke\s+easily|"
            r"poor\s+(?:quality|build)|low\s+quality|(?:rubber\s+)?gasket\s+(?:started\s+)?leaking|"
            r"(?:broken|leaking|torn)\s+gasket|fragile|fell\s+apart)\b|"
            r"做工差|材质差|很廉价|易碎|开裂|用一次就坏)",
            re.I,
        ),
        "qc_check": message("inspect_materials_and_tolerances_on_seals_connectors_and"),
        "marketing_angle": message("show_close_ups_of_improved_materials_and_construction"),
    },
    {
        "theme_id": "size_fit_expectations",
        "theme_name": message("size_or_capacity_falls_short_of_expectations"),
        "domains": {"any"},
        "pattern": re.compile(
            r"(?:\b(?:too\s+small|smaller\s+than\s+(?:expected|advertised|described)|too\s+big|too\s+bulky|"
            r"doesn'?t\s+fit|won'?t\s+fit|barely\s+fits?|wrong\s+size|misleading\s+size|tiny\s+bags?)\b|"
            r"尺寸偏小|比想象小|装不下|放不进|太大占地方)",
            re.I,
        ),
        "qc_check": message("measure_dimensions_and_capacity_in_the_intended_setting"),
        "marketing_angle": message("show_familiar_objects_and_real_load_counts_in"),
    },
    {
        "theme_id": "value_price_alternatives",
        "theme_name": message("value_for_money_and_alternatives"),
        "domains": {"any"},
        "pattern": re.compile(
            r"(?:\b(?:overpriced|too\s+expensive|not\s+worth\s+(?:it|the\s+money|the\s+price)|waste\s+of\s+money|"
            r"switched\s+to\s+(?:compression\s+)?packing\s+cubes?|prefer\s+packing\s+cubes?|"
            r"packing\s+cubes?\s+(?:are|work)\s+better|just\s+use\s+(?:packing\s+cubes?|ziploc))\b|"
            r"太贵|不值|智商税|不如收纳方包|不如普通袋)",
            re.I,
        ),
        "qc_check": message("compare_the_bill_of_materials_to_the_target"),
        "marketing_angle": message("use_the_a_comparison_table_to_show_where"),
    },
]

_ARCHIVE_REPLAY_MODES: set[str] = {
    "archive_replay",
    "authorized_archive_replay",
    "historical_archive_replay",
    "historical_replay",
    "legacy_archive_replay",
    "replay",
    "archive",
}


def _clean_str(val: Any) -> str:
    if isinstance(val, ReportText):
        return val
    return re.sub(r"\s+", " ", str(val or "")).strip()


def _normalize_collection_mode(raw_val: Any, *, is_archive_replay: bool = False, is_auth_summary: bool = False) -> str:
    if is_auth_summary:
        return "authorized_historical_summary"
    s = _clean_str(raw_val).lower()
    if is_archive_replay or s in _ARCHIVE_REPLAY_MODES:
        return "archive_replay"
    if s in {"authorized_historical_summary", "historical_summary"}:
        return "authorized_historical_summary"
    return "live"


def _collection_mode_label_zh(mode: str, *, short: bool = False) -> str:
    if mode == "archive_replay":
        return message("archived_records") if short else message("historical_records_from_an_earlier_collection")
    if mode == "mixed":
        return message("current_and_archived") if short else message("current_collection_and_archived_records")
    if mode == "authorized_historical_summary":
        return message("authorized_summary") if short else message("user_authorized_historical_summary_no_individual_records")
    if mode == "live":
        return message("current_collection")
    return message("no_collection_records_available")


def is_safe_http_url(url: str) -> bool:
    u = _clean_str(url)
    if not u or re.search(r"[\s<>\"']", u):
        return False
    return bool(re.match(r"^https?://[^\s]+$", u, re.I))


def canonicalize_url(url: str) -> str:
    """Canonicalize URL for source deduplication (strip tracking query params & trailing slash)."""
    u = _clean_str(url)
    if not u:
        return ""
    try:
        parts = urlsplit(u)
    except ValueError:
        return u.lower()
    scheme = parts.scheme.lower()
    netloc = parts.netloc.lower()
    if netloc.startswith("www."):
        netloc = netloc[4:]
    path = re.sub(r"/+$", "", parts.path) or "/"
    kept_q = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=False) if k.lower() not in _TRACKING_PARAMS]
    kept_q.sort()
    query = urlencode(kept_q)
    return urlunsplit((scheme, netloc, path, query, ""))


def sanitize_excerpt(text: str, *, max_len: int = 120) -> str:
    """Strip usernames/handles (`@user`, `u/user`) and pipe characters; NEVER expose author identities."""
    s = _clean_str(text)
    if not s:
        return ""
    # Redact Reddit u/username and social @handle mentions
    s = re.sub(r"(?:^|\s)/?u/[A-Za-z0-9_-]{2,40}\b", " [用户已隐去]", s)
    s = re.sub(r"(?:^|\s)@[A-Za-z0-9_.-]{2,40}\b", " [账号已隐去]", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = s.replace("|", "/")
    if len(s) > max_len:
        s = s[: max_len - 3].rstrip() + "..."
    if "[用户已隐去]" in s or "[账号已隐去]" in s:
        markers = {"[用户已隐去]": message("user_redacted"),
                   "[账号已隐去]": message("account_redacted")}
        parts = re.split(r"(\[用户已隐去\]|\[账号已隐去\])", s)
        return join_messages("", (markers.get(part, part) for part in parts))
    return s


def extract_social_calls(payload: Any) -> list[dict[str, Any]]:
    """Extract normalized call entries from standardized `{ok, calls:[...]}` or direct social/evidence_cards objects."""
    if isinstance(payload, dict):
        if isinstance(payload.get("calls"), list):
            return [c for c in payload["calls"] if isinstance(c, dict)]
        if "data" in payload and isinstance(payload.get("data"), dict) and (
            "platform" in payload["data"] or isinstance(payload["data"].get("evidence_cards"), list)
        ):
            return [payload]
        if "platform" in payload or isinstance(payload.get("evidence_cards"), list):
            return [{"ok": payload.get("status") not in {"unavailable", "error"}, "tool": "workspace_json", "data": payload}]
    if isinstance(payload, list):
        out = []
        for item in payload:
            if isinstance(item, dict) and ("platform" in item or isinstance(item.get("evidence_cards"), list)):
                out.append({"ok": item.get("status") not in {"unavailable", "error"}, "tool": "workspace_json", "data": item})
        return out
    return []


def _build_relevance_tokens(
    run_keyword: str,
    category_label: str,
    category_profile: str,
    target_skus: list[dict[str, Any]],
) -> set[str]:
    tokens: set[str] = set()
    sources = [run_keyword, category_label] + [str(s.get("title") or "") for s in target_skus[:5]]
    for src in sources:
        for w in re.findall(r"[a-z0-9]{3,}", src.lower()):
            if w not in _STOPWORDS:
                tokens.add(w)
                if w.endswith("s") and len(w) > 4:
                    tokens.add(w[:-1])
        for zh in re.findall(r"[\u4e00-\u9fff]{2,}", src):
            tokens.add(zh)
    if category_profile == "travel_vacuum_bags":
        tokens.update(
            {
                "vacuum", "compression", "compress", "space", "saver", "luggage", "suitcase",
                "carryon", "carry-on", "packing", "cube", "cubes", "pump", "valve", "zipper",
                "travel", "clothes", "clothing", "onebag", "ziploc", "reinflate", "suction",
                "真空", "压缩袋", "收纳袋", "抽气泵", "行李箱", "登机箱",
            }
        )
    return tokens


def _is_promotional_record(rec: dict[str, Any], text: str) -> tuple[bool, str]:
    rtype = _clean_str(rec.get("record_type")).lower()
    if rtype in PROMO_RECORD_TYPES:
        return True, message("record_type_identifies_promotional_or_distributor_content", rtype)
    if rec.get("is_promotional") is True or rec.get("is_affiliate") is True or rec.get("is_sponsored") is True or rec.get("is_distributor") is True:
        return True, message("marked_as_promotional_or_affiliate_content")
    m = _PROMO_TEXT_RE.search(text)
    if m:
        return True, message("promotional_language_detected_excluded_from_user_discussion", m.group(0))
    return False, ""


def _check_relevance_and_noise(
    rec: dict[str, Any],
    text: str,
    relevance_tokens: set[str],
    run_keyword: str,
) -> tuple[bool, str, str]:
    """Return `(is_ok, reason_zh, bucket)`."""
    if rec.get("category_mismatch") is True or rec.get("off_topic") is True:
        return False, message("marked_as_off_topic"), "off_topic"
    norm = _clean_str(text)
    low = norm.lower()
    if not norm:
        return False, message("empty_review_text"), "empty_text"
    if low in _GENERIC_FILLER_EXACT or _GENERIC_FILLER_RE.match(norm):
        return False, message("generic_response_without_specific_product_experience"), "generic_filler"
    compact_len = len(re.sub(r"[\s\W_]+", "", norm))
    if compact_len < 8 and not _EXPERIENCE_SIGNAL_RE.search(norm):
        return False, message("too_brief_to_establish_a_product_experience"), "generic_filler"

    # Compute token overlap against current category
    words = set(re.findall(r"[a-z0-9]{3,}", low))
    words_singular = {w[:-1] for w in words if w.endswith("s") and len(w) > 4}
    all_en = words | words_singular
    has_kw_overlap = bool(all_en & relevance_tokens) or any(
        tok in norm for tok in relevance_tokens if re.search(r"[\u4e00-\u9fff]", tok)
    )
    has_exp_signal = bool(_EXPERIENCE_SIGNAL_RE.search(norm))

    # Reject clearly unrelated domains unless the run keyword itself belongs to that domain
    for dom_name, dom_re in _UNRELATED_DOMAIN_GROUPS:
        if dom_re.search(norm) and not dom_re.search(run_keyword) and not has_kw_overlap:
            return False, message("off_topic_subject_unrelated_to", dom_name, run_keyword), "off_topic"

    if rec.get("on_topic") is True or rec.get("category_match") is True:
        return True, "", ""
    if has_kw_overlap:
        return True, "", ""
    if has_exp_signal and compact_len >= 18:
        # On-topic thread comment discussing product defect/usage without repeating category noun
        return True, "", ""
    return False, message("no_connection_to_or_specific_product_experience", run_keyword), "off_topic"


def _classify_social_themes(text: str, category_profile: str) -> list[dict[str, Any]]:
    matched: list[dict[str, Any]] = []
    for rule in SOCIAL_THEMES:
        doms = rule["domains"]
        if "any" not in doms and category_profile not in doms:
            continue
        if rule["pattern"].search(text):
            matched.append(rule)
    return matched


def _infer_sentiment(text: str) -> str:
    neg = bool(_NEG_SENTIMENT_RE.search(text))
    pos = bool(_POS_SENTIMENT_RE.search(text))
    if neg and not pos:
        return "negative"
    if pos and not neg:
        return "positive"
    if neg and pos:
        return "mixed"
    return "neutral"


def _combine_collection_modes(modes: list[str] | set[str]) -> str:
    s = {m for m in modes if m and m not in {"none", "uncollected"}}
    if not s:
        return "none"
    if "live" in s and "archive_replay" in s:
        return "mixed"
    if "archive_replay" in s:
        return "archive_replay"
    if "live" in s:
        return "live"
    if "authorized_historical_summary" in s:
        return "authorized_historical_summary"
    return sorted(s)[0]


def analyze_social_feedback(
    social_files: list[dict[str, Any]],
    *,
    run_keyword: str,
    category_label: str = "",
    category_profile: str = "generic",
    target_skus: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Normalize, deduplicate, filter, and synthesize Reddit/TikTok/YouTube social user discussions."""
    skus = target_skus or []
    rel_tokens = _build_relevance_tokens(run_keyword, category_label, category_profile, skus)

    platform_data: dict[str, dict[str, Any]] = {}
    for p in SOCIAL_PLATFORMS:
        platform_data[p] = {
            "platform": p,
            "label": PLATFORM_LABELS_ZH[p],
            "state": "uncollected",  # collected | empty | unavailable | uncollected
            "collection_mode": "uncollected",
            "collection_modes": [],
            "sources": [],
            "duplicate_sources_skipped": 0,
            "raw_record_count": 0,
            "empty_text_skipped_count": 0,
            "duplicate_records_removed": 0,
            "deduped_record_count": 0,
            "accepted_user_feedback_count": 0,
            "promotional_filtered_count": 0,
            "noise_rejected_count": 0,
            "rejected_count": 0,
            "unavailable_notes": [],
            "authorized_summaries": [],
        }

    seen_sources: set[tuple[str, str, str]] = set()
    seen_record_ids: dict[str, set[str]] = {p: set() for p in SOCIAL_PLATFORMS}
    seen_text_hashes: dict[str, set[str]] = {p: set() for p in SOCIAL_PLATFORMS}
    platform_modes_seen: dict[str, set[str]] = {p: set() for p in SOCIAL_PLATFORMS}

    accepted_records: list[dict[str, Any]] = []
    promotional_records: list[dict[str, Any]] = []
    rejected_records: list[dict[str, Any]] = []
    authorized_summaries: list[dict[str, Any]] = []
    raw_evidence_cards: list[tuple[str, dict[str, Any]]] = []
    duplicate_records_removed = 0
    empty_text_skipped_count = 0

    for fentry in social_files:
        rel = fentry["relative_path"]
        src_origin = fentry.get("source_origin", "")
        meta = fentry.get("meta") or {}
        if isinstance(meta.get("evidence_cards"), list):
            for card in meta["evidence_cards"]:
                if isinstance(card, dict):
                    raw_evidence_cards.append((rel, card))
        top_payload = fentry.get("payload")
        top_col_mode = (top_payload.get("collection_mode") or top_payload.get("source_mode")) if isinstance(top_payload, dict) else ""
        top_is_replay = bool(isinstance(top_payload, dict) and top_payload.get("is_archive_replay") is True)
        if isinstance(top_payload, dict) and isinstance(top_payload.get("evidence_cards"), list) and isinstance(top_payload.get("calls"), list):
            for card in top_payload["evidence_cards"]:
                if isinstance(card, dict):
                    raw_evidence_cards.append((rel, card))

        for call in extract_social_calls(top_payload):
            data = call.get("data")
            if not isinstance(data, dict):
                rejected_records.append({"file": rel, "platform": "unknown", "id": "N/A", "category": "invalid_schema", "reason": message("data_field_is_not_an_object")})
                continue

            if isinstance(data.get("evidence_cards"), list):
                for card in data["evidence_cards"]:
                    if isinstance(card, dict):
                        raw_evidence_cards.append((rel, card))
                if not _clean_str(data.get("platform") or meta.get("platform")):
                    # Standalone evidence_cards payload — do not touch platform collection states
                    continue

            plat = _clean_str(data.get("platform") or meta.get("platform")).lower()
            if plat not in platform_data:
                rejected_records.append(
                    {
                        "file": rel,
                        "platform": plat or message("empty"),
                        "id": "N/A",
                        "category": "invalid_schema",
                        "reason": message("unsupported_platform_supported_reddit_tiktok_and_youtube", plat or message("empty")),
                    }
                )
                continue

            pinfo = platform_data[plat]
            raw_status = _clean_str(data.get("status")).lower()
            if call.get("ok") is False and raw_status not in {"unavailable", "error"}:
                raw_status = "unavailable"
            if not raw_status:
                raw_status = "ok" if isinstance(data.get("records"), list) and len(data["records"]) > 0 else "empty"

            src_url = _clean_str(data.get("source_url") or meta.get("source_url"))
            canon_src = canonicalize_url(src_url)
            col_date = _clean_str(data.get("collection_date") or meta.get("collection_date"))
            req_id = _clean_str(call.get("request_id")) or None  # NEVER fabricate virtual request_id!
            tool_name = _clean_str(call.get("tool") or "workspace_json")
            record_mode = _clean_str(data.get("record_mode") or data.get("summary_mode") or "records").lower()
            is_auth_summary = record_mode == "authorized_historical_summary" or data.get("authorized_historical_summary") is not None
            raw_col_mode = (
                data.get("collection_mode")
                or data.get("source_mode")
                or call.get("collection_mode")
                or top_col_mode
                or meta.get("collection_mode")
            )
            is_replay_flag = bool(
                data.get("is_archive_replay") is True
                or call.get("is_archive_replay") is True
                or top_is_replay
                or meta.get("is_archive_replay") is True
            )
            col_mode = _normalize_collection_mode(
                raw_col_mode,
                is_archive_replay=is_replay_flag,
                is_auth_summary=is_auth_summary,
            )

            # Track source-level deduplication (prevents duplicate source accumulation)
            src_key = (plat, canon_src or f"file:{rel}", record_mode)
            is_dup_source = src_key in seen_sources
            if is_dup_source:
                pinfo["duplicate_sources_skipped"] += 1
            else:
                seen_sources.add(src_key)
                pinfo["sources"].append(
                    {
                        "source_url": src_url if is_safe_http_url(src_url) else "",
                        "collection_date": col_date or message("date_unspecified"),
                        "status": raw_status,
                        "tool": tool_name,
                        "request_id": req_id,
                        "record_mode": record_mode,
                        "collection_mode": col_mode,
                        "source_file": rel,
                        "source_origin": src_origin,
                    }
                )

            # Handle unavailable / error status cleanly (distinct from empty & uncollected!)
            if raw_status in {"unavailable", "error"}:
                reason = _clean_str(data.get("error") or data.get("reason") or data.get("message") or message("source_unavailable_or_restricted"))
                pinfo["unavailable_notes"].append(message("source_file_note", reason, rel))
                if pinfo["state"] == "uncollected":
                    pinfo["state"] = "unavailable"
                continue

            # Handle optional user-authorized historical summary WITHOUT fabricating individual records!
            if is_auth_summary:
                if data.get("user_authorized") is not True:
                    rejected_records.append(
                        {
                            "file": rel,
                            "platform": plat,
                            "id": "historical_summary",
                            "category": "unauthorized_summary",
                            "reason": message("historical_summary_lacks_explicit_user_authorized_true_consent"),
                        }
                    )
                    pinfo["rejected_count"] += 1
                    continue
                if is_dup_source:
                    continue
                platform_modes_seen[plat].add("authorized_historical_summary")
                raw_pts = data.get("summary_points")
                if raw_pts is None and isinstance(data.get("authorized_historical_summary"), dict):
                    raw_pts = data["authorized_historical_summary"].get("summary_points")
                elif raw_pts is None and isinstance(data.get("authorized_historical_summary"), list):
                    raw_pts = data["authorized_historical_summary"]
                pts_clean: list[dict[str, str]] = []
                for idx_pt, pt in enumerate(raw_pts or [], 1):
                    if isinstance(pt, str) and _clean_str(pt):
                        pts_clean.append({"point_id": f"{plat}-auth-{idx_pt}", "theme": message("historical_summary_finding"), "summary": sanitize_excerpt(pt, max_len=180)})
                    elif isinstance(pt, dict) and _clean_str(pt.get("summary") or pt.get("text")):
                        pts_clean.append(
                            {
                                "point_id": _clean_str(pt.get("id") or f"{plat}-auth-{idx_pt}"),
                                "theme": _clean_str(pt.get("theme") or message("historical_summary_finding")),
                                "summary": sanitize_excerpt(_clean_str(pt.get("summary") or pt.get("text")), max_len=180),
                            }
                        )
                summary_entry = {
                    "platform": plat,
                    "label": PLATFORM_LABELS_ZH[plat],
                    "source_url": src_url if is_safe_http_url(src_url) else "",
                    "collection_date": col_date or message("date_unspecified"),
                    "authorization_note": _clean_str(data.get("authorization_note") or message("user_authorized_historical_summary_from_an_earlier_collection")),
                    "summary_points": pts_clean,
                    "source_file": rel,
                }
                authorized_summaries.append(summary_entry)
                pinfo["authorized_summaries"].append(summary_entry)
                if pinfo["state"] in {"uncollected", "unavailable", "empty"}:
                    pinfo["state"] = "collected"
                continue

            platform_modes_seen[plat].add(col_mode)
            raw_records = data.get("records") if isinstance(data.get("records"), list) else []
            if raw_status == "empty" or len(raw_records) == 0:
                if pinfo["state"] in {"uncollected", "unavailable"}:
                    pinfo["state"] = "empty"
                continue

            # Process individual records (strictly deduped, privacy-scrubbed, promo-isolated, relevance-checked)
            for idx_r, r in enumerate(raw_records, 1):
                if not isinstance(r, dict):
                    continue
                pinfo["raw_record_count"] += 1
                rec_id = _clean_str(r.get("id") or r.get("record_id") or r.get("comment_id") or r.get("post_id"))
                raw_text = _clean_str(
                    r.get("text")
                    or r.get("body")
                    or r.get("content")
                    or r.get("caption")
                    or r.get("title")
                    or r.get("description")
                )
                rec_url = _clean_str(r.get("url") or src_url)
                safe_url = rec_url if is_safe_http_url(rec_url) else (src_url if is_safe_http_url(src_url) else "")
                rtype = _clean_str(r.get("record_type") or "comment").lower()

                if not raw_text:
                    empty_text_skipped_count += 1
                    pinfo["empty_text_skipped_count"] += 1
                    pinfo["rejected_count"] += 1
                    rejected_records.append(
                        {
                            "file": rel,
                            "platform": plat,
                            "id": rec_id or f"row-{idx_r}",
                            "category": "empty_text",
                            "reason": message("empty_record_skipped"),
                        }
                    )
                    continue

                norm_text_hash = hashlib.sha256(re.sub(r"\W+", "", raw_text.lower()).encode("utf-8")).hexdigest()[:16]
                final_id = rec_id or f"{plat}-{norm_text_hash[:8]}"

                # Cross-call / cross-file deduplication by ID and content hash
                if final_id in seen_record_ids[plat] or norm_text_hash in seen_text_hashes[plat]:
                    duplicate_records_removed += 1
                    pinfo["duplicate_records_removed"] += 1
                    continue
                seen_record_ids[plat].add(final_id)
                seen_text_hashes[plat].add(norm_text_hash)
                pinfo["deduped_record_count"] += 1

                # Step 1: Quarantine promotional/distributor/affiliate videos & ads
                is_promo, promo_reason = _is_promotional_record(r, raw_text)
                if is_promo:
                    pinfo["promotional_filtered_count"] += 1
                    promotional_records.append(
                        {
                            "id": final_id,
                            "platform": plat,
                            "record_type": rtype,
                            "url": safe_url,
                            "excerpt": sanitize_excerpt(raw_text, max_len=100),
                            "reason": promo_reason,
                            "source_file": rel,
                        }
                    )
                    continue

                # Step 2: Reject off-category or generic filler comments
                ok_rel, rej_reason, rej_bucket = _check_relevance_and_noise(r, raw_text, rel_tokens, run_keyword)
                if not ok_rel:
                    pinfo["noise_rejected_count"] += 1
                    pinfo["rejected_count"] += 1
                    rejected_records.append(
                        {
                            "file": rel,
                            "platform": plat,
                            "id": final_id,
                            "category": rej_bucket,
                            "excerpt": sanitize_excerpt(raw_text, max_len=60),
                            "reason": rej_reason,
                        }
                    )
                    continue

                themes = _classify_social_themes(raw_text, category_profile)
                sentiment = _infer_sentiment(raw_text)
                pinfo["accepted_user_feedback_count"] += 1
                pinfo["state"] = "collected"
                accepted_records.append(
                    {
                        "id": final_id,
                        "platform": plat,
                        "record_type": rtype,
                        "url": safe_url,
                        "source_url": src_url if is_safe_http_url(src_url) else "",
                        "collection_date": col_date or message("date_unspecified"),
                        "collection_mode": col_mode,
                        "excerpt": sanitize_excerpt(raw_text, max_len=130),
                        "theme_ids": [t["theme_id"] for t in themes],
                        "sentiment": sentiment,
                        "source_file": rel,
                    }
                )

            # If call had records but all were filtered/promo and platform had no accepted records yet, mark as empty (queried, 0 valid user discussions)
            if pinfo["state"] in {"uncollected", "unavailable"}:
                pinfo["state"] = "empty"

    # Finalize per-platform and overall collection_mode metadata
    all_modes_seen: set[str] = set()
    for p in SOCIAL_PLATFORMS:
        mset = platform_modes_seen[p]
        platform_data[p]["collection_modes"] = sorted(mset)
        platform_data[p]["collection_mode"] = _combine_collection_modes(mset) if mset else "uncollected"
        all_modes_seen.update(mset)
    record_modes_seen = {r["collection_mode"] for r in accepted_records}
    overall_collection_mode = _combine_collection_modes(record_modes_seen or all_modes_seen)
    overall_mode_label_zh = _collection_mode_label_zh(overall_collection_mode)

    # Verify optional Agent-authored generic `evidence_cards` FIRST, strictly against accepted real records & ingested sources.
    # NEVER render a card with 0 verified evidence_ids or an ungrounded counterexample!
    accepted_by_id: dict[str, dict[str, Any]] = {r["id"]: r for r in accepted_records}
    valid_source_canon: set[str] = {
        canonicalize_url(s["source_url"])
        for p in platform_data.values()
        for s in p["sources"]
        if s.get("source_url")
    }
    verified_evidence_cards: list[dict[str, Any]] = []
    dropped_evidence_cards: list[dict[str, Any]] = []
    seen_card_ids: set[str] = set()

    for idx_c, (card_file, card) in enumerate(raw_evidence_cards, 1):
        cid = _clean_str(card.get("card_id") or card.get("id") or f"card-{idx_c}")
        if cid in seen_card_ids:
            continue
        seen_card_ids.add(cid)
        topic = sanitize_excerpt(_clean_str(card.get("topic") or card.get("issue") or card.get("title")), max_len=90)
        obs_zh = sanitize_excerpt(_clean_str(card.get("observation_zh") or card.get("observation") or card.get("summary_zh")), max_len=240)
        act_zh = sanitize_excerpt(_clean_str(card.get("action_zh") or card.get("action") or card.get("recommendation_zh")), max_len=240)
        target_sec = _clean_str(card.get("target_section") or card.get("section") or "all").lower()
        if target_sec not in {"selection", "qc", "listing_marketing", "all"}:
            target_sec = "all"

        raw_ev_ids = card.get("evidence_ids") if isinstance(card.get("evidence_ids"), list) else []
        verified_ev_refs: list[dict[str, Any]] = []
        dropped_ev_ids: list[str] = []
        seen_ev_id: set[str] = set()
        for raw_eid in raw_ev_ids:
            eid = _clean_str(raw_eid)
            if not eid or eid in seen_ev_id:
                continue
            seen_ev_id.add(eid)
            rec = accepted_by_id.get(eid)
            if rec is None:
                dropped_ev_ids.append(eid)
                continue
            verified_ev_refs.append(
                {
                    "id": rec["id"],
                    "platform": rec["platform"],
                    "url": rec["url"],
                    "source_url": rec["source_url"],
                    "collection_mode": rec["collection_mode"],
                    "excerpt": rec["excerpt"],
                }
            )

        # Optional card-level source_url check: if provided, verify it belongs to ingested sources
        raw_card_sources = card.get("source_urls") if isinstance(card.get("source_urls"), list) else ([card["source_url"]] if card.get("source_url") else [])
        unverified_card_sources = [
            _clean_str(su)
            for su in raw_card_sources
            if _clean_str(su) and canonicalize_url(_clean_str(su)) not in valid_source_canon
        ]

        if not topic or not obs_zh or not act_zh or not verified_ev_refs:
            reasons = []
            if not topic:
                reasons.append(message("missing_topic"))
            if not obs_zh:
                reasons.append(message("missing_observation_zh"))
            if not act_zh:
                reasons.append(message("missing_action_zh"))
            if not verified_ev_refs:
                reasons.append(message("no_verified_reference_id_invalid_ids", ', '.join(dropped_ev_ids) or message("empty")))
            dropped_evidence_cards.append(
                {
                    "card_id": cid,
                    "topic": topic or message("untitled_card"),
                    "file": card_file,
                    "dropped_evidence_ids": dropped_ev_ids,
                    "reason": join_messages(message("clause_separator"), reasons),
                }
            )
            continue

        # Verify counterexample_ids strictly against accepted real records as well
        raw_ce_ids = card.get("counterexample_ids") if isinstance(card.get("counterexample_ids"), list) else []
        verified_ce_refs: list[dict[str, Any]] = []
        dropped_ce_ids: list[str] = []
        seen_ce_id: set[str] = set()
        for raw_cid in raw_ce_ids:
            ceid = _clean_str(raw_cid)
            if not ceid or ceid in seen_ce_id:
                continue
            seen_ce_id.add(ceid)
            rec = accepted_by_id.get(ceid)
            if rec is None:
                dropped_ce_ids.append(ceid)
                continue
            verified_ce_refs.append(
                {
                    "id": rec["id"],
                    "platform": rec["platform"],
                    "url": rec["url"],
                    "source_url": rec["source_url"],
                    "collection_mode": rec["collection_mode"],
                    "excerpt": rec["excerpt"],
                }
            )
        raw_ce_zh = sanitize_excerpt(_clean_str(card.get("counterexample_zh") or card.get("counterexample")), max_len=200)
        # Only retain counterexample_zh if backed by >=1 verified real counterexample record ID!
        verified_ce_zh = raw_ce_zh if verified_ce_refs else ""

        verified_evidence_cards.append(
            {
                "card_id": cid,
                "topic": topic,
                "target_section": target_sec,
                "observation_zh": obs_zh,
                "action_zh": act_zh,
                "evidence_ids": [r["id"] for r in verified_ev_refs],
                "evidence_refs": verified_ev_refs,
                "dropped_evidence_ids": dropped_ev_ids,
                "counterexample_zh": verified_ce_zh,
                "counterexample_ids": [r["id"] for r in verified_ce_refs],
                "counterexample_refs": verified_ce_refs,
                "dropped_counterexample_ids": dropped_ce_ids,
                "unverified_source_urls_ignored": unverified_card_sources,
                "collection_mode": _combine_collection_modes({r["collection_mode"] for r in verified_ev_refs}),
                "source_file": card_file,
            }
        )

    # Synthesize recommendations:
    # When verified human/Agent `evidence_cards` exist, PRIORITIZE cards exclusively and NEVER emit unsubstantiated regex theme count statistics!
    total_accepted = len(accepted_records)
    theme_summary: list[dict[str, Any]] = []
    selection_insights: list[dict[str, Any]] = []
    qc_cross_checks: list[dict[str, Any]] = []
    listing_marketing_recs: list[dict[str, Any]] = []
    synthesis_mode = "evidence_cards" if verified_evidence_cards else "regex_fallback"

    if verified_evidence_cards:
        for c in verified_evidence_cards:
            first_ref = c["evidence_refs"][0]
            if c["target_section"] in {"selection", "all"}:
                selection_insights.append(
                    {
                        "theme_name": c["topic"],
                        "count": len(c["evidence_refs"]),
                        "share_pct": None,
                        "evidence_ids": c["evidence_ids"],
                        "sample_excerpt": first_ref["excerpt"],
                        "sample_url": first_ref["url"],
                        "note": c["observation_zh"],
                        "source_kind": "verified_evidence_card",
                    }
                )
            if c["target_section"] in {"qc", "all"}:
                qc_cross_checks.append(
                    {
                        "theme_name": c["topic"],
                        "count": len(c["evidence_refs"]),
                        "evidence_ids": c["evidence_ids"],
                        "evidence_refs": c["evidence_refs"],
                        "qc_action": c["action_zh"],
                        "source_kind": "verified_evidence_card",
                    }
                )
            listing_marketing_recs.append(
                {
                    "theme_name": c["topic"],
                    "count": len(c["evidence_refs"]),
                    "evidence_ids": c["evidence_ids"],
                    "evidence_refs": c["evidence_refs"],
                    "recommendation": c["action_zh"],
                    "source_kind": "verified_evidence_card",
                    "collection_mode": c["collection_mode"],
                }
            )
    else:
        # Fallback ONLY when no verified evidence_cards are provided: aggregate strictly fault-matched themes ONLY (never fabricate faults from neutral chatter)
        theme_rule_by_id = {t["theme_id"]: t for t in SOCIAL_THEMES}
        theme_hits: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for rec in accepted_records:
            for tid in rec["theme_ids"]:
                if tid in theme_rule_by_id:
                    theme_hits[tid].append(rec)

        for tid, hits in sorted(theme_hits.items(), key=lambda kv: (-len(kv[1]), kv[0])):
            rule = theme_rule_by_id[tid]
            tname = rule["theme_name"]
            plat_counts = Counter(h["platform"] for h in hits)
            hit_mode = _combine_collection_modes({h["collection_mode"] for h in hits})
            ev_refs = [
                {
                    "id": h["id"],
                    "platform": h["platform"],
                    "url": h["url"],
                    "excerpt": h["excerpt"],
                }
                for h in hits[:3]
            ]
            theme_summary.append(
                {
                    "theme_id": tid,
                    "theme_name": tname,
                    "count": len(hits),
                    "share_pct": round(len(hits) / total_accepted * 100.0, 1) if total_accepted else 0.0,
                    "platform_breakdown": dict(plat_counts),
                    "collection_mode": hit_mode,
                    "evidence_refs": ev_refs,
                    "qc_check": rule["qc_check"],
                    "marketing_angle": rule["marketing_angle"],
                }
            )

        for ts in theme_summary[:4]:
            ref_ids = [e["id"] for e in ts["evidence_refs"]]
            first_ref = ts["evidence_refs"][0]
            selection_insights.append(
                {
                    "theme_name": ts["theme_name"],
                    "count": ts["count"],
                    "share_pct": ts["share_pct"],
                    "evidence_ids": ref_ids,
                    "sample_excerpt": first_ref["excerpt"],
                    "sample_url": first_ref["url"],
                    "note": message("appears_in_discussions_this_is_qualitative_evidence_of", ts['theme_name'], ts['count'], total_accepted, ts['share_pct']),
                    "source_kind": "verified_records",
                }
            )
            qc_cross_checks.append(
                {
                    "theme_name": ts["theme_name"],
                    "count": ts["count"],
                    "evidence_ids": ref_ids,
                    "evidence_refs": ts["evidence_refs"][:2],
                    "qc_action": ts["qc_check"],
                    "source_kind": "verified_records",
                }
            )
            listing_marketing_recs.append(
                {
                    "theme_name": ts["theme_name"],
                    "count": ts["count"],
                    "evidence_ids": ref_ids,
                    "evidence_refs": ts["evidence_refs"][:2],
                    "recommendation": ts["marketing_angle"],
                    "source_kind": "verified_records",
                    "collection_mode": ts["collection_mode"],
                }
            )

    # Append authorized historical summary points cleanly WITHOUT mixing into record counts
    for auth in authorized_summaries:
        for pt in auth["summary_points"][:3]:
            listing_marketing_recs.append(
                {
                    "theme_name": message("authorized_historical_summary", auth['label'], pt['theme']),
                    "count": None,
                    "evidence_ids": [pt["point_id"]],
                    "evidence_refs": [{"id": pt["point_id"], "platform": auth["platform"], "url": auth["source_url"], "excerpt": pt["summary"]}],
                    "recommendation": message("recheck_the_authorized_historical_finding_with_a_current"),
                    "source_kind": "authorized_historical_summary",
                    "collection_mode": "authorized_historical_summary",
                }
            )

    # Preserve positive / balanced counter-feedback automatically (exclude records already cited as negative complaints to prevent self-contradiction)
    negative_cited_ids: set[str] = {
        rid
        for ins in selection_insights
        for rid in (ins.get("evidence_ids") or [])
    } | {
        r["id"]
        for rc in listing_marketing_recs
        for r in (rc.get("evidence_refs") or [])
    }
    positive_counter_feedback: list[dict[str, Any]] = [
        {
            "id": r["id"],
            "platform": r["platform"],
            "url": r["url"],
            "excerpt": r["excerpt"],
            "sentiment": r["sentiment"],
        }
        for r in accepted_records
        if r["sentiment"] == "positive" and r["id"] not in negative_cited_ids
    ]
    if not positive_counter_feedback:
        positive_counter_feedback = [
            {
                "id": r["id"],
                "platform": r["platform"],
                "url": r["url"],
                "excerpt": r["excerpt"],
                "sentiment": r["sentiment"],
            }
            for r in accepted_records
            if r["sentiment"] == "mixed" and r["id"] not in negative_cited_ids
        ]

    state_summary = {p: platform_data[p]["state"] for p in SOCIAL_PLATFORMS}
    limitations = [
        message("purchase_status_social_posts_and_comments_provide_qualitative"),
        message("sampling_bias_enthusiasts_and_users_with_strong_complaints"),
        message("promotions_and_privacy_promotional_videos_are_excluded_from"),
    ]
    if "archive_replay" in all_modes_seen:
        limitations.insert(
            0,
            message("archived_sources_these_records_reflect_their_collection_date"),
        )

    return {
        "has_social_stage": len(social_files) > 0,
        "collection_mode": overall_collection_mode,
        "collection_mode_label_zh": overall_mode_label_zh,
        "collection_modes_seen": sorted(all_modes_seen),
        "synthesis_mode": synthesis_mode,
        "platform_states": state_summary,
        "platforms": [platform_data[p] for p in SOCIAL_PLATFORMS],
        "total_raw_records": sum(platform_data[p]["raw_record_count"] for p in SOCIAL_PLATFORMS),
        "total_deduped_records": sum(platform_data[p]["deduped_record_count"] for p in SOCIAL_PLATFORMS),
        "total_accepted_user_feedback": total_accepted,
        "total_promotional_filtered": len(promotional_records),
        "total_noise_rejected": sum(platform_data[p]["noise_rejected_count"] for p in SOCIAL_PLATFORMS),
        "total_rejected_records": len(rejected_records),
        "total_empty_text_skipped": empty_text_skipped_count,
        "total_duplicate_records_removed": duplicate_records_removed,
        "total_duplicate_sources_skipped": sum(platform_data[p]["duplicate_sources_skipped"] for p in SOCIAL_PLATFORMS),
        "accepted_records": accepted_records,
        "positive_counter_feedback": positive_counter_feedback,
        "promotional_records": promotional_records,
        "rejected_records": rejected_records,
        "authorized_historical_summaries": authorized_summaries,
        "verified_evidence_cards": verified_evidence_cards,
        "dropped_evidence_cards": dropped_evidence_cards,
        "theme_summary": theme_summary,
        "selection_insights": selection_insights,
        "qc_cross_checks": qc_cross_checks,
        "listing_marketing_recs": listing_marketing_recs,
        "limitations": limitations,
    }


def _fmt_ref_link(ref: dict[str, Any]) -> str:
    rid = ref["id"]
    plat = PLATFORM_LABELS_ZH.get(ref.get("platform", ""), ref.get("platform", ""))
    exc = ref.get("excerpt", "")
    url = ref.get("url", "")
    tag = f"[{plat} `{rid}`]({url})" if is_safe_http_url(url) else f"{plat} `{rid}`"
    return f"{tag} “{exc}”"


def _fmt_id_link(ref: dict[str, Any]) -> str:
    rid = ref["id"]
    plat = PLATFORM_LABELS_ZH.get(ref.get("platform", ""), ref.get("platform", ""))
    url = ref.get("url", "")
    return f"[{plat} `{rid}`]({url})" if is_safe_http_url(url) else f"{plat} `{rid}`"


def render_social_selection_bullets(social: dict[str, Any] | None) -> tuple[list[str], list[str]]:
    """Return `(advice_bullets, risk_bullets)` to weave verified social evidence into Chapter 1."""
    if not social:
        return [], []
    advice: list[str] = []
    risks: list[str] = []
    n_acc = social["total_accepted_user_feedback"]
    n_auth = len(social["authorized_historical_summaries"])
    states = social["platform_states"]
    mode_lbl = social.get("collection_mode_label_zh") or _collection_mode_label_zh(social.get("collection_mode", "live"))

    if n_acc > 0:
        cards = social.get("verified_evidence_cards") or []
        pos_list = social.get("positive_counter_feedback") or []
        if cards:
            sel_cards = [c for c in cards if c["target_section"] in {"selection", "all"}] or cards
            card_bits = []
            for c in sel_cards[:3]:
                ids_str = tr("list_separator").join(f"`{i}`" for i in c["evidence_ids"][:2])
                card_bits.append(tr("evidence", c['topic'], ids_str))
            pos_note = ""
            ce_ids = list(dict.fromkeys(r["id"] for c in cards for r in c.get("counterexample_refs") or []))
            if ce_ids:
                pos_note = tr("verified_counterexamples_include", tr("code_list_separator").join(ce_ids[:2]))
            advice.append(
                tr("social_findings_verified_cards_discussions_survived_screening_issues", mode_lbl, len(cards), n_acc, tr("list_separator").join(card_bits), pos_note)
            )
        else:
            top_t = social["selection_insights"][:2]
            if top_t:
                parts = []
                for ins in top_t:
                    ids_str = tr("list_separator").join(f"`{i}`" for i in ins["evidence_ids"][:2])
                    parts.append(tr("records_evidence", ins['theme_name'], ins['count'], n_acc, ids_str))
                pos_note = tr("positive_accounts_include", pos_list[0]['id']) if pos_list else ""
                advice.append(
                    tr("social_findings_screened_discussions_raise_these_concerns_test", mode_lbl, n_acc, tr("list_separator").join(parts), pos_note)
                )
            else:
                advice.append(
                    tr("social_findings_the_screened_discussions_have_no_verified", mode_lbl, n_acc)
                )
    elif n_auth > 0:
        advice.append(
            tr("historical_context_authorized_summaries_provide_qualitative_context_on", n_auth)
        )
    else:
        uncol = [PLATFORM_LABELS_ZH[p] for p, st in states.items() if st == "uncollected"]
        unavail = [PLATFORM_LABELS_ZH[p] for p, st in states.items() if st == "unavailable"]
        empt = [PLATFORM_LABELS_ZH[p] for p, st in states.items() if st == "empty"]
        status_bits = []
        if empt:
            status_bits.append(tr("no_results", '/'.join(empt)))
        if unavail:
            status_bits.append(tr("source_unavailable", '/'.join(unavail)))
        if uncol:
            status_bits.append(tr("not_collected_2", '/'.join(uncol)))
        risks.append(
            tr("social_evidence_gap_no_usable_individual_discussions_product", tr("clause_separator").join(status_bits))
        )
    return advice, risks


def render_social_qc_subsection(social: dict[str, Any] | None) -> str:
    """Render concise Chapter 8 subsection cross-checking social user discussions with sample QC."""
    if not social:
        return ""
    cards = social.get("verified_evidence_cards") or []
    qc_cards = [c for c in cards if c["target_section"] in {"qc", "all"}] or cards
    checks = social.get("qc_cross_checks") or []
    n_acc = social["total_accepted_user_feedback"]
    mode_lbl = social.get("collection_mode_label_zh") or _collection_mode_label_zh(social.get("collection_mode", "live"))
    lines: list[str] = [
        tr("8_4_sample_checks_informed_by_social_discussion"),
        "",
    ]
    if qc_cards:
        lines.extend(
            [
                tr("these_verified_cards_draw_on_screened_discussions_promotional", len(qc_cards), mode_lbl, n_acc),
                "",
                tr("issue_social_observation_traceable_anonymized_evidence_sample_or"),
                "|---|---|---|---|",
            ]
        )
        for c in qc_cards:
            ev_str = tr("clause_separator").join(_fmt_ref_link(r) for r in c["evidence_refs"])
            lines.append(report_format("| {0} | {1} | {2} | {3} |", c['topic'], c['observation_zh'], ev_str, c['action_zh']))
        lines.append("")
        return "\n".join(lines)

    if not checks:
        lines.append(tr("no_screened_social_discussions_establish_a_recurring_sample"))
        lines.append("")
        return "\n".join(lines)

    lines.extend(
        [
            tr("the_following_checks_draw_on_screened_discussions_excluding", n_acc, mode_lbl),
            "",
            tr("recurring_concern_mentions_traceable_anonymized_evidence_sample_check"),
            "|---|---:|---|---|",
        ]
    )
    for ck in checks:
        ev_str = tr("clause_separator").join(_fmt_ref_link(r) for r in ck["evidence_refs"])
        lines.append(report_format("| {0} | {1} | {2} | {3} |", ck['theme_name'], ck['count'], ev_str, ck['qc_action']))
    lines.append("")
    return "\n".join(lines)


def render_social_chapter_md(social: dict[str, Any]) -> str:
    """Render Chapter 11: Social Media User Discussion Evidence, Marketing Angles & Sample Boundaries."""
    state_zh = {
        "collected": tr("discussion_available"),
        "empty": tr("searched_0_results"),
        "unavailable": tr("source_unavailable_or_restricted"),
        "uncollected": tr("not_collected"),
    }
    mode_lbl = social.get("collection_mode_label_zh") or _collection_mode_label_zh(social.get("collection_mode", "live"))
    lines: list[str] = [
        tr("11_social_evidence_from_reddit_tiktok_and_youtube"),
        "",
        tr("scope_public_discussions_describe_use_cases_and_concerns", mode_lbl),
        "",
        tr("11_1_sources_collection_and_screening_by_platform"),
        "",
        tr("platform_status_sources_dates_and_method_raw_unique"),
        "|---|---|---|---:|---:|---:|---|",
    ]
    for p in social["platforms"]:
        st_lbl = state_zh.get(p["state"], p["state"])
        src_parts = []
        for idx_s, s in enumerate(p["sources"], 1):
            tag = tr("social_source_link", idx_s, s['source_url']) if s["source_url"] else tr("source_no_link", idx_s)
            s_mode = s.get("collection_mode") or ("authorized_historical_summary" if s["record_mode"] == "authorized_historical_summary" else "live")
            mode_tag = display(_collection_mode_label_zh(s_mode, short=True))
            src_parts.append(f"{tag}({s['collection_date']}·{mode_tag})")
        src_cell = tr("list_separator").join(src_parts) if src_parts else "—"
        if p["duplicate_sources_skipped"]:
            src_cell = tr("duplicate_sources_skipped", src_cell, p['duplicate_sources_skipped'])
        if p["unavailable_notes"]:
            src_cell = (src_cell + tr("clause_separator") if src_cell != "—" else "") + tr("clause_separator").join(map(display, p["unavailable_notes"]))
        filt_cell = tr("promotional_other_exclusions", p['promotional_filtered_count'], p['rejected_count'])
        lines.append(
            report_format(
                "| {0} | **{1}** | {2} | {3} | {4} | {5} | {6} |",
                p['label'],
                st_lbl,
                src_cell,
                p['raw_record_count'],
                p['deduped_record_count'],
                p['accepted_user_feedback_count'],
                filt_cell,
            )
        )
    lines.append("")
    lines.append(
        tr("screening_across_platforms_raw_records", mode_lbl, social['total_raw_records'])
        + (tr("empty_records_skipped", social['total_empty_text_skipped']) if social.get("total_empty_text_skipped") else "")
        + tr("duplicate_records_removed_duplicate_sources_skipped", social['total_duplicate_records_removed'], social['total_duplicate_sources_skipped'])
        + tr("unique_records", social['total_deduped_records'])
        + tr("promotions_and_off_topic_or_generic_comments_excluded", social['total_promotional_filtered'], social['total_noise_rejected'])
        + tr("accepted_discussions", social['total_accepted_user_feedback'])
    )
    lines.append("")

    # Listing & Marketing recommendations with full traceability (prefer verified Agent evidence_cards when present!)
    lines.extend([tr("11_2_findings_actions_and_supporting_evidence"), ""])
    v_cards = social.get("verified_evidence_cards") or []
    d_cards = social.get("dropped_evidence_cards") or []
    recs = social.get("listing_marketing_recs") or []
    pos_fb = social.get("positive_counter_feedback") or []

    if v_cards:
        lines.extend(
            [
                tr("these_evidence_cards_have_verified_source_ids_they", len(v_cards), mode_lbl),
                "",
                tr("issue_observation_product_sampling_or_marketing_action_verified"),
                "|---|---|---|---|",
            ]
        )
        card_ce_seen: set[str] = set()
        card_ce_refs: list[dict[str, Any]] = []
        for c in v_cards:
            ev_txt = tr("clause_separator").join(_fmt_ref_link(r) for r in c["evidence_refs"])
            if c.get("counterexample_refs"):
                for cr in c["counterexample_refs"]:
                    if cr["id"] not in card_ce_seen:
                        card_ce_seen.add(cr["id"])
                        card_ce_refs.append(cr)
                ce_links = tr("clause_separator").join(_fmt_ref_link(r) for r in c["counterexample_refs"])
                ce_prefix = tr("counterexample", c['counterexample_zh'], ce_links) if c.get("counterexample_zh") else tr("counterexample_2", ce_links)
                ev_txt = tr("evidence_with_counterexample", ev_txt, ce_prefix)
            lines.append(report_format("| **{0}** | {1} | {2} | {3} |", c['topic'], c['observation_zh'], c['action_zh'], ev_txt))
        lines.append("")
        if card_ce_refs:
            lines.append(tr("verified_positive_or_contrary_accounts", len(card_ce_refs)))
            for pf in card_ce_refs:
                lines.append(f"  - {_fmt_ref_link(pf)}")
            lines.append("")
        if d_cards:
            lines.append(tr("evidence_cards_excluded_after_verification", len(d_cards)))
            for dc in d_cards:
                lines.append(tr("rejected_card", dc['card_id'], dc['topic'], dc['file'], dc['reason']))
            lines.append("")
    elif recs:
        lines.extend(
            [
                tr("theme_or_objection_evidence_type_traceable_id_excerpt"),
                "|---|---|---|---|",
            ]
        )
        for rc in recs:
            rc_mode = rc.get("collection_mode") or social.get("collection_mode", "live")
            if rc["source_kind"] == "authorized_historical_summary":
                kind_lbl = tr("user_authorized_historical_summary_no_individual_records")
            else:
                kind_lbl = tr("mentions", _collection_mode_label_zh(rc_mode, short=True), rc['count'])
            ev_txt = tr("clause_separator").join(_fmt_ref_link(r) for r in rc["evidence_refs"])
            lines.append(report_format("| {0} | {1} | {2} | {3} |", rc['theme_name'], kind_lbl, ev_txt, rc['recommendation']))
        lines.append("")
        # In fallback mode (no evidence_cards), show at most 2 concise positive counter-feedback records if present
        pure_pos = [pf for pf in pos_fb if pf.get("sentiment") == "positive"] or pos_fb
        if pure_pos:
            lines.append(tr("positive_or_contrary_experiences_for_context"))
            for pf in pure_pos[:2]:
                lines.append(f"  - {_fmt_ref_link(pf)}")
            lines.append("")
    else:
        if social["total_accepted_user_feedback"] > 0:
            lines.append(
                tr("the_screened_discussions_have_no_verified_cards_or", social['total_accepted_user_feedback'], mode_lbl)
            )
        else:
            lines.append(tr("no_usable_social_discussions_or_authorized_historical_summaries"))
        lines.append("")

    next_sec = 3
    # Authorized historical summaries (strictly separated, zero fabricated individual records)
    if social["authorized_historical_summaries"]:
        lines.extend([tr("11_authorized_historical_summaries", next_sec), ""])
        next_sec += 1
        for auth in social["authorized_historical_summaries"]:
            link_txt = tr("original_source", auth['source_url']) if auth["source_url"] else tr("no_external_link")
            lines.append(tr("date_file", auth['label'], auth['collection_date'], link_txt, auth['source_file'], auth['authorization_note']))
            for pt in auth["summary_points"]:
                lines.append(f"  - `{pt['point_id']}`【{pt['theme']}】：{pt['summary']}")
        lines.append("")

    # Compact quarantine & filtering audit — NEVER dump spam copy or irrelevant rejected comment quotes into the chapter!
    if social["promotional_records"] or social["rejected_records"]:
        lines.extend([tr("11_excluded_promotional_and_unrelated_records", next_sec), ""])
        next_sec += 1
        if social["promotional_records"]:
            promo_by_plat: dict[str, list[dict[str, Any]]] = defaultdict(list)
            for pr in social["promotional_records"]:
                promo_by_plat[pr["platform"]].append(pr)
            plat_bits = []
            for pkey, plist in promo_by_plat.items():
                id_links = tr("list_separator").join(_fmt_id_link(x) for x in plist[:4])
                more = tr("records_in_total", len(plist)) if len(plist) > 4 else tr("records", len(plist))
                plat_bits.append(f"{PLATFORM_LABELS_ZH.get(pkey, pkey)} {id_links}{more}")
            lines.append(
                tr("promotional_records_excluded_from_the_discussion", len(social['promotional_records']))
                + tr("clause_separator").join(plat_bits)
                + tr("promotional_record_type_or_affiliate_language_see_merchant")
            )
        if social["rejected_records"]:
            bucket_labels = {
                "empty_text": tr("empty_text"),
                "generic_filler": tr("generic_or_too_short"),
                "off_topic": tr("off_topic"),
                "unauthorized_summary": tr("unauthorized_historical_summary"),
                "invalid_schema": tr("invalid_structure"),
            }
            bucket_counts = Counter(rj.get("category") or "off_topic" for rj in social["rejected_records"])
            b_bits = [tr("exclusion_count", bucket_labels.get(k, k), v) for k, v in bucket_counts.most_common()]
            lines.append(
                tr("excluded_records_off_topic_generic_or_empty", len(social['rejected_records']))
                + tr("clause_separator").join(b_bits)
                + tr("full_details_in_merchant_decisions_json")
            )
        lines.append("")

    # Explicit sample boundaries & limitations
    lines.extend([tr("11_sample_limitations", next_sec), ""])
    for lim in social["limitations"]:
        lines.append(f"- {lim}")
    lines.append("")
    return "\n".join(lines).strip() + "\n"
