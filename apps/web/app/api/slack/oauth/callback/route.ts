import { completeSlackOAuth } from "@/lib/api/slack-oauth";

export async function GET(request: Request) {
  return completeSlackOAuth(request);
}
