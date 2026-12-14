import { revokePlatformGrant } from "@/lib/api/platform-credit-grants";

export async function POST(request: Request, { params }: { params: Promise<{ grantId: string }> }) {
  return revokePlatformGrant(request, (await params).grantId);
}
