/**
 * Team settings fields and validation rules shared by the settings page and the organization hooks in auth.ts.
 * Keep server imports out so these rules work in the browser.
 */

import { isIanaTimeZone } from "@waka/db/reminder-schedule";

export const TEAM_NAME_MAX = 64;
export const WAKA_NAME_MAX = 32;
export const DEFAULT_WAKA_NAME = "Waka";

/** Reply language. Null (outside the list) follows the user's message language. */
export const REPLY_LANGUAGES = ["zh", "en", "pt-BR", "de"] as const;
export type ReplyLanguage = (typeof REPLY_LANGUAGES)[number];

export function isReplyLanguage(value: unknown): value is ReplyLanguage {
  return typeof value === "string" && (REPLY_LANGUAGES as readonly string[]).includes(value);
}

/** Store the team avatar as a data URL. The page resizes it to 128px, normally a few tens of KB. Allow headroom while rejecting full-size images. */
export const TEAM_LOGO_MAX_CHARS = 200_000;
const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export type TeamSettingsError =
  | "team_name_invalid"
  | "waka_name_invalid"
  | "reply_language_invalid"
  | "logo_invalid"
  | "time_zone_invalid";

type Patch = Record<string, unknown>;

/**
 * Validate and normalize only the team settings keys present in an organization write.
 * Trim names and collapse repeated whitespace. Store an empty Waka name as null to restore the default.
 */
export function normalizeTeamPatch(data: Patch): { ok: true; data: Patch } | { ok: false; error: TeamSettingsError } {
  const out: Patch = {};
  if ("name" in data && data.name !== undefined) {
    const name = typeof data.name === "string" ? oneLine(data.name) : "";
    if (!name || Array.from(name).length > TEAM_NAME_MAX) return { ok: false, error: "team_name_invalid" };
    out.name = name;
  }
  if ("wakaName" in data && data.wakaName !== undefined) {
    if (data.wakaName !== null && typeof data.wakaName !== "string") return { ok: false, error: "waka_name_invalid" };
    const name = typeof data.wakaName === "string" ? oneLine(data.wakaName) : "";
    if (Array.from(name).length > WAKA_NAME_MAX) return { ok: false, error: "waka_name_invalid" };
    out.wakaName = name ? name : null;
  }
  if ("replyLanguage" in data && data.replyLanguage !== undefined) {
    if (data.replyLanguage !== null && !isReplyLanguage(data.replyLanguage)) return { ok: false, error: "reply_language_invalid" };
    out.replyLanguage = data.replyLanguage;
  }
  if ("logo" in data && data.logo !== undefined) {
    if (data.logo !== null && !isTeamLogo(data.logo)) return { ok: false, error: "logo_invalid" };
    out.logo = data.logo;
  }
  if ("timeZone" in data && data.timeZone !== undefined) {
    if (data.timeZone !== null && !isIanaTimeZone(data.timeZone)) return { ok: false, error: "time_zone_invalid" };
    out.timeZone = data.timeZone;
  }
  return { ok: true, data: out };
}

function isTeamLogo(value: unknown): value is string {
  return typeof value === "string" && value.length <= TEAM_LOGO_MAX_CHARS && LOGO_DATA_URL.test(value);
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
