"""Merchant-facing report text. Analysis and machine exports use the original values."""

import json
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
from string import Formatter

LANGUAGES = ("zh", "en", "pt-BR")
MESSAGES = json.loads(Path(__file__).with_name("report_messages.json").read_text(encoding="utf-8"))
CURRENCIES = {"US": "USD", "CA": "CAD", "UK": "GBP", "JP": "JPY",
              "DE": "EUR", "FR": "EUR", "ES": "EUR", "IT": "EUR"}
SYMBOLS = {
    "zh": {"USD": "$", "CAD": "CA$", "GBP": "£", "JPY": "¥", "EUR": "€"},
    "en": {"USD": "$", "CAD": "CA$", "GBP": "£", "JPY": "¥", "EUR": "€"},
    "pt-BR": {"USD": "US$ ", "CAD": "CA$ ", "GBP": "£ ", "JPY": "JP¥ ", "EUR": "€ "},
}
_locale = ContextVar("report_locale", default=("zh", "USD"))


@contextmanager
def report_language(lang, marketplace):
    if lang not in LANGUAGES:
        raise ValueError(f"Unsupported report language: {lang}")
    token = _locale.set((lang, CURRENCIES.get(marketplace, "USD")))
    try:
        yield
    finally:
        _locale.reset(token)


class _Formatter(Formatter):
    def format_field(self, value, spec):
        if "|" in spec:
            singular, plural = spec.split("|", 1)
            return singular if value in (1, "1") else plural
        if not spec and type(value) is int and _locale.get()[0] != "zh":
            spec = ","
        text = super().format_field(value, spec)
        if isinstance(value, (int, float)) and _locale.get()[0] == "pt-BR":
            return text.translate(str.maketrans(",.", ".,"))
        return text


_formatter = _Formatter()


def report_format(template, *args, **kwargs):
    lang, currency = _locale.get()
    return _formatter.format(template, *(display(arg) for arg in args),
                             money=SYMBOLS[lang][currency], currency=currency,
                             usd=SYMBOLS[lang]["USD"], **kwargs)


def tr(key, *args, **kwargs):
    lang, _ = _locale.get()
    return report_format(MESSAGES[key][lang], *args, **kwargs)


class ReportText(str):
    """Retain a description's template and values without changing comparisons or JSON."""

    def __new__(cls, templates, args):
        value = super().__new__(cls, templates["zh"].format(*(str(v) if isinstance(v, ReportText) else v for v in args),
                                                      money="$", usd="$", currency="USD"))
        value.templates = templates
        value.args = args
        return value

    def __format__(self, spec):
        return format(self.render(), spec)

    def render(self):
        lang, _ = _locale.get()
        return report_format(self.templates[lang], *self.args)

    def __add__(self, other):
        return message_format("{0}{1}", self, other)

    def __radd__(self, other):
        return message_format("{0}{1}", other, self)


def message(key, *args):
    return ReportText(MESSAGES[key], args)


def message_format(template, *args):
    return ReportText(dict.fromkeys(LANGUAGES, template), args)


def join_messages(separator, values):
    values = list(values)
    # Slot zero holds the separator so it can change with the report language.
    template = "{0}".join(f"{{{i}}}" for i in range(1, len(values) + 1))
    return message_format(template, separator, *values)



def display(value):
    return value.render() if isinstance(value, ReportText) else value


def export_descriptions(value):
    """Translate authored JSON values while preserving keys, IDs, numbers and raw evidence."""
    if isinstance(value, dict):
        return {key: export_descriptions(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [export_descriptions(item) for item in value]
    return display(value)
