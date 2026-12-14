import { db, requireRow, tables } from "@waka/db";
import { eq, inArray } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";

import { OomolTeamClient, oomolProjectConfigFromEnv, oomolTeamConfigFromEnv } from "@waka/connector-client";
import { setSessionResolverForTests } from "../auth/session-user";
import { disconnectServiceAccount, listConnectorCatalog, setOomolTeamClientForTests } from "./catalog-connection";
import { POST as startOAuth } from "../../app/api/orgs/[orgId]/connectors/[service]/oauth/route";

const enabled = process.env.WAKA_REAL_CONNECTOR === "1";

function requestId(): string {
  return process.env.OOMOL_E2E_CONNECTION_REQUEST_ID?.trim() ?? "";
}

function projectReady(): boolean {
  return Boolean(
    process.env.OOMOL_PERSONAL_API_KEY?.trim() &&
      process.env.OOMOL_PROJECT_API_KEY?.trim() &&
      process.env.OOMOL_PROJECT_ID?.trim(),
  );
}

describe("real OOMOL catalog connect", { skip: enabled ? false : "set WAKA_REAL_CONNECTOR=1" }, () => {
  const organizationId = randomUUID();
  const userId = randomUUID();

  after(async () => {
    if (!enabled) return;
    setSessionResolverForTests(undefined);
    await db.$client.end();
  });

  it("phase 1 prints a GitHub authorization URL and stops", async (t) => {
    if (requestId()) {
      t.skip("phase 1 is skipped when OOMOL_E2E_CONNECTION_REQUEST_ID is set");
      return;
    }
    if (!projectReady()) {
      t.skip("OOMOL_PERSONAL_API_KEY, OOMOL_PROJECT_API_KEY, and OOMOL_PROJECT_ID are required");
      return;
    }
    process.env.BETTER_AUTH_URL ||= "http://localhost:3000";
    await db.insert(tables.user).values({ id: userId, name: "C6", email: `${userId}@example.com` });
    await db.insert(tables.organization).values({ id: organizationId, name: "C6", slug: `c6-${organizationId.slice(0, 8)}` });
    await db.insert(tables.member).values({ id: randomUUID(), organizationId, userId, role: "admin" });
    setSessionResolverForTests(async () => userId);
    const response = await startOAuth(new Request("http://localhost/connectors/github/oauth", { method: "POST", body: JSON.stringify({ scope: "team" }) }), {
      params: Promise.resolve({ orgId: organizationId, service: "github" }),
    });
    assert.equal(response.status, 200);
    const started = (await response.json()) as { authorizationUrl: string; connectionRequestId: string; externalName: string };
    assert.equal(new URL(started.authorizationUrl).protocol, "https:");
    const row = await db.query.connection.findFirst({ where: { connectionRequestId: started.connectionRequestId } }).then(requireRow);
    assert.equal(row.status, "pending");
    assert.ok(row.providerConfigId);
    assert.equal(row.remoteProjectId, process.env.OOMOL_PROJECT_ID?.trim());
    // Keep the local row for phase 2 so confirmation can find the request after this process exits.
    console.log(`authorizationUrl=${started.authorizationUrl}`);
    console.log(`connectionRequestId=${started.connectionRequestId}`);
    console.log(`externalName=${started.externalName}`);
    console.log(`providerConfigId=${row.providerConfigId}`);
    console.log(`projectId=${row.remoteProjectId}`);
  });

  it("phase 2 confirms the request when given its id", async (t) => {
    const id = requestId();
    if (!id) {
      t.skip("set OOMOL_E2E_CONNECTION_REQUEST_ID from phase 1");
      return;
    }
    if (!projectReady()) {
      t.skip("OOMOL_PERSONAL_API_KEY, OOMOL_PROJECT_API_KEY, and OOMOL_PROJECT_ID are required");
      return;
    }
    const row = await db.query.connection.findFirst({ where: { connectionRequestId: id } }).then((row) => row ?? null);
    if (!row?.connectedByUserId) {
      t.skip("no owned connection row holds that request id");
      return;
    }
    const config = oomolTeamConfigFromEnv();
    assert.ok(config);
    // Run the real OOMOL client without the Next.js Data Cache in this Node test.
    setOomolTeamClientForTests(new OomolTeamClient(config));
    const catalog = await listConnectorCatalog(
      { organizationId: row.organizationId, userId: row.connectedByUserId, role: "admin" },
    ).finally(() => setOomolTeamClientForTests(undefined));
    assert.ok(!("ok" in catalog));
    const service = catalog.services.find((item) => item.service === row.provider);
    assert.equal(service?.accounts.active, 1);
    const stored = await db.query.connection.findFirst({ where: { id: row.id } }).then(requireRow);
    assert.ok(stored.connectedAccountId);
    assert.equal(stored.remoteProjectId, process.env.OOMOL_PROJECT_ID?.trim());
    assert.ok(stored.providerConfigId);
    console.log(`confirmed service=${row.provider} connectedAccountId=${stored.connectedAccountId}`);
  });

  it("phase 4 disconnects the confirmed account and keeps the shared provider config", async (t) => {
    if (process.env.OOMOL_E2E_DISCONNECT !== "1") {
      t.skip("set OOMOL_E2E_DISCONNECT=1");
      return;
    }
    const id = requestId();
    if (!id) {
      t.skip("set OOMOL_E2E_CONNECTION_REQUEST_ID from phase 1");
      return;
    }
    if (!projectReady()) {
      t.skip("OOMOL_PERSONAL_API_KEY, OOMOL_PROJECT_API_KEY, and OOMOL_PROJECT_ID are required");
      return;
    }
    const row = await db.query.connection.findFirst({ where: { connectionRequestId: id } }).then((row) => row ?? null);
    if (!row?.connectedAccountId || !row.providerConfigId || !row.connectedByUserId) {
      t.skip("connection is not active");
      return;
    }
    const accountId = row.connectedAccountId;
    const providerConfigId = row.providerConfigId;
    const result = await disconnectServiceAccount(
      { organizationId: row.organizationId, userId: row.connectedByUserId, role: "admin" },
      row.provider,
      row.id,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(await db.$count(tables.connection, eq(tables.connection.id, row.id)), 0);
    assert.equal(await remoteAccountStatus(accountId, providerConfigId, row.organizationId), 404);
    assert.equal(await sharedGithubConfigRemains(), true);
    console.log(`disconnected service=${row.provider} connectedAccountId=${accountId}`);
    await deleteFixtureOrg(row.organizationId);
  });
});

async function remoteAccountStatus(accountId: string, providerConfigId: string, userId: string): Promise<number> {
  const config = oomolProjectConfigFromEnv();
  if (!config) throw new Error("connector_runtime_unconfigured");
  const params = new URLSearchParams({ providerConfigId, userId });
  const response = await fetch(
    `${config.baseUrl}/v1/saas/connected-accounts/${encodeURIComponent(accountId)}?${params.toString()}`,
    { headers: { authorization: `Bearer ${config.projectApiKey}`, accept: "application/json" } },
  );
  await response.arrayBuffer();
  return response.status;
}

async function sharedGithubConfigRemains(): Promise<boolean> {
  const config = oomolProjectConfigFromEnv();
  if (!config) return false;
  const response = await fetch(`${config.baseUrl}/v1/saas/projects/${encodeURIComponent(config.projectId)}/provider-configs`, {
    headers: { authorization: `Bearer ${config.teamApiKey}`, accept: "application/json" },
  });
  const body = (await response.json()) as { data?: Array<{ slug?: string }> };
  return Array.isArray(body.data) && body.data.some((item) => item.slug === "waka-github-oauth2");
}

/** Delete only the temporary team seeded in phase 1. For other teams, just disconnect the account. */
async function deleteFixtureOrg(organizationId: string) {
  const org = await db.query.organization.findFirst({ where: { id: organizationId }, columns: { name: true } }).then((row) => row ?? null);
  if (org?.name !== "C6") return;
  const members = await db.query.member.findMany({ where: { organizationId }, columns: { userId: true } });
  await db.delete(tables.connection).where(eq(tables.connection.organizationId, organizationId));
  await db.delete(tables.member).where(eq(tables.member.organizationId, organizationId));
  await db.delete(tables.organization).where(eq(tables.organization.id, organizationId)).returning().then(([row]) => requireRow(row));
  if (members.length) {
    await db.delete(tables.user).where(inArray(tables.user.id, members.map((member) => member.userId)));
  }
}
