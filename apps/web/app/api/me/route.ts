import { deleteAccountForUser, MAX_ACKNOWLEDGE_ORGS, resolveDeletionSession } from "@/lib/api/deletion";
import { getAuth } from "@/lib/auth/auth";

function noStoreJson(body: unknown, status = 200, setCookies: readonly string[] = []): Response {
  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  for (const cookie of setCookies) headers.append("set-cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

export async function DELETE(request: Request) {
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

  const { code, password, confirmText, acknowledgeOrgsToDelete } = body as Record<string, unknown>;
  if (
    acknowledgeOrgsToDelete !== undefined
    && (
      !Array.isArray(acknowledgeOrgsToDelete)
      || acknowledgeOrgsToDelete.length > MAX_ACKNOWLEDGE_ORGS
      || !acknowledgeOrgsToDelete.every((id) => typeof id === "string")
    )
  ) {
    return noStoreJson({ error: "invalid_input" }, 400);
  }
  if (code !== undefined && typeof code !== "string") return noStoreJson({ error: "invalid_input" }, 400);
  if (password !== undefined && typeof password !== "string") return noStoreJson({ error: "invalid_input" }, 400);
  if (confirmText !== undefined && typeof confirmText !== "string") return noStoreJson({ error: "invalid_input" }, 400);

  let clearCookies: string[] = [];
  const result = await deleteAccountForUser({
    session,
    acknowledgeOrgsToDelete: (acknowledgeOrgsToDelete as string[] | undefined) ?? [],
    code,
    password,
    confirmText,
    beforeFinalDelete: async () => {
      try {
        const auth = await getAuth();
        const signOutRes = await auth.api.signOut({ headers: request.headers, asResponse: true });
        clearCookies = signOutRes.headers.getSetCookie();
      } catch {
        // Session rows are deleted in the database immediately after.
      }
    },
  });

  if (!result.ok) {
    return noStoreJson(
      {
        error: result.error,
        ...(result.code ? { code: result.code } : {}),
        ...(result.blockedOrgs ? { blockedOrgs: result.blockedOrgs } : {}),
        ...(result.billingBlockedOrgs ? { billingBlockedOrgs: result.billingBlockedOrgs } : {}),
        ...(result.orgsToDelete ? { orgsToDelete: result.orgsToDelete } : {}),
      },
      result.status,
    );
  }

  return noStoreJson(
    { ok: true, deletedUserId: result.deletedUserId, deletedOrgIds: result.deletedOrgIds },
    200,
    clearCookies,
  );
}
