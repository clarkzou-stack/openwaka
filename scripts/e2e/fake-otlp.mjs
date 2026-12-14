// Fake OTLP/HTTP collector for JSON with optional gzip. The e2e stack points the web app's OTEL_EXPORTER_OTLP_ENDPOINT at t.otel in place of Grafana.
// Specs query received spans, metrics and logs in process memory. The collector never forwards them.
import { createServer } from "node:http";
import { gunzipSync } from "node:zlib";

/** Convert OTLP JSON KeyValue[] to a plain object, turning intValue strings into numbers. */
function attrs(list) {
  const out = {};
  for (const item of list ?? []) out[item.key] = anyValue(item.value);
  return out;
}

function anyValue(value) {
  if (!value) return undefined;
  if ("stringValue" in value) return value.stringValue;
  if ("intValue" in value) return Number(value.intValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("boolValue" in value) return value.boolValue;
  if ("arrayValue" in value) return (value.arrayValue.values ?? []).map(anyValue);
  return undefined;
}

export async function startFakeOtlp({ onTraces } = {}) {
  /** { service, scope, name, traceId, spanId, parentSpanId, attributes, status } */
  const spans = [];
  /** Path and authorization header for each export request. */
  const requests = [];
  /** Data points in arrival order: { service, instance, name, attributes, value, time }. Later points in one series (same process and attributes) carry newer cumulative values. */
  const points = [];
  const logs = [];

  function ingestLogs(body) {
    for (const rl of body.resourceLogs ?? []) {
      const resource = attrs(rl.resource?.attributes);
      for (const sl of rl.scopeLogs ?? []) {
        for (const record of sl.logRecords ?? []) {
          logs.push({
            service: resource["service.name"],
            instance: resource["service.instance.id"],
            scope: sl.scope?.name,
            body: anyValue(record.body),
            severity: record.severityText,
            traceId: record.traceId,
            spanId: record.spanId,
          });
        }
      }
    }
  }

  function ingestTraces(body, path) {
    onTraces?.(body, path);
    for (const rs of body.resourceSpans ?? []) {
      const service = attrs(rs.resource?.attributes)["service.name"];
      for (const ss of rs.scopeSpans ?? []) {
        for (const span of ss.spans ?? []) {
          spans.push({
            path,
            service,
            scope: ss.scope?.name,
            name: span.name,
            traceId: span.traceId,
            spanId: span.spanId,
            parentSpanId: span.parentSpanId || null,
            attributes: attrs(span.attributes),
            status: span.status ?? {},
          });
        }
      }
    }
  }

  function ingestMetrics(body) {
    for (const rm of body.resourceMetrics ?? []) {
      const resource = attrs(rm.resource?.attributes);
      const service = resource["service.name"];
      // Each process gets a new service.instance.id on startup so cumulative counters remain separate across instances and restarts.
      const instance = resource["service.instance.id"] ?? null;
      for (const sm of rm.scopeMetrics ?? []) {
        for (const metric of sm.metrics ?? []) {
          const data = metric.sum ?? metric.gauge ?? metric.histogram;
          for (const dp of data?.dataPoints ?? []) {
            const value = metric.histogram ? Number(dp.count ?? 0) : Number(dp.asInt ?? dp.asDouble ?? 0);
            points.push({ service, instance, name: metric.name, attributes: attrs(dp.attributes), value, time: Number(dp.timeUnixNano ?? 0) });
          }
        }
      }
    }
  }

  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        let raw = Buffer.concat(chunks);
        if (req.headers["content-encoding"] === "gzip") raw = gunzipSync(raw);
        const body = raw.length ? JSON.parse(raw.toString("utf8")) : {};
        const path = (req.url ?? "").split("?")[0];
        requests.push({ path, authorization: req.headers.authorization ?? null });
        if (path.endsWith("/v1/traces")) ingestTraces(body, path);
        else if (path.endsWith("/v1/metrics")) ingestMetrics(body);
        else if (path.endsWith("/v1/logs")) ingestLogs(body);
        res.writeHead(200, { "content-type": "application/json" });
        res.end("{}");
      } catch {
        res.writeHead(400);
        res.end();
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const matches = (have, want) => Object.entries(want).every(([key, value]) => have[key] === value);

  return {
    origin,
    spans,
    points,
    logs,
    requests,
    /** Latest value matching the name and attributes, or undefined if missing. For a cumulative counter this is the total so far. */
    metric(name, want = {}, { service = "waka-web" } = {}) {
      for (let i = points.length - 1; i >= 0; i -= 1) {
        const point = points[i];
        if (point.name === name && point.service === service && matches(point.attributes, want)) return point.value;
      }
      return undefined;
    },
    /**
     * Sum the latest value of each series matching the attribute subset, e.g. failures across all error_code
     * values.
     * Series are per process. A restarted process counts from zero, while a stopped process retains its final
     * value, so the total never decreases.
     */
    metricSum(name, want = {}, { service = "waka-web" } = {}) {
      const latest = new Map();
      for (const point of points) {
        if (point.name !== name || point.service !== service || !matches(point.attributes, want)) continue;
        latest.set(JSON.stringify([point.instance, point.attributes]), point.value);
      }
      return [...latest.values()].reduce((sum, value) => sum + value, 0);
    },
    findSpans(predicate) {
      return spans.filter(predicate);
    },
    parentOf(span) {
      return span.parentSpanId ? spans.find((item) => item.spanId === span.parentSpanId && item.traceId === span.traceId) ?? null : null;
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
