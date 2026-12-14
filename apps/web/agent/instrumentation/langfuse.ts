import { LangfuseSpanProcessor } from "@langfuse/otel";
import { disableInstrumentation } from "eve/instrumentation";
import { otelIntegration } from "eve/instrumentation/otel";
import { exportSpan, langfuseConfig, langfuseProcessor, redactLinks, traceDimensions } from "../lib/langfuse-trace";

const config = langfuseConfig(process.env);
export default config ? otelIntegration({
  spanProcessors: [langfuseProcessor(new LangfuseSpanProcessor({
    ...config, timeout: 2, shouldExportSpan: ({ otelSpan }) => exportSpan(otelSpan),
  }))],
  runtimeContext: ({ session }) => traceDimensions(session.auth.current),
  exportPolicy: {
    attribute({ value }) {
      if (typeof value === "string") return { replace: true, value: redactLinks(value) };
      if (Array.isArray(value) && value.every((v) => typeof v === "string")) return { replace: true, value: value.map(redactLinks) };
      return { emit: true };
    },
  },
}) : disableInstrumentation();
