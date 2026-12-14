import { LangfuseOtelSpanAttributes as LF } from "@langfuse/core";
import { isKnownLLMInstrumentor, isLangfuseSpan } from "@langfuse/otel";
import { resourceFromAttributes, type Resource } from "@opentelemetry/resources";
import type { Attributes, SpanContext } from "@opentelemetry/api";
import type { ReadableSpan, SpanProcessor } from "@opentelemetry/sdk-trace-base";

import { scrubTraceText } from "../../lib/trace-links";
import { isPublicToolName } from "./agent-telemetry";

export function langfuseConfig(env: Readonly<Record<string, string | undefined>>) {
  const publicKey = env.LANGFUSE_PUBLIC_KEY?.trim();
  const secretKey = env.LANGFUSE_SECRET_KEY?.trim();
  const baseUrl = env.LANGFUSE_BASE_URL?.trim().replace(/\/+$/, "");
  return publicKey && secretKey && baseUrl ? {
    publicKey, secretKey, baseUrl, environment: env.VERCEL_ENV || env.NODE_ENV || "development",
    release: env.VERCEL_GIT_COMMIT_SHA || undefined,
  } : null;
}

// Eve stamps an explicit recording decision with the evaluated audience before applying its production ceiling.
export const captureTurn = () => ({ emit: true, recordInputs: true, recordOutputs: true } as const);

type Caller = { authenticator: string; attributes?: Readonly<Record<string, unknown>> };

function channelName(value: unknown) {
  if (typeof value !== "string") return undefined;
  const channel = value.replace(/^(?:waka-|channel:)/, "");
  return ["web", "whatsapp", "telegram", "slack"].includes(channel) ? channel : undefined;
}

export function traceDimensions(caller?: Caller | null) {
  if (!caller) return undefined;
  const attrs = caller.attributes ?? {};
  const channel = channelName(caller.authenticator);
  const fields: Record<string, string> = { "waka.trigger": attrs.scheduledOccurrenceId ? "scheduled" : "message" };
  if (channel) {
    fields["waka.channel"] = channel;
    const thread = attrs.slackThreadId ?? attrs.threadId;
    fields["waka.chat_type"] = channel === "slack" && !(typeof thread === "string" && thread.startsWith("D")) ? "group" : "p2p";
  }
  for (const [key, value] of Object.entries({ org_id: attrs.orgId, user_id: attrs.userId || attrs.memberId, member_id: attrs.memberId })) {
    if (typeof value === "string" && value) fields["waka." + key] = value;
  }
  return fields;
}

export function redactLinks(text: string): string {
  return scrubTraceText(text, "langfuse")
    .replace(/(\bBearer[ \t]+)[a-z0-9._~+/=-]+/gi, "$1[redacted]")
    .replace(/\b\d{5,}:(?=[\w-]*[a-z_-])[\w-]+/gi, "[redacted]");
}

function redactAttributes(attributes: Attributes): Attributes {
  const clean = { ...attributes };
  delete clean["url.query"];
  for (const [key, value] of Object.entries(clean)) {
    if (typeof value === "string") clean[key] = redactLinks(value);
    else if (Array.isArray(value) && value.every(item => typeof item === "string" || item == null)) {
      clean[key] = value.map(item => typeof item === "string" ? redactLinks(item) : item);
    }
  }
  return clean;
}

export function exportSpan(span: ReadableSpan) {
  const scope = span.instrumentationScope.name;
  if (scope === "eve.registration" || /^(?:workflow|http)(?:\.|$)/i.test(scope)) return false;
  return scope === "eve" || scope.startsWith("eve.") || scope === "gen_ai" || scope === "ai" || isLangfuseSpan(span) || isKnownLLMInstrumentor(span);
}

type TraceContext = Partial<Record<"trigger" | "channel" | "org_id" | "user_id" | "member_id" | "chat_type", string>>;

const TRACE_CONTEXT_KEYS = ["trigger", "channel", "org_id", "user_id", "member_id", "chat_type"] as const;
const MAX_TRACKED_TRACES = 1024;

