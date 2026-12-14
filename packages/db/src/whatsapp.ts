import { parsePhoneNumberFromString } from "libphonenumber-js/core";
import phoneMetadata from "libphonenumber-js/metadata.min.json";
import { createHash, randomInt } from "node:crypto";

/**
 * WhatsApp Business Cloud API helpers shared by the web app and the Eve WhatsApp channel (apps/web/agent).
 * Waka uses one WhatsApp Business number per deployment; members link their own WhatsApp account to it
 * (see whatsapp-binding.ts). Nothing here touches the database or the network.
 */

/** Chat SDK state key prefix of a deployment number. The history purge trigger in migration 20261201120000_init relies on it. */
export function whatsappKeyPrefix(phoneNumberId: string): string {
  return `whatsapp:${phoneNumberId}`;
}

/** Same format as @chat-adapter/whatsapp; its channelIdFromThreadId is the thread id itself, so chat.channelId is this too. */
export function whatsappThreadId(phoneNumberId: string, waUserId: string): string {
  return `${whatsappKeyPrefix(phoneNumberId)}:${waUserId}`;
}

/** The team number members link to now, in digits: the Cloud display number (WHATSAPP_DISPLAY_NUMBER); null when unset, so nothing can be compared. */
export function whatsappCurrentNumber(env: NodeJS.ProcessEnv = process.env): string | null {
  return (env.WHATSAPP_DISPLAY_NUMBER ?? "").replace(/\D/g, "") || null;
}

/** How long a link code stays valid after the member asks for it. */
export const WHATSAPP_BIND_CODE_TTL_MS = 10 * 60 * 1000;

/** Crockford base32 without I, L, O and U, so a code survives being read aloud or retyped. */
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const BIND_CODE_PATTERN = /\bWAKA(?:-[0-9A-HJKMNP-TV-Z]{4}){2}(?:(?:-[0-9A-HJKMNP-TV-Z]{4}){2})?\b(?!-)/i;
/** A code message is the prefilled code, maybe with a few words around it. Longer text is a normal message. */
const CODE_MESSAGE_MAX_CHARS = 120;

/** A new one-time link code, for example `WAKA-7K2M-Q9XD-301A-4XAT` (80 random bits). */
export function newWhatsappBindCode(): string {
  const group = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return ["WAKA", ...Array.from({ length: 4 }, group)].join("-");
}

/** The link code in a short message, normalized to upper case, or null when the message is not a link attempt. */
export function whatsappBindCodeIn(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length > CODE_MESSAGE_MAX_CHARS) return null;
  return BIND_CODE_PATTERN.exec(trimmed)?.[0].toUpperCase() ?? null;
}

/** SHA-256 (hex) of a normalized code. Only this is stored. */
export function hashWhatsappBindCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

// Markets in Meta's WhatsApp AI provider terms. Use the sender's phone identity from the
// signed webhook. Meta also prefixes business-scoped usernames with the sender's ISO country.
const AI_MARKETS = new Set("AT BE BG BR CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK TR".split(" "));

export function whatsappAiChatAvailable(country: string | null): boolean {
  return country !== null && AI_MARKETS.has(country);
}

export function whatsappRegionRestrictionEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.WHATSAPP_AI_REGION_RESTRICTION?.trim().toLowerCase() !== "false";
}

export function whatsappOrgAiChatExempt(organizationId: string | null | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  const id = organizationId?.trim();
  return !!id && (env.WHATSAPP_AI_EXEMPT_ORGS ?? "").split(",").some(entry => entry.trim() === id);
}

export function whatsappSenderAiChatAvailable(
  sender: string,
  { organizationId, env = process.env }: { organizationId?: string | null; env?: NodeJS.ProcessEnv } = {},
): boolean {
  return !whatsappRegionRestrictionEnabled(env) || whatsappAiChatAvailable(whatsappSenderCountry(sender)) ||
    whatsappOrgAiChatExempt(organizationId, env);
}

export function whatsappSenderCountry(sender: string): string | null {
  // A sender is either a phone number or a Meta business-scoped identity such as BR.123.
  if (/^\+?[1-9]\d{6,14}$/.test(sender)) {
    return parsePhoneNumberFromString("+" + sender.replace(/^\+/, ""), phoneMetadata)?.country ?? null;
  }
  return /^([A-Z]{2})\.(?:ENT\.)?[A-Za-z0-9]{1,128}$/.exec(sender)?.[1] ?? null;
}
