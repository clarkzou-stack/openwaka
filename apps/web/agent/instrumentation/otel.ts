import { disableInstrumentation } from "eve/instrumentation";
import { otel } from "eve/instrumentation/otel";
import { captureTurn, langfuseConfig } from "../lib/langfuse-trace";

const config = langfuseConfig(process.env);
export default config ? otel({
  resource: { "deployment.environment.name": config.environment, ...(config.release && { "service.version": config.release }) },
  tracePolicy: captureTurn,
}) : disableInstrumentation();
