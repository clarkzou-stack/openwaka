"use client";

import * as React from "react";

/** Copies text with the async clipboard, or with a hidden textarea where that is not allowed (an insecure page, a denied permission). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fall through to the legacy path.
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

/** `copy(text, id)` copies and, for two seconds, reports `copied === id` so the button can say "Copied". */
export function useCopy() {
  const [copied, setCopied] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const copy = React.useCallback(async (text: string, id: string) => {
    if (!(await copyText(text))) return false;
    setCopied(id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2000);
    return true;
  }, []);
  return { copied, copy };
}
