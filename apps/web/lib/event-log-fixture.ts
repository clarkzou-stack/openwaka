import type { TestContext } from "node:test";

import { setEventSink, type EventSink } from "./event-log";

export function captureEvents(t: TestContext) {
  const records: Parameters<EventSink["emit"]>[0][] = [];
  const previous = process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT;
  process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT = "http://collector.test/v1/logs";
  setEventSink({ emit: record => records.push(record), flush: async () => {} });
  t.after(() => {
    setEventSink(undefined);
    if (previous === undefined) delete process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT;
    else process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT = previous;
  });
  return records;
}
