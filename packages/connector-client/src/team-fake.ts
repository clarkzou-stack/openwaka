import { asRecord, asString } from "./http";
import { recordedActions, recordedServiceDetails } from "./team-fixtures";
import {
  OomolTeamClient,
  type ListServicesQuery,
  type ServiceDetail,
  type ServiceList,
  type TeamCallOptions,
} from "./team";

const FIXTURE_KEY = "fixture_team_key_not_logged";

/**
 * Run recorded hosted HTTP responses through the real OomolTeamClient parser.
 * Covers only catalog and action metadata. Connections and execution are handled elsewhere.
 */
export class FakeOomolTeamClient {
  readonly calls: Array<{ method: string; detail: Record<string, unknown> }> = [];
  private readonly client: OomolTeamClient;

  constructor() {
    this.client = new OomolTeamClient({
      baseUrl: "https://connector.oomol.test",
      apiKey: FIXTURE_KEY,
      fetchImpl: (input, init) => Promise.resolve(this.respond(input, init)),
    });
  }

  async listServices(query?: ListServicesQuery, options?: TeamCallOptions): Promise<ServiceList> {
    this.note("listServices", { q: query?.q ?? null, service: query?.service ?? null });
    return this.client.listServices(query, options);
  }

  async getService(service: string, options?: TeamCallOptions): Promise<ServiceDetail> {
    this.note("getService", { service });
    return this.client.getService(service, options);
  }

  async mcp(method: string, params?: unknown, options?: TeamCallOptions): Promise<unknown> {
    const record = asRecord(params);
    const args = asRecord(record?.arguments);
    this.note("mcp", {
      rpc: method,
      name: typeof record?.name === "string" ? record.name : null,
      actionId: typeof args?.actionId === "string" ? args.actionId : null,
      hadTeamName: Boolean(record && "teamName" in record) || Boolean(args && "teamName" in args),
    });
    return this.client.mcp(method, params, options);
  }

  private note(method: string, detail: Record<string, unknown>): void {
    this.calls.push({ method, detail });
  }

  private respond(input: RequestInfo | URL, init?: RequestInit): Response {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = parseBody(init?.body);
    if (method === "GET" && url.pathname === "/v1/providers") return this.listResponse(url);
    const detailPath = url.pathname.match(/^\/v1\/providers\/([^/]+)$/);
    if (method === "GET" && detailPath) return this.detailResponse(decodeURIComponent(detailPath[1] ?? ""));
    if (method === "POST" && url.pathname === "/v1/mcp") return this.mcpResponse(body);
    return json(404, { errorCode: "not_found", errorMessage: "not found" });
  }

  private listResponse(url: URL): Response {
    const q = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const service = url.searchParams.get("service");
    const services = this.details().filter((item) => {
      const name = asString(item.service) ?? "";
      if (service && name !== service) return false;
      if (!q) return true;
      const aliases = Array.isArray(item.searchAliases)
        ? item.searchAliases.filter((alias): alias is string => typeof alias === "string")
        : [];
      const displayName = asString(item.displayName) ?? "";
      return [name, displayName, ...aliases].join(" ").toLowerCase().includes(q);
    });
    return ok(services, { totalCount: services.length });
  }

  private detailResponse(service: string): Response {
    const detail = this.detail(service);
    if (!detail) return json(404, { errorCode: "provider_not_found", errorMessage: "provider not found" });
    return ok(detail);
  }

  private mcpResponse(body: Record<string, unknown>): Response {
    const params = asRecord(body.params);
    const name = asString(params?.name);
    const args = asRecord(params?.arguments);
    const actionId = asString(args?.actionId) ?? "";
    if (body.method === "tools/call" && name === "connector_get_action") {
      const recorded = recordedActions[actionId];
      if (!recorded) {
        return json(200, {
          jsonrpc: "2.0",
          id: 1,
          result: {
            isError: true,
            structuredContent: { errorCode: "invalid_input", message: `unknown action: ${actionId}` },
          },
        });
      }
      return json(200, {
        jsonrpc: "2.0",
        id: 1,
        result: { isError: false, structuredContent: recorded },
      });
    }
    return json(200, {
      jsonrpc: "2.0",
      id: 1,
      result: {
        isError: true,
        structuredContent: { errorCode: "invalid_input", message: `unknown MCP tool: ${name ?? "unknown"}` },
      },
    });
  }

  private details(): Record<string, unknown>[] {
    return recordedServiceDetails.flatMap((item) => {
      const row = asRecord(item);
      return row ? [row] : [];
    });
  }

  private detail(service: string): Record<string, unknown> | null {
    return this.details().find((item) => item.service === service) ?? null;
  }
}

function parseBody(body: BodyInit | null | undefined): Record<string, unknown> {
  if (typeof body !== "string" || body.length === 0) return {};
  const parsed: unknown = JSON.parse(body);
  return asRecord(parsed) ?? {};
}

function ok(data: unknown, meta?: unknown): Response {
  const payload: Record<string, unknown> = { success: true, message: "OK", data };
  if (meta !== undefined) payload.meta = meta;
  return json(200, payload);
}

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}
