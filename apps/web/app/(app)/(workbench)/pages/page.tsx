import { DocsView } from "@/components/docs-view";
import { docsPublicOrigin } from "@/lib/docs-origin";

export default function Page() {
  return <DocsView publicOrigin={docsPublicOrigin()} />;
}
