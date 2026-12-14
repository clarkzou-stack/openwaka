import { Suspense } from "react";
import { ConnectorView } from "@/components/connector-view";

export default function ConnectorPage() {
  return (
    <Suspense fallback={null}>
      <ConnectorView />
    </Suspense>
  );
}
