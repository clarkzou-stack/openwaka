import { mcpClientMetadata } from "@/lib/api/mcp-oauth";

export const dynamic = "force-dynamic";

/** Waka's OAuth client ID metadata document for team MCP servers (its URL is the client_id). Public; only served over HTTPS deployments. */
export function GET() {
  const metadata = mcpClientMetadata();
  if (!metadata) return new Response(null, { status: 404 });
  return Response.json(metadata, { headers: { "cache-control": "public, max-age=300" } });
}