function extractTraceContext(attrs: Attributes): TraceContext | undefined {
  let context: TraceContext | undefined;
  for (const key of TRACE_CONTEXT_KEYS) {
    const value = attrs["ai.settings.context.waka." + key];
    if (typeof value === "string" && value) {
      context ??= {};
      context[key] = value;
    }
  }
  return context;
}

const MAX_SEARCH_SOURCES = 10;
const MAX_SEARCH_EXCERPT = 200;

function parsed(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return undefined; }
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Query and sources of one provider-executed web search (Parallel, Exa, Anthropic or OpenAI result shapes). */
export function webSearchSummary(input: unknown, output: unknown, includeErrorText = false) {
  const args = parsed(input) as Record<string, unknown> | undefined;
  const result = parsed(output) as Record<string, unknown> | unknown[] | undefined;
  const action = !Array.isArray(result) && result?.action && typeof result.action === "object" ? result.action as Record<string, unknown> : undefined;
  const queries = [args?.searchQueries, args?.search_queries, args?.queries, action?.queries].find(Array.isArray)?.filter((q): q is string => !!text(q));
  const query = text(args?.query) ?? text(args?.objective) ?? text(action?.query) ?? queries?.[0];
  const items = Array.isArray(result) ? result : [result?.results, result?.sources].find(Array.isArray) ?? [];
  const sources = items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { url, title, excerpt, excerpts, text: body, highlights } = item as Record<string, unknown>;
    if (typeof url !== "string" || !url) return [];
    const snippet = text(excerpt) ?? (Array.isArray(excerpts) ? text(excerpts[0]) : undefined) ?? text(body)
      ?? (Array.isArray(highlights) ? text(highlights[0]) : undefined);
    return [{
      ...(text(title) && { title: text(title) }),
      url: redactLinks(url),
      ...(snippet && { excerpt: snippet.length > MAX_SEARCH_EXCERPT ? snippet.slice(0, MAX_SEARCH_EXCERPT) + "…" : snippet }),
    }];
  }).slice(0, MAX_SEARCH_SOURCES);
  const error = includeErrorText && !Array.isArray(result) ? text(result?.message) ?? text(result?.error) : undefined;
  if (!query && !sources.length && !error) return undefined;
  return {
    ...(query && { query }),
    ...(queries?.length && { queries }),
    sources,
    ...(error && { error }),
  };
}

/** Provider-executed web_search calls recorded in a model call's response, summarized for the generation. */
function generationSearches(attrs: Attributes, fullContent: boolean) {
  const results = parsed(attrs["ai.response.tool_results"]);
  if (!Array.isArray(results)) return undefined;
  const searches = results.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || (entry as { toolName?: unknown }).toolName !== "web_search") return [];
    const summary = webSearchSummary((entry as { input?: unknown }).input, (entry as { output?: unknown }).output, fullContent);
    return summary ? [summary] : [];
  });
  return searches.length ? searches : undefined;
}

// Only these raw fields can pass through. Langfuse I/O and metadata are built below from their sources.
const SEARCH_ONLY_ATTRIBUTES = [
  LF.ENVIRONMENT, LF.RELEASE, LF.IS_APP_ROOT,
  "gen_ai.conversation.id", "agent.turn.id", "agent.run.id", "gen_ai.tool.call.id",
  "gen_ai.request.model", "gen_ai.response.model", "gen_ai.response.id", "gen_ai.provider.name",
  ...TRACE_CONTEXT_KEYS.map((key) => "ai.settings.context.waka." + key),
];

const USAGE_AND_TIMING_ATTRIBUTES = [
  "gen_ai.usage.input_tokens", "gen_ai.usage.output_tokens", "gen_ai.usage.cache_read.input_tokens",
  "gen_ai.usage.cache_creation.input_tokens", "gen_ai.usage.cost", "gen_ai.usage.gateway_cost",
  "agent.usage.input_tokens", "agent.usage.output_tokens", "agent.usage.cache_read_tokens", "agent.usage.cache_write_tokens",
  "agent.usage.cost_usd", "gen_ai.client.operation.duration", "gen_ai.client.operation.time_to_first_chunk",
  "gen_ai.execute_tool.duration",
];

