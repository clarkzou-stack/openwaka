"use client";

import { useRef, type ReactElement } from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Select, SelectContent, SelectItem } from "@/components/ui/select";
import { htmlLanguage, LOCALES, LOCALE_LABELS, LOCALE_MENU_LABELS, type Locale } from "@/lib/locale";

export default function LocalePickerMenu({ locale, onChange, trigger }: {
  locale: Locale;
  onChange: (locale: Locale) => void;
  trigger: ReactElement;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <Select<Locale>
      defaultOpen
      value={locale}
      items={LOCALE_LABELS}
      onValueChange={(next) => { if (next) onChange(next); }}
    >
      <SelectPrimitive.Trigger ref={triggerRef} render={trigger} />
      <SelectContent
        alignItemWithTrigger={false}
        align="start"
        finalFocus={triggerRef}
        className="min-w-44 max-w-(--available-width) p-1"
        aria-label={LOCALE_MENU_LABELS[locale]}
      >
        {LOCALES.map((value) => (
          <SelectItem key={value} value={value} className="min-h-11 pl-2.5 sm:min-h-9">
            <span lang={htmlLanguage(value)}>{LOCALE_LABELS[value]}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
