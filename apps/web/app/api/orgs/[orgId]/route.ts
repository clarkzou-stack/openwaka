import { deleteOrganizationForAdmin, resolveDeletionSession } from "@/lib/api/deletion";

type Params = { params: Promise<{ orgId: string }> };

function noStoreJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

export async function DELETE(request: Request, { params }: Params) {
  const { orgId } = await params;
  if (!orgId || orgId.length < 8) {
    return noStoreJson({ error: "invalid_org" }, 400);
  }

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

  const { confirmName, code, password } = body as Record<string, unknown>;
  if (typeof confirmName !== "string" || !confirmName.trim()) {
    return noStoreJson({ error: "confirm_name_mismatch" }, 400);
  }
  if (code !== undefined && typeof code !== "string") return noStoreJson({ error: "invalid_input" }, 400);
  if (password !== undefined && typeof password !== "string") return noStoreJson({ error: "invalid_input" }, 400);

  const result = await deleteOrganizationForAdmin({
    session,
    orgId,
    confirmName,
    code,
    password,
  });

  if (!result.ok) {
    return noStoreJson(
      {
        error: result.error,
        ...(result.code ? { code: result.code } : {}),
        ...(result.reason ? { reason: result.reason } : {}),
      },
      result.status,
    );
  }

  return noStoreJson(
    { ok: true, deletedOrgId: result.deletedOrgId, deletedOrgName: result.deletedOrgName },
    200,
  );
}
