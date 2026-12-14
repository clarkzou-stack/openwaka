import { useId } from "react";

/** Settings panel with a white background, a 1px border and row dividers. */
export const settingsPanel = "divide-y divide-border overflow-hidden rounded-xl border border-border bg-card";

/** Settings section with a heading and a panel. */
export function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-base font-semibold text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Place the label and optional muted description on the left and a 300px control on the right. Stack on narrow screens. */
export function SettingRow({
  label,
  labelFor,
  hint,
  children,
}: {
  label: string;
  labelFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 px-5 py-3 sm:min-h-16 sm:flex-row sm:items-center sm:gap-6">
      <div className="min-w-0 flex-1 space-y-[3px]">
        {labelFor ? (
          <label htmlFor={labelFor} className="block text-sm font-medium text-foreground">
            {label}
          </label>
        ) : (
          <span className="block text-sm font-medium text-foreground">{label}</span>
        )}
        {hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="w-full min-w-0 sm:w-[300px] sm:shrink-0">{children}</div>
    </div>
  );
}
