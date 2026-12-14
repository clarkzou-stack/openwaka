import { getOrgBilling } from "@/lib/api/billing";

export async function GET(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const response = await getOrgBilling(request, (await params).orgId);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
