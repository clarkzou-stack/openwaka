import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isConnectionAuthorizationFailedError, isConnectionAuthorizationRequiredError } from "eve/connections";

import { openConnectLink } from "../../lib/connect-link";
import { connectAuthKey, connectorSignIn, finishedSignIn, signInInstructions, type ConnectTarget } from "./connector-sign-in";

process.env.CHANNEL_SECRET_KEY ||= "test-channel-secret-key-32chars!!";

const target: ConnectTarget = {
  orgId: "org_1", userId: "user_1", memberId: "member_1", service: "gmail", serviceName: "Gmail", scope: "personal", locale: "zh", callId: "call_1",
};
const env = { BETTER_AUTH_URL: "https://waka.test" };
const connection = { url: "" };

describe("connector sign-in from chat", () => {
  it("keys each service, scope and intent apart", () => {
    assert.match(connectAuthKey(target), /^connector:gmail:personal:new:[0-9a-f]{16}$/);
    assert.match(connectAuthKey({ ...target, scope: "team", connectionId: "c1" }), /^connector:gmail:team:c1:[0-9a-f]{16}$/);
    assert.notEqual(connectAuthKey(target), connectAuthKey({ ...target, callId: "call_2" }));
    // A call ID with characters eve refuses in a key still makes a plain one.
    assert.match(connectAuthKey({ ...target, callId: "toolu/01:a b" }), /^connector:gmail:personal:new:[0-9a-f]{16}$/);
  });

  it("always asks for a sign-in instead of holding a token", async () => {
    const auth = connectorSignIn(target, env);
    await assert.rejects(auth.getToken({ principal: { type: "user", id: "user_1" }, connection }), (error) => isConnectionAuthorizationRequiredError(error));
  });

  it("gives the requester an encrypted link that carries eve's callback", async () => {
    const auth = connectorSignIn(target, env);
    const started = await auth.startAuthorization({ principal: { type: "user", id: "user_1" }, connection, callbackUrl: "https://waka.test/cb/1" });
    const url = new URL(started.challenge.url ?? "");
    assert.equal(url.origin, "https://waka.test");
    assert.ok(!started.challenge.url?.includes("cb/1"));
    const link = openConnectLink(url.pathname.replace("/connect/", ""));
    assert.equal(link?.callbackUrl, "https://waka.test/cb/1");
    assert.equal(link?.memberId, "member_1");
    assert.equal(started.challenge.instructions, signInInstructions(target));
    assert.match(started.challenge.instructions ?? "", /Gmail/);
  });

  it("refuses to start for anyone but the requester", async () => {
    const auth = connectorSignIn(target, env);
    await assert.rejects(
      auth.startAuthorization({ principal: { type: "user", id: "someone_else" }, connection, callbackUrl: "https://waka.test/cb" }),
      (error) => isConnectionAuthorizationFailedError(error),
    );
  });

  it("returns the connected row's ID, or fails the call", async () => {
    const auth = connectorSignIn(target, env);
    const principal = { type: "user" as const, id: "user_1" };
    const done = await auth.completeAuthorization({ principal, connection, callbackUrl: "", resume: undefined, callback: { method: "POST", params: { outcome: "connected", connection: "c1" } } });
    assert.equal(done.token, "c1");
    await assert.rejects(
      auth.completeAuthorization({ principal, connection, callbackUrl: "", resume: undefined, callback: { method: "POST", params: { outcome: "failed", error: "connect_failed" } } }),
      (error) => isConnectionAuthorizationFailedError(error) && (error as { reason?: string }).reason === "connect_failed",
    );
  });

  it("reports a sign-in finished in this call without starting one", async () => {
    const keys: string[] = [];
    // eve hands back the cached token of a finished sign-in, and otherwise asks the provider.
    const nothing = async (provider: Parameters<Parameters<typeof finishedSignIn>[0]>[0], options: { authKey: string }) => {
      keys.push(options.authKey);
      return provider.getToken({ connection, principal: { type: "user", id: "user_1" } } as never);
    };
    assert.equal(await finishedSignIn(nothing, { service: "gmail", scope: "team", callId: "call_1" }), null);
    assert.deepEqual(keys, [connectAuthKey({ service: "gmail", scope: "team", callId: "call_1" })]);
    assert.equal(await finishedSignIn(async () => ({ token: "c1" }), { service: "gmail", scope: "team", callId: "call_1" }), "c1");
  });
});
