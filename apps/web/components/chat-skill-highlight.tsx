"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { splitLeadingSkillCommand, type SkillCommandParts } from "@/lib/web-chat";

/**
 * Shared typography, padding, and wrapping between the composer `<textarea>` and its highlight mirror.
 * Keeping one class list prevents cursor drift and line-wrap mismatch across viewports.
 */
export const COMPOSER_FIELD_CLASSES =
  "border-0 px-1.5 py-1.5 text-base leading-6 whitespace-pre-wrap break-words md:text-[15px]";

/**
 * Shared inline pill tokens for a recognized leading `/<skill>` command.
 * Uses existing theme tokens (`--primary` in light mode, `--code-keyword` in dark mode for WCAG AA contrast).
 */
const SKILL_TAG_BASE =
  "inline rounded-[6px] bg-primary/12 py-0.5 text-primary box-decoration-clone dark:bg-primary/20 dark:text-[var(--code-keyword)]";

/** Zero horizontal layout shift (`-mx` cancels `px`) so the transparent `<textarea>` caret stays aligned. */
const COMPOSER_SKILL_TAG_CLASS = `${SKILL_TAG_BASE} -mx-[2.5px] px-[2.5px]`;

/** Same inline pill inside a sent user message bubble, with comfortable horizontal padding. */
const BUBBLE_SKILL_TAG_CLASS = `${SKILL_TAG_BASE} px-1.5 font-medium`;

/**
 * Backdrop mirror stacked beneath the transparent `<textarea>` when the draft starts with a known `/<skill>` command.
 * Scroll position and scrollbar-adjusted width are kept in sync with the `<textarea>` by the parent composer.
 */
export function ComposerSkillMirror({
  parts,
  mirrorRef,
}: {
  parts: SkillCommandParts;
  mirrorRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={mirrorRef}
      aria-hidden="true"
      data-slot="composer-skill-mirror"
      className={cn(
        "pointer-events-none select-none absolute inset-y-0 left-0 right-0 overflow-hidden text-foreground",
        COMPOSER_FIELD_CLASSES,
      )}
    >
      <span data-skill-command={parts.name} className={COMPOSER_SKILL_TAG_CLASS}>
        {parts.command}
      </span>
      {parts.rest}
      {/* Materialize a trailing newline so mirror scrollHeight matches the native `<textarea>`. */}
      {parts.rest.endsWith("\n") ? "\u200b" : null}
    </div>
  );
}

/** Render a sent user message, styling a recognized leading `/<skill>` token as an inline tag. */
export function UserMessageText({
  text,
  knownSkills,
}: {
  text: string;
  knownSkills: ReadonlySet<string> | readonly string[];
}) {
  const parts = splitLeadingSkillCommand(text, knownSkills);
  if (!parts) return text;
  return (
    <>
      <span data-skill-command={parts.name} className={BUBBLE_SKILL_TAG_CLASS}>
        {parts.command}
      </span>
      {parts.rest}
    </>
  );
}
