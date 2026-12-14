import { issueDeletionCode, resolveDeletionSession } from "@/lib/api/deletion";

function noStoreJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  const session = await resolveDeletionSession(request);
  if (!session) return noStoreJson({ error: "unauthorized" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "invalid_json" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return noStoreJson({ error: "invalid_input" }, 400);
  }

  const { scope, orgId } = body as { scope?: unknown; orgId?: unknown };
  if (scope !== "account" && scope !== "org") {
    return noStoreJson({ error: "invalid_input" }, 400);
  }
  if (scope === "org" && (typeof orgId !== "string" || orgId.trim().length < 8)) {
    return noStoreJson({ error: "invalid_org" }, 400);
  }

  const result = await issueDeletionCode({
    userId: session.userId,
    scope,
    orgId: typeof orgId === "string" ? orgId.trim() : undefined,
    headers: request.headers,
  });
  if (!result.ok) {
    return noStoreJson({ error: result.error, ...(result.code ? { code: result.code } : {}) }, result.status);
  }
  return noStoreJson({ ok: true, expiresInSeconds: result.expiresInSeconds }, 200);
}
