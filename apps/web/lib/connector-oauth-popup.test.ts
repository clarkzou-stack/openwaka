import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  OAUTH_POPUP_MESSAGE,
  callbackDisposition,
  oauthCallbackMessage,
  readOauthPopupMessage,
  receiveOauthPopupMessage,
} from "./connector-oauth-popup";

const ORIGIN = "http://localhost:3010";

describe("connector oauth popup", () => {
  it("posts only a returned status and drops the callback query", () => {
    assert.deepEqual(oauthCallbackMessage(), { type: OAUTH_POPUP_MESSAGE, status: "returned" });
    assert.equal("requestId" in oauthCallbackMessage(), false);
    assert.equal("code" in oauthCallbackMessage(), false);
  });

  it("rejects another origin and any payload that is not a returned status", () => {
    const ok = { type: OAUTH_POPUP_MESSAGE, status: "returned" as const };
    assert.deepEqual(readOauthPopupMessage(ok, ORIGIN, ORIGIN), ok);
    assert.equal(readOauthPopupMessage(ok, "https://evil.example", ORIGIN), null);
    assert.equal(readOauthPopupMessage({ ...ok, code: "secret" }, ORIGIN, ORIGIN), null);
    assert.equal(readOauthPopupMessage({ type: OAUTH_POPUP_MESSAGE, requestId: "req_1" }, ORIGIN, ORIGIN), null);
  });

  it("ignores a foreign same-origin window and completes only for the active popup", () => {
    const popup = { name: "oauth-popup" };
    const foreign = { name: "same-origin-iframe" };
    const payload = { type: OAUTH_POPUP_MESSAGE, status: "returned" as const };
    let completed = 0;
    const onMessage = (event: { source: object; data: unknown; origin: string }) => {
      if (!receiveOauthPopupMessage(event, popup, ORIGIN)) return;
      completed += 1;
    };
    onMessage({ source: foreign, data: payload, origin: ORIGIN });
    assert.equal(completed, 0);
    onMessage({ source: popup, data: payload, origin: ORIGIN });
    assert.equal(completed, 1);
    onMessage({ source: popup, data: { type: OAUTH_POPUP_MESSAGE, requestId: "req_1" }, origin: ORIGIN });
    assert.equal(completed, 1);
  });

  it("posts back when a popup opened this page, and otherwise returns to the connector", () => {
    assert.equal(callbackDisposition(true), "post-and-close");
    assert.equal(callbackDisposition(false), "go-connector");
  });
});
