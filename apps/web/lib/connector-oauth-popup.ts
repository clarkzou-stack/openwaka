/** Tell the opener only that the popup returned. Keep the query string private. */
export const OAUTH_POPUP_MESSAGE = "waka-connector-oauth";
export const OAUTH_RETURN_KEY = "waka-connector-oauth-return";

export type OauthPopupMessage = {
  type: typeof OAUTH_POPUP_MESSAGE;
  status: "returned";
};

/** The server already recorded this request. The callback carries no request ID. */
export function oauthCallbackMessage(): OauthPopupMessage {
  return { type: OAUTH_POPUP_MESSAGE, status: "returned" };
}

/** Accept only same-origin messages containing exactly type and status. */
export function readOauthPopupMessage(data: unknown, origin: string, expectedOrigin: string): OauthPopupMessage | null {
  if (!expectedOrigin || origin !== expectedOrigin) return null;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  if (row.type !== OAUTH_POPUP_MESSAGE) return null;
  const keys = Object.keys(row).sort();
  if (keys.length === 2 && keys[0] === "status" && keys[1] === "type" && row.status === "returned") {
    return { type: OAUTH_POPUP_MESSAGE, status: "returned" };
  }
  return null;
}

/**
 * Confirm the message came from this popup. Other windows, even on the same origin, cannot complete it.
 * On a mismatch, leave the popup, pending state and page untouched.
 */
export function receiveOauthPopupMessage(
  event: { source: unknown; data: unknown; origin: string },
  popup: object,
  expectedOrigin: string,
): OauthPopupMessage | null {
  if (event.source !== popup) return null;
  return readOauthPopupMessage(event.data, event.origin, expectedOrigin);
}

/** Notify the opener and close the popup. Full-page callbacks have no opener and return to the connector page for confirmation. */
export function callbackDisposition(hasOpener: boolean): "post-and-close" | "go-connector" {
  return hasOpener ? "post-and-close" : "go-connector";
}
