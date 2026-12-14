// Eve compiles a numeric threshold. The current Gateway models have a 1M-token window.
const assumedContextWindow = 1_000_000;

/**
 * Eve's compaction threshold for WAKA_COMPACTION_TOKENS, or undefined to keep Eve's default (90% of the model's
 * window). Unset by default: with a stable prompt cache (Claude), compacting early rewrites the cached prefix and
 * costs more than reading a long cached history.
 */
export function compactionThreshold(value: string | undefined): number | undefined {
  const input = value?.trim() ?? "";
  const tokens = Number(input);
  return /^\d+$/.test(input) && tokens > 0 && tokens <= assumedContextWindow ? tokens / assumedContextWindow : undefined;
}
