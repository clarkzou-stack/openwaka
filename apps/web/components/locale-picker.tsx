"use client";

import { cloneElement, lazy, Suspense, useState, type KeyboardEvent } from "react";
import { ChevronDown, Globe } from "lucide-react";
import { cn } from "cn";
import { htmlLanguage, LOCALE_LABELS, LOCALE_MENU_LABELS, type Locale } from "@/lib/locale";

const LocalePickerMenu = lazy(() => import("./locale-picker-menu"));

export function LocalePicker({ locale, onChange, className }: {
  locale: Locale;
  onChange: (locale: Locale) => void;
  className?: string;
}) {
  const [activated, setActivated] = useState(false);
  const trigger = (
    <button
      type="button"
      aria-label={LOCALE_MENU_LABELS[locale]}
      className={cn("group inline-flex min-h-9 w-fit max-w-full cursor-pointer items-center gap-2 whitespace-nowrap rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-expanded:bg-muted aria-expanded:text-foreground", className)}
    >
      <Globe aria-hidden className="size-4 shrink-0" />
      <span lang={htmlLanguage(locale)}>{LOCALE_LABELS[locale]}</span>
      <ChevronDown aria-hidden className="ml-auto size-3.5 shrink-0 transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" />
    </button>
  );
  // Public pages render the compact trigger before the first interaction loads the listbox.
  const initialTrigger = cloneElement(trigger, {
    role: "combobox",
    "aria-haspopup": "listbox",
    "aria-expanded": false,
    onClick: () => setActivated(true),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setActivated(true);
      }
    },
  });
  if (!activated) return initialTrigger;
  return (
    <Suspense fallback={initialTrigger}>
      <LocalePickerMenu locale={locale} onChange={onChange} trigger={trigger} />
    </Suspense>
  );
}
