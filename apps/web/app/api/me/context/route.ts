import { json } from "@/lib/api/org-context";
import { resolveMeContext } from "@/lib/api/me-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { status, body } = await resolveMeContext(request);
  return json(body, status);
}
