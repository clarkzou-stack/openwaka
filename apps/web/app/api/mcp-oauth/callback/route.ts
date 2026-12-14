import { completeMcpOAuth } from "@/lib/api/mcp-oauth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Where authorization servers send the browser back after an admin authorizes a team MCP server. */
export async function GET(request: Request) {
  return completeMcpOAuth(request);
}
