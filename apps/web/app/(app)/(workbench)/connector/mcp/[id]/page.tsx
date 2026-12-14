import { McpServerDetailView } from "@/components/mcp-servers";

export default async function McpServerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <McpServerDetailView id={id} />;
}
