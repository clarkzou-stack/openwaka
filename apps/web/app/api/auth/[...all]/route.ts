import { toNextJsHandler } from "better-auth/next-js";

import { logEvent } from "@/lib/event-log";
import { getAuth } from "@/lib/auth/auth";

export const dynamic = "force-dynamic";

async function handle(request: Request, method: "GET" | "POST") {
  try {
    const handler = toNextJsHandler(await getAuth());
    return handler[method](request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Auth is not configured";
    return Response.json({ error: message }, { status: 503 });
  }
}

export function GET(request: Request) {
  return handle(request, "GET");
}

export async function POST(request: Request) {
  if (new URL(request.url).pathname.replace(/\/$/, "") !== "/api/auth/stripe/webhook") return handle(request, "POST");
  try {
    const response = await handle(request, "POST");
    if (response.status === 400 || response.status >= 500) logEvent("billing.failed", { reason: "webhook_error" }, "ERROR");
    return response;
  } catch (error) {
    logEvent("billing.failed", { reason: "webhook_error" }, "ERROR");
    throw error;
  }
}
