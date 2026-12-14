import { platformRequest } from "@/lib/api/platform-auth";
import { getPlatformGrant, putPlatformGrant } from "@/lib/api/platform-credit-grants";

type Context = { params: Promise<{ grantId: string }> };

export async function GET(request: Request, { params }: Context) {
  return platformRequest(request, async () => getPlatformGrant((await params).grantId));
}

export async function PUT(request: Request, { params }: Context) {
  return putPlatformGrant(request, (await params).grantId);
}
