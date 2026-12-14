import { cn } from "cn";

/** Pick a solid avatar color by ID so a member has the same color throughout the app. */
const PERSON_COLORS = ["#1F8F63", "#7C5CFF", "#D9480F", "#0E7C66", "#C2410C", "#3370FF"] as const;

function hashIndex(seed: string, size: number): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % size;
}

function personInitial(label: string): string {
  const first = Array.from(label.trim())[0];
  return first ? first.toLocaleUpperCase() : "?";
}

/** Solid circular avatar with white initials. Set its size via className (default 30px). */
export function PersonAvatar({ id, label, className }: { id: string; label: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[30px] shrink-0 items-center justify-center rounded-full text-[13px] font-semibold leading-none text-white",
        className,
      )}
      style={{ backgroundColor: PERSON_COLORS[hashIndex(id || label, PERSON_COLORS.length)] }}
    >
      {personInitial(label)}
    </span>
  );
}
