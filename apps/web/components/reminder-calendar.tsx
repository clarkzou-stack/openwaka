"use client";

import type { Locale } from "@/lib/locale";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { formatClock } from "@waka/db/reminder-schedule";
import { runNotSent } from "@waka/db/turn-outcome";
import { useLocale } from "@/lib/i18n";
import { shiftDays, shiftWeek, weekEntries, weekStartOf, type CalendarEntry } from "@/lib/reminder-view-model";
import type { ReminderItem } from "@/lib/state";

/** Localized short weekday and date, e.g. Mon 11/2. */
export function dayFormatter(locale: Locale, timeZone: string) {
  const tag = locale === "zh" ? "zh-CN" : locale === "pt-BR" ? "pt-BR" : locale === "de" ? "de-DE" : "en-US";
  const weekday = new Intl.DateTimeFormat(tag, { timeZone, weekday: "short" });
  const date = new Intl.DateTimeFormat(locale === "pt-BR" ? "pt-BR" : locale === "de" ? "de-DE" : "en-US", { timeZone, month: "numeric", day: "numeric" });
  return { format: (day: Date) => `${weekday.format(day)} ${date.format(day)}` };
}

function rangeLabel(start: Date, end: Date, locale: Locale, timeZone: string) {
  const format = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale === "pt-BR" ? "pt-BR" : locale === "de" ? "de-DE" : "en-US", { timeZone, month: "short", day: "numeric" });
  return `${format.format(start)} – ${format.format(end)}`;
}

/** Use green for sent, red for unsent, an accent outline for upcoming runs and gray otherwise. */
function tone(entry: CalendarEntry) {
  if (entry.kind === "upcoming") return "border-l-primary bg-card";
  if (entry.status === "delivered" || entry.status === "completed") return "border-l-success-dot bg-card";
  // Same "did not send" rule as the list, the task page and the overview (runNotSent).
  if (entry.status && runNotSent(entry.status)) return "border-l-destructive bg-destructive/5";
  return "border-l-input-hover bg-muted/60";
}

/**
 * Show Monday through Sunday in the viewer's time zone. Each cell shows a past run with its status or an upcoming
 * slot from the schedule.
 * Group interval runs into one cell per day with a count. Cells open task details. Narrow screens show a daily
 * list.
 */
export function ReminderCalendar({ items, timeZone }: { items: ReminderItem[]; timeZone: string }) {
  const { locale, t } = useLocale();
  const [now, setNow] = React.useState(() => new Date());
  const thisWeek = React.useMemo(() => weekStartOf(now, timeZone), [now, timeZone]);
  const [offset, setOffset] = React.useState(0);
  const start = React.useMemo(() => shiftWeek(thisWeek, offset, timeZone), [thisWeek, offset, timeZone]);
  const days = React.useMemo(() => Array.from({ length: 7 }, (_, index) => shiftDays(start, index, timeZone)), [start, timeZone]);
  const entries = React.useMemo(() => weekEntries(items, start, timeZone, now), [items, start, timeZone, now]);

  // Refresh the current time every minute so elapsed slots leave the upcoming list.
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIndex = offset === 0 ? days.findIndex((day, index) => now >= day && (index === 6 || now < days[index + 1]!)) : -1;
  const format = dayFormatter(locale, timeZone);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label={t("remindersCalendarPrev")} onClick={() => setOffset((value) => value - 1)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label={t("remindersCalendarNext")} onClick={() => setOffset((value) => value + 1)}>
          <ChevronRight />
        </Button>
        <h2 className="text-sm font-semibold text-foreground tabular-nums">{rangeLabel(days[0]!, days[6]!, locale, timeZone)}</h2>
        {offset !== 0 ? (
          <Button variant="ghost" size="sm" onClick={() => setOffset(0)}>
            {t("remindersCalendarToday")}
          </Button>
        ) : null}
        <span className="ml-auto text-xs text-muted-foreground">{timeZone}</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-1 divide-y divide-divider-subtle md:grid-cols-7 md:divide-x md:divide-y-0 dark:divide-border">
          {days.map((day, index) => {
            const dayEntries = entries.filter((entry) => entry.day === index);
            return (
              <section key={day.toISOString()} aria-label={format.format(day)} className="flex min-h-0 flex-col md:min-h-[360px]">
                <h3
                  className={cn(
                    "border-b border-divider-subtle px-2.5 py-2 text-xs font-medium tabular-nums dark:border-border",
                    index === todayIndex ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {format.format(day)}
                </h3>
                <ul className="flex flex-1 flex-col gap-1.5 p-1.5">
                  {dayEntries.map((entry) => (
                    <li key={`${entry.reminderId}-${entry.at}`}>
                      <Link
                        href={`/reminders/${entry.reminderId}`}
                        className={cn(
                          "block border border-l-2 border-border px-2 py-1.5 text-xs transition-colors hover:border-input-hover focus-visible:outline-2 focus-visible:outline-ring",
                          tone(entry),
                        )}
                      >
                        <span className="block font-mono text-[11px] text-muted-foreground tabular-nums">
                          {formatClock(entry.minute)}
                          {entry.count > 1 ? ` · ${t("remindersCalendarCount", { count: String(entry.count) })}` : ""}
                        </span>
                        <span className="line-clamp-2 font-medium text-foreground">{entry.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        {entries.length === 0 ? (
          <p className="border-t border-divider-subtle px-4 py-3 text-center text-[13px] text-muted-foreground dark:border-border">
            {t("remindersCalendarEmpty")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