function pickAttributes(raw: Attributes, keys: string[]): Attributes {
  const attrs: Attributes = {};
  for (const key of keys) {
    if (raw[key] !== undefined) attrs[key] = raw[key];
  }
  return attrs;
}

function mapped(span: ReadableSpan, fullContent: boolean, inherited?: TraceContext): Attributes {
  const raw = span.attributes;
  const attrs = fullContent ? { ...raw } : pickAttributes(raw, SEARCH_ONLY_ATTRIBUTES);
  if (!fullContent) {
    for (const key of USAGE_AND_TIMING_ATTRIBUTES) {
      const value = raw[key];
      if (typeof value === "number" && Number.isFinite(value)) attrs[key] = value;
    }
  }
  const ctx = (key: keyof TraceContext) => raw["ai.settings.context.waka." + key] ?? inherited?.[key];
  const set = (key: string, value: unknown) => {
    if (typeof value === "string" && value) attrs[key] = value;
  };
  set(LF.TRACE_SESSION_ID, raw["gen_ai.conversation.id"] ?? raw["vercel.session_id"] ?? raw["agent.run.id"]);
  const root = span.name.startsWith("invoke_agent");
  const channel = channelName(ctx("channel")) ?? (root ? channelName(raw["agent.channel.kind"]) ?? channelName(raw["agent.channel.name"]) : undefined);
  const trigger = ctx("trigger") ?? (root ? (raw["agent.schedule.id"] || raw["agent.session.origin"] === "schedule" ? "scheduled" : "message") : undefined);
  set(LF.TRACE_USER_ID, ctx("user_id") ?? (root && raw["agent.principal.current.type"] === "user" ? raw["agent.principal.current.id"] : undefined));
  for (const [key, value] of Object.entries({ turn_id: raw["agent.turn.id"], org_id: ctx("org_id"), member_id: ctx("member_id"), channel, trigger, chat_type: ctx("chat_type") })) {
    set(LF.TRACE_METADATA + "." + key, value);
  }
  const tags = [channel, trigger === "scheduled" ? "scheduled" : undefined].filter((v): v is string => !!v);
  if (tags.length) attrs[LF.TRACE_TAGS] = tags;
  if (fullContent) {
    set(LF.OBSERVATION_INPUT, raw["gen_ai.input.messages"] ?? raw["gen_ai.tool.call.arguments"]);
    set(LF.OBSERVATION_OUTPUT, raw["gen_ai.output.messages"] ?? raw["gen_ai.tool.call.result"]);
  }
  set(LF.OBSERVATION_MODEL, raw["gen_ai.response.model"] ?? raw["gen_ai.request.model"]);
  if (span.name.startsWith("chat ")) {
    attrs[LF.OBSERVATION_TYPE] = "generation";
    // Searches the provider ran inside this model call; readable here even when the tool span is not.
    const searches = generationSearches(raw, fullContent);
    if (searches) attrs[LF.OBSERVATION_METADATA + ".web_search"] = JSON.stringify(searches);
  } else if (span.name.startsWith("execute_tool ")) {
    attrs[LF.OBSERVATION_TYPE] = "tool";
    const tool = raw["gen_ai.tool.name"];
    if (tool === "web_search" || isPublicToolName(tool)) set("gen_ai.tool.name", tool);
    const search = tool === "web_search"
      ? webSearchSummary(raw["gen_ai.tool.call.arguments"], raw["gen_ai.tool.call.result"], fullContent) : undefined;
    if (search) {
      const { sources, error, ...query } = search;
      if (Object.keys(query).length) attrs[LF.OBSERVATION_INPUT] = JSON.stringify(query);
      if (!fullContent || sources.length || error) attrs[LF.OBSERVATION_OUTPUT] = JSON.stringify({ sources, ...(error && { error }) });
    }
  }
  return attrs;
}

// Eve may derive a capability name from a tool argument. Keep known operation labels and model IDs.
const OPERATION_NAMES = new Set(["agent.channel.deliver", "agent.step", "agent.approval", "agent.approval.request",
  "agent.approval.response", "agent.memory", "ai.toolCall", "invoke_agent waka"]);

