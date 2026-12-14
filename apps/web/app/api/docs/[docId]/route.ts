import { workspaceBlobStore } from "@/lib/api/blob-runtime";
import { docRequestUserId } from "@/lib/api/doc-access";
import { docFailure, docVersionParam, docDetailResponse } from "@/lib/api/docs-api";
export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  try {
    return await docDetailResponse((await params).docId, await docRequestUserId(request), docVersionParam(new URL(request.url)), workspaceBlobStore);
  } catch (e) {
    return docFailure(e);
  }
}
