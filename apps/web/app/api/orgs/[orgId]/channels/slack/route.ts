import { db, tables } from "@waka/db";
import { eq } from "drizzle-orm";
import { clearSlackThreadCache } from "@/agent/lib/slack-thread-cache";
import { json, requireOrgAdmin, requireOrgMember } from "@/lib/api/org-context";
import { isOrgAdminRole } from "@/lib/api/org-role";
import { uninstallSlack } from "@/lib/api/slack-oauth";
import { slackConfigured } from "@/lib/chat-apps";
import { invalidateSlackConnections } from "@/lib/slack-connection";

type Params = { params: Promise<{ orgId: string }> };
const statusFields = { slackTeamId: true, slackTeamName: true, appId: true, updatedAt: true } as const;

function slackOpenUrl(connection: { slackTeamId: string; appId: string } | null) {
  if (!connection) return null;
  const app = connection.appId.trim();
  const team = connection.slackTeamId.trim();
  if (!app || !team) return null;
  return `https://slack.com/app_redirect?${new URLSearchParams({ app, team })}`;
}

function connectionStatus(
  orgId: string,
  connection: { slackTeamId: string; slackTeamName: string; appId: string; updatedAt: Date } | null,
  canManage: boolean,
) {
  const configured = slackConfigured();
  return json({
    configured,
    connected: Boolean(connection),
    workspaceName: connection?.slackTeamName ?? null,
    connectedAt: connection?.updatedAt.toISOString() ?? null,
    canManage,
    installUrl: configured && canManage ? `/api/orgs/${encodeURIComponent(orgId)}/channels/slack/install` : null,
    openUrl: slackOpenUrl(connection),
  });
}

export async function GET(request: Request, { params }: Params) {
  const { orgId } = await params;
  const ctx = await requireOrgMember(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const connection = await db.query.slackConnection.findFirst({ where: { organizationId: ctx.actor.organizationId }, columns: statusFields }).then((row) => row ?? null);
  return connectionStatus(orgId, connection, isOrgAdminRole(ctx.actor.role));
}

export async function DELETE(request: Request, { params }: Params) {
  const { orgId } = await params;
  const ctx = await requireOrgAdmin(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const [removed] = await db
    .delete(tables.slackConnection)
    .where(eq(tables.slackConnection.organizationId, ctx.actor.organizationId))
    .returning({ id: tables.slackConnection.id, botTokenSealed: tables.slackConnection.botTokenSealed });
  invalidateSlackConnections();
  if (removed) {
    await clearSlackThreadCache(removed.id).catch(() => {});
    await uninstallSlack(removed.botTokenSealed);
  }
  return connectionStatus(orgId, null, true);
}
