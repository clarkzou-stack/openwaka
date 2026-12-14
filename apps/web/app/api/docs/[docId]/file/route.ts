import { serveDocFile } from "@/lib/api/doc-file-route";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  const mode = new URL(request.url).searchParams.get("inline") === "1" ? "inline" : "attachment";
  return serveDocFile(request, (await params).docId, mode);
}
