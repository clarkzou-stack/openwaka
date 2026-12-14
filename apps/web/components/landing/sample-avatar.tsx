import { cn } from "cn";

/**
 * Avatars for the illustrated people in the landing and chat-app samples: initials on a soft tint, the
 * color fixed per name so a person looks the same in every scene. The sender's own messages ("Me") show a neutral
 * person glyph. Workbench members keep PersonAvatar; this one is only for samples.
 */
const TINTS = [
  { bg: "#E8EEFF", fg: "#2B3FA8" },
  { bg: "#E3F4EC", fg: "#1D6B4F" },
  { bg: "#FDEEE3", fg: "#9A4A12" },
  { bg: "#F1EAFE", fg: "#5B34B8" },
  { bg: "#E4F2F7", fg: "#1F5F7A" },
] as const;

const SELF = new Set(["我", "Me", "Eu"]);

function tintFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return TINTS[hash % TINTS.length];
}

export function sampleInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length > 1 ? [words[0], words[words.length - 1]].map((word) => Array.from(word)[0]) : Array.from(words[0]).slice(0, 1);
  return letters.join("").toLocaleUpperCase();
}

export function SampleAvatar({ name, className }: { name: string; className?: string }) {
  if (SELF.has(name)) {
    return (
      <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-full bg-[#ECEEF2] text-[#5E6472]", className)}>
        <svg viewBox="0 0 24 24" className="size-[55%]" fill="currentColor">
          <circle cx="12" cy="8.5" r="4" />
          <path d="M4 20.5c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z" />
        </svg>
      </span>
    );
  }
  const tint = tintFor(name);
  return (
    <span
      aria-hidden
      className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tracking-[0.02em] shadow-[inset_0_0_0_1px_rgba(17,17,17,0.06)]", className)}
      style={{ backgroundColor: tint.bg, color: tint.fg }}
    >
      {sampleInitials(name)}
    </span>
  );
}
