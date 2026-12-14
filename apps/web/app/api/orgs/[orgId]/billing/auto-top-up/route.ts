import { putOrgAutoTopUp } from "@/lib/api/billing";

export async function PUT(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  return putOrgAutoTopUp(request, (await params).orgId);
}