function searchOnlySpanName(span: ReadableSpan, attrs: Attributes) {
  if (OPERATION_NAMES.has(span.name)) return span.name;
  if (span.name.startsWith("chat ")) return "chat " + (attrs[LF.OBSERVATION_MODEL] ?? "model");
  if (span.name.startsWith("invoke_agent")) return "invoke_agent";
  if (span.name.startsWith("execute_tool ")) return attrs["gen_ai.tool.name"] ? "execute_tool " + attrs["gen_ai.tool.name"] : "execute_tool";
  return "operation";
}

function identity({ traceId, spanId, traceFlags, isRemote }: SpanContext): SpanContext {
  return { traceId, spanId, traceFlags, isRemote };
}

/** Eve supplies a destination-specific readable span. Project onto that view only. */
export function langfuseProcessor(delegate: SpanProcessor): SpanProcessor {
  const fullContent = process.env.WAKA_TRACE_CONTENT === "full";
  const resources = new WeakMap<Resource, Resource>();
  // Child model spans carry per-turn runtimeContext (from session.auth.current); inherit it on the enclosing
  // invoke_agent root span so shared sessions keep each turn's real trigger/tags instead of session origin.
  const traceContexts = new Map<string, TraceContext>();
  return {
    onStart: (span, context) => delegate.onStart(span, context),
    onEnd(span) {
      const root = span.name.startsWith("invoke_agent");
      const traceId = span.spanContext().traceId;
      let inherited: TraceContext | undefined;
      if (root) {
        inherited = traceContexts.get(traceId);
        if (!span.parentSpanContext?.spanId) traceContexts.delete(traceId);
      } else {
        const context = extractTraceContext(span.attributes);
        if (context) {
          if (!traceContexts.has(traceId) && traceContexts.size >= MAX_TRACKED_TRACES) {
            const oldest = traceContexts.keys().next().value;
            if (oldest !== undefined) traceContexts.delete(oldest);
          }
          traceContexts.set(traceId, { ...traceContexts.get(traceId), ...context });
        }
      }
      const attributes = mapped(span, fullContent, inherited);
      if (fullContent) {
        const name = redactLinks(span.name);
        const status = span.status.message ? { ...span.status, message: redactLinks(span.status.message) } : span.status;
        const events = span.events.map(event => ({
          ...event, name: redactLinks(event.name), ...(event.attributes && { attributes: redactAttributes(event.attributes) }),
        }));
        const cleanAttributes = redactAttributes(attributes);
        delegate.onEnd(new Proxy(span, {
          get(target, key) {
            if (key === "attributes") return cleanAttributes;
            if (key === "name") return name;
            if (key === "status") return status;
            if (key === "events") return events;
            const value = Reflect.get(target, key, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }));
        return;
      }

      let resource = resources.get(span.resource);
      if (!resource) {
        resource = resourceFromAttributes(pickAttributes(span.resource.attributes, ["service.name", "service.version", "deployment.environment.name"]));
        resources.set(span.resource, resource);
      }
      // Status messages, exceptions, link attributes and vendor trace state can all carry free text.
      delegate.onEnd({
        name: searchOnlySpanName(span, attributes), attributes, resource,
        instrumentationScope: { name: span.instrumentationScope.name, version: span.instrumentationScope.version },
        spanContext: () => identity(span.spanContext()),
        parentSpanContext: span.parentSpanContext && identity(span.parentSpanContext),
        links: span.links.map(({ context }) => ({ context: identity(context) })),
        events: [], status: { code: span.status.code },
        kind: span.kind, startTime: span.startTime, endTime: span.endTime, duration: span.duration, ended: span.ended,
        droppedAttributesCount: span.droppedAttributesCount, droppedEventsCount: span.droppedEventsCount, droppedLinksCount: span.droppedLinksCount,
      });
    },
    shutdown: () => {
      traceContexts.clear();
      return delegate.shutdown();
    },
    async forceFlush() {
      // Eve awaits this checkpoint after tools and deliveries. The SDK still owns
      // the export and its transport timeout once the turn stops waiting.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          delegate.forceFlush(),
          new Promise<void>((resolve) => { timer = setTimeout(resolve, 300); }),
        ]);
      } catch {
        // Telemetry failures must not interrupt an agent turn.
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
