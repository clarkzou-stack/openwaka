"use client";

import { cn } from "cn";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

/**
 * A select that reports only a committed choice: a click or Enter on an option. Keys on the closed control (arrows,
 * typeahead) never pick a value, so a save, a purchase or a dialog never runs for an option passed on the way.
 */
export function BillingSelect({ label, value, options, onCommit, disabled, invalid, describedBy, className }: {
  label: string; value: string; options: { value: string; label: string; disabled?: boolean }[];
  onCommit: (value: string) => void; disabled?: boolean; invalid?: boolean; describedBy?: string; className?: string;
}) {
  return (
    <Select
      value={value} disabled={disabled}
      onValueChange={(next, details) => {
        if (details.reason === "item-press" && typeof next === "string" && next !== value) onCommit(next);
      }}
    >
      <SelectTrigger aria-label={label} aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cn("h-10 w-full min-w-0", className)}>
        <SelectValue>{(current) => options.find((option) => option.value === current)?.label ?? ""}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
