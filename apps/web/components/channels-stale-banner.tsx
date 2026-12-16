"use client";

import type { Locale } from "@/lib/locale";

import { useDemo } from "@/lib/state";
import { useLocale } from "@/lib/i18n";

/** HH:MM in the viewer's own (browser) time zone. */
export function staleClock(iso: string, locale: Locale) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale === "pt-BR" ? "pt-BR" : locale === "de" ? "de-DE" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** Keep the last channel status on refresh failure and mark it as stale. */
export function ChannelsStaleBanner() {
  const { channelsStaleAt } = useDemo();
  const { locale, t } = useLocale();
  if (!channelsStaleAt) return null;
  const time = staleClock(channelsStaleAt, locale);
  return (
    <p
      role="status"
      data-channel-stale="true"
      className="flex items-center gap-2 border border-warning-dot/40 bg-warning-bg px-4 py-2.5 text-sm text-warning"
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning-dot" />
      {time ? t("channelsStale", { time }) : t("channelsStaleUntimed")}
    </p>
  );
}
