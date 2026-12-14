export const DEFAULT_OOMOL_CONNECTOR_BASE_URL = "https://connector.oomol.com";

export class OomolConnectorError extends Error {
  readonly status: number;
  readonly errorCode: string;

  constructor(status: number, errorCode: string, message: string, readonly detail?: string, readonly upstreamStatus = status) {
    super(message);
    this.name = "OomolConnectorError";
    this.status = status;
    this.errorCode = errorCode;
  }
}

const PUBLIC_ERROR_CODE = /^[a-z][a-z0-9_]{0,63}$/;
const PUBLIC_ERROR_CODES = new Set([
  "app_not_ready",
  "connected_account_not_found",
  "connector_failed",
  "credential_expired",
  "identity_mismatch",
  "insufficient_credit",
  "invalid_input",
  "invalid_response",
  "network",
  "not_found",
  "policy_denied",
  "provider_config_not_found",
  "provider_error",
  "provider_not_configured",
  "provider_not_found",
  "proxy_not_supported",
  "proxy_response_too_large",
  "proxy_upstream_error",
  "proxy_upstream_timeout",
  "rate_limited",
  "request_failed",
  "request_superseded",
  "response_too_large",
  "scope_missing",
  "timeout",
  "unauthorized",
]);

const REDACTED_MESSAGES = ["Connector request failed.", "Request failed."];

/** Redact every nonempty secret regardless of length. Use a shorter replacement if the replacement itself contains the secret. */
function scrub(text: string, secret: string): string {
  if (secret.length === 0 || !text.includes(secret)) return text;
  for (const message of REDACTED_MESSAGES) {
    if (!message.includes(secret)) return message;
  }
  return "";
}

export function scrubSecrets(text: string, secrets: readonly string[]): string {
  return secrets.reduce((current, secret) => scrub(current, secret), text);
}

export function publicErrorCode(code: string): string {
  return PUBLIC_ERROR_CODE.test(code) && PUBLIC_ERROR_CODES.has(code) ? code : "connector_failed";
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function linkDeadline(parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  const onAbort = () => controller.abort();
  if (parent) {
    if (parent.aborted) controller.abort();
    else parent.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onAbort);
    },
  };
}

export async function readBoundedText(response: Response, maxBytes: number, signal: AbortSignal): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new OomolConnectorError(502, "response_too_large", "Connector response is too large.");
  }
  const body = response.body;
  if (!body) {
    const text = await response.text();
    if (Buffer.byteLength(text) > maxBytes) {
      throw new OomolConnectorError(502, "response_too_large", "Connector response is too large.");
    }
    return text;
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new OomolConnectorError(502, "response_too_large", "Connector response is too large.");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof OomolConnectorError) throw error;
    if (signal.aborted) throw new OomolConnectorError(504, "timeout", "Connector request timed out.");
    throw error;
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}
