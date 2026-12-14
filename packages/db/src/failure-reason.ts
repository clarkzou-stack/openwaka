/** If the error's first word is a stable [a-z0-9_] code, keep the reason up to 300 characters. Otherwise use fallback. */
export function errorReason(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message.trim() : "";
  if (!/^[a-z0-9_]+(\s|$)/.test(message)) return fallback;
  return message.slice(0, 300);
}
