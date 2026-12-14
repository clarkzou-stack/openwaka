import { platformRequest } from "@/lib/api/platform-auth";
import { listPlatformOrganizations } from "@/lib/api/platform-organizations";

export async function GET(request: Request) {
  return platformRequest(request, () => listPlatformOrganizations(request));
}
