import { serveDocFile } from "@/lib/api/doc-file-route";

export const dynamic = "force-dynamic";

/** The snapshot as the reader page frames it. */
export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  return serveDocFile(request, (await params).docId, "frame");
}
