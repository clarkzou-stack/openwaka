import { postOrgTopUp } from "@/lib/api/billing";

export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  return postOrgTopUp(request, (await params).orgId);
}
