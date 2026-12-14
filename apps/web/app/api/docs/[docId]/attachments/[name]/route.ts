import { workspaceBlobStore } from "@/lib/api/blob-runtime";
import { docRequestUserId } from "@/lib/api/doc-access";
import { docAttachmentResponse, docFailure, docSnapshotParam, docVersionParam } from "@/lib/api/docs-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ docId: string; name: string }> }) {
  try {
    const { docId, name } = await params;
    const url = new URL(request.url);
    const blobs = workspaceBlobStore();
    return await docAttachmentResponse({
      blobs,
      docId,
      name,
      userId: await docRequestUserId(request),
      version: docVersionParam(url),
      snapshot: docSnapshotParam(url),
      signal: request.signal,
    });
  } catch (error) {
    return docFailure(error);
  }
}
