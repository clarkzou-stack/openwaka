/**
 * Use the console's light palette (Tokens in DESIGN.md). The landing page stays light regardless of system
 * preferences, so use fixed values here.
 * Reserve the accent for the Waka mark, primary buttons, mentions and step numbers.
 */
export const LANDING_FRAME = "mx-auto max-w-[1200px] px-5 sm:px-12";

export const INK = "#111111";
export const MUTED = "text-[#5E5E5E]";
export const SUBTLE = "text-[#8A8A8A]";

export const ACCENT = { text: "text-[#1029D6]" } as const;

/** Solid blue primary button with rounded corners (radius-md) and a color-only transition. */
export const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-md bg-[#1029D6] font-medium text-white transition-colors hover:bg-[#0C20B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1029D6]";
