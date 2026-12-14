import { docRequestUserId } from "@/lib/api/doc-access";
import { workspaceBlobStore } from "@/lib/api/blob-runtime";
import { docFailure, docFileHeaders, docSnapshotParam, docVersionParam } from "@/lib/api/docs-api";
import { exportDocPdf } from "@/lib/api/doc-pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  try {
    const userId = await docRequestUserId(request);
    const url = new URL(request.url);
    const blobs = workspaceBlobStore();
    const { docId } = await params;
    const found = await exportDocPdf({ docId, userId, blobs, version: docVersionParam(url), snapshot: docSnapshotParam(url) }, request.signal);
    return new Response(new Blob([new Uint8Array(found.bytes)]).stream(), {
      headers: {
        ...docFileHeaders(found.doc.title, found.version.number, "pdf"),
        "content-type": "application/pdf",
      },
    });
  } catch (error) {
    return docFailure(error);
  }
}
