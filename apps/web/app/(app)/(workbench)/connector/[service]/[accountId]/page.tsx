import { ConnectorAccountView } from "@/components/connector-accounts";

export default async function ConnectorAccountPage({ params }: { params: Promise<{ service: string; accountId: string }> }) {
  const { service, accountId } = await params;
  return <ConnectorAccountView service={service} accountId={accountId} />;
}
