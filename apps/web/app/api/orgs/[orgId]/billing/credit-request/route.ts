import { postOrgCreditRequest } from "@/lib/api/billing";

export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  return postOrgCreditRequest(request, (await params).orgId);
}
