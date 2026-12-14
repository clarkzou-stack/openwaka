import type { ServiceDetail } from "@waka/connector-client";

const VALUE_MAX = 4096;
const ARRAY_MAX = 32;
const FIELD_KEY_RE = /^[A-Za-z0-9_]{1,64}$/;

export type CatalogConnectMode = "oauth" | "api_key" | "custom" | "setup_required" | "unavailable";

export type ChatConnectMode = "oauth" | "web_only" | "unsupported";

type CatalogFieldInputType = "text" | "password" | "textarea" | "json" | "string_array";

/** Provider-specific fields remain unsupported until their application/account scope is established. */
export type CatalogClientConfigField = {
  key: string;
  label: string | null;
  description: string | null;
  location: "extra" | "secretExtra";
  inputType: CatalogFieldInputType;
  required: boolean;
  secret: boolean;
  defaultValue: string | string[] | null;
  placeholder: string | null;
  minLength: number | null;
  maxLength: number | null;
  minItems: number | null;
  maxItems: number | null;
};

const INPUT_TYPES = new Set<CatalogFieldInputType>(["text", "password", "textarea", "json", "string_array"]);

function readInputType(value: unknown, secret: boolean): CatalogFieldInputType {
  if (typeof value === "string" && INPUT_TYPES.has(value as CatalogFieldInputType)) return value as CatalogFieldInputType;
  return secret ? "password" : "text";
}

function readBound(value: unknown, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max) return null;
  return value;
}

function readFieldDefault(value: unknown, inputType: CatalogFieldInputType, secret: boolean): string | string[] | null {
  if (secret) return null;
  if (inputType === "string_array") {
    if (!Array.isArray(value)) return null;
    const items = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim());
    return items.length > 0 ? items : null;
  }
  return typeof value === "string" ? value : null;
}

export function readClientConfigFields(config: ServiceDetail["oauthClientConfig"] | undefined): CatalogClientConfigField[] {
  const raw = config && typeof config === "object" ? (config as { clientConfigFields?: unknown }).clientConfigFields : null;
  if (!Array.isArray(raw)) return [];
  const fields: CatalogClientConfigField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const key = typeof row.key === "string" ? row.key : "";
    const location = row.location === "secretExtra" ? "secretExtra" : row.location === "extra" ? "extra" : null;
    if (!FIELD_KEY_RE.test(key) || !location) continue;
    const inputType = readInputType(row.inputType, location === "secretExtra");
    const secret = location === "secretExtra" || inputType === "password";
    fields.push({
      key,
      label: typeof row.label === "string" ? row.label : null,
      description: typeof row.description === "string" ? row.description : null,
      location,
      inputType,
      required: row.required === true,
      secret,
      defaultValue: readFieldDefault(row.defaultValue, inputType, secret),
      placeholder: typeof row.placeholder === "string" ? row.placeholder : null,
      minLength: readBound(row.minLength, VALUE_MAX),
      maxLength: readBound(row.maxLength, VALUE_MAX),
      minItems: readBound(row.minItems, ARRAY_MAX),
      maxItems: readBound(row.maxItems, ARRAY_MAX),
    });
  }
  return fields;
}

/**
 * Hosted-client readiness. Optional provider-specific fields fall back to platform defaults, while required fields stay
 * blocked until their application/account scope is supported. A team OAuth app takes precedence at authorization.
 */
export function oauthClientReady(oauth: ServiceDetail["oauthClientConfig"] | null | undefined): boolean {
  if (!oauth?.configured) return false;
  if (oauth.clientConfigPolicy !== "default_only") return false;
  return readClientConfigFields(oauth).every((field) => !field.required);
}

/** This release supports app credentials alone. Provider-specific fields need their own account/app classification. */
export function canConfigureOAuth(detail: ServiceDetail): boolean {
  return detail.authTypes.includes("oauth2") && readClientConfigFields(detail.oauthClientConfig).length === 0;
}

export function connectModes(detail: ServiceDetail): CatalogConnectMode[] {
  const modes: CatalogConnectMode[] = [];
  if (detail.authTypes.includes("oauth2")) {
    modes.push(oauthClientReady(detail.oauthClientConfig) ? "oauth" : "setup_required");
  }
  if (detail.authTypes.includes("api_key")) modes.push("api_key");
  if (detail.authTypes.includes("custom_credential")) modes.push("custom");
  if (modes.length === 0) modes.push("unavailable");
  return modes;
}

/**
 * Shared availability rule for chat connect links and the Integrations page:
 * - oauth: can start OAuth directly from a chat link (system OAuth or existing team OAuth app)
 * - web_only: visible on Integrations (API key, custom credentials, or configurable team OAuth)
 * - unsupported: hidden from Integrations and cannot be connected yet
 */
export function resolveChatConnectMode(detail: ServiceDetail, hasOrgOAuthConfig: boolean): ChatConnectMode {
  const modes = connectModes(detail);
  if (modes.includes("oauth") || hasOrgOAuthConfig) return "oauth";
  if (modes.some((mode) => mode === "api_key" || mode === "custom") || canConfigureOAuth(detail)) return "web_only";
  return "unsupported";
}
