import { asRecord, asString, scrubSecrets } from "./http";

// Only take diagnostic text from the provider envelope. Some providers also return their
// HTTP client config, request headers or the rejected payload alongside the message.
export function actionErrorDetail(payload: Record<string, unknown>, secrets: readonly string[]): string | undefined {
  const detail = payload.detail ?? payload.details;
  const messages = [
    asString(payload.errorMessage) ?? asString(payload.message) ?? asString(asRecord(payload.error)?.message),
    asString(detail) ?? asString(asRecord(detail)?.message),
  ];
  const clean = new Set<string>();
  for (const message of messages) {
    if (!message) continue;
    // A second line or an embedded dump can contain arbitrary headers with provider-specific names.
    let line = message.trim().split(/[\r\n\u2028\u2029{\[]/u, 1)[0];
    for (const secret of secrets) {
      if (secret) line = line.replaceAll(secret, "[redacted]");
    }
    line = line.slice(0, 4000)
      .replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s<>"']+/gi, "[redacted]")
      .replace(/(?:\b(?:bearer|basic)\s+|-----BEGIN |(?:authorization|headers?|cookies?|password|passwd|secret|token|api[-_ ]?key|signature|credential|session[-_ ]?id)["']?(?:\s*[:=]|\s+(?=\S))|\b[a-z\d]+(?:-[a-z\d]+)+\s*:).*$/i, "[redacted]")
      .replace(/\b(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-|eyJ)[a-z\d._/+=-]+|[a-z\d._/+=-]{32,}/gi, "[redacted]")
      .replace(/\p{C}/gu, " ").trim();
    if (line) clean.add(scrubSecrets(line, secrets));
  }
  const text = [...clean].join(" ").trim();
  return text ? text.slice(0, 500) : undefined;
}
