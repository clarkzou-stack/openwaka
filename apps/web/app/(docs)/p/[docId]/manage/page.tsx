import { redirect } from "next/navigation";
import { docReaderPath } from "@/lib/doc-path";

/** Management moved into the reader; keep old links working, including a pinned version. */
export default async function Page({ params, searchParams }: { params: Promise<{ docId: string }>; searchParams: Promise<{ version?: string | string[] }> }) {
  const [{ docId }, { version }] = await Promise.all([params, searchParams]);
  redirect(docReaderPath(docId, typeof version === "string" ? version : null));
}
