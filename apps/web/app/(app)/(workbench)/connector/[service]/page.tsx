import { ConnectorServiceView } from "@/components/connector-accounts";

export default async function ConnectorServicePage({ params }: { params: Promise<{ service: string }> }) {
  const { service } = await params;
  return <ConnectorServiceView service={service} />;
}
