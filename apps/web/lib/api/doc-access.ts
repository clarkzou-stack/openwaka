import { db } from "@waka/db";
import { resolveRequestUserId } from "../auth/session-user";
import { isDocsPublicHost } from "../docs-origin";

/** A cookie left on a former app domain must never grant access through a public reader endpoint. */
export async function docRequestUserId(request: Request) {
  return isDocsPublicHost(request) ? null : resolveRequestUserId(request);
}

export async function shouldRedirectPublicDoc(headers: Headers, docId: string) {
  if (isDocsPublicHost(headers)) return false;
  if (await resolveRequestUserId(new Request("http://docs.local", { headers }))) return false;
  const doc = await db.query.doc.findFirst({ where: { id: docId }, columns: { visibility: true } });
  return doc?.visibility === "public";
}
