import { scrubTraceText, scrubTraceUrl } from "./trace-links";

/**
 * Enable web OpenTelemetry through standard OTEL_* variables or VERCEL_OTEL_ENDPOINTS from Vercel's observability
 * integration.
 * With neither, instrumentation.ts registers nothing. See docs/observability.md for signals and alerts.
 */
export const WEB_SERVICE_NAME = "waka-web";

export function webTelemetryEnabled(env: Record<string, string | undefined>): boolean {
  if (env.OTEL_SDK_DISABLED?.trim().toLowerCase() === "true") return false;
  if (env.OTEL_TRACES_EXPORTER?.trim().toLowerCase() === "none") return false;
  return Boolean(
    env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() ||
      env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim() ||
      env.VERCEL_OTEL_ENDPOINTS?.trim(),
  );
}

/** Vercel Speed Insights mounts only when WAKA_SPEED_INSIGHTS is exactly "1". */
export function speedInsightsEnabled(value: string | undefined): boolean {
  return value === "1";
}

const URL_ATTRIBUTES = new Set(["http.target", "http.url", "url.full", "url.path", "url.query", "next.rsc.url"]);
const SPAN_NAME_ATTRIBUTES = new Set(["next.span_name", "resource.name"]);

export function stripQuery(value: string): string;
export function stripQuery(value: unknown): unknown;
export function stripQuery(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const cut = value.search(/[?#]/);
  return cut === -1 ? value : value.slice(0, cut);
}

function scrubSpanUrl(value: string): string {
  return scrubTraceUrl(stripQuery(value), "web");
}

function scrubSpanName(name: string): string {
  return scrubTraceText(name, "web", true);
}

function redactSensitiveText(value: string): string {
  return scrubTraceText(value, "web");
}

function scrubAttributes(attributes: Record<string, unknown>) {
  for (const [key, value] of Object.entries(attributes)) {
    if (key === "url.query") {
      delete attributes[key];
      continue;
    }
    const scrub = URL_ATTRIBUTES.has(key) ? scrubSpanUrl : SPAN_NAME_ATTRIBUTES.has(key) ? scrubSpanName : redactSensitiveText;
    if (typeof value === "string") attributes[key] = scrub(value);
    else if (Array.isArray(value)) attributes[key] = value.map(item => typeof item === "string" ? scrub(item) : item);
  }
}

/** Remove sensitive URL components before the export processor sees the ended span. */
export const stripQuerySpanProcessor = {
  onStart() {},
  onEnd(span: {
    name?: string;
    attributes: Record<string, unknown>;
    events?: readonly { name: string; attributes?: Record<string, unknown> }[];
    status?: { message?: string; code?: number };
  }) {
    scrubAttributes(span.attributes);
    if (typeof span.name === "string") span.name = scrubSpanName(span.name);
    for (const event of span.events ?? []) {
      event.name = scrubSpanName(event.name);
      if (event.attributes) scrubAttributes(event.attributes);
    }
    if (typeof span.status?.message === "string") span.status.message = redactSensitiveText(span.status.message);
  },
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};
