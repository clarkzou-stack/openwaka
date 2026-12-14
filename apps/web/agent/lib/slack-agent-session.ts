import { callSlackApi, type SlackApiResponse, type SlackFetch } from "eve/channels/slack";

import { fetchSlack } from "./slack-webhook";

type SlackAgentSessionStatus = "active" | "processing" | "suspended" | "closed";

type SlackAgentSessionAuth = {
  attributes?: Record<string, unknown>;
} | null | undefined;

export type SlackAgentSessionState = {
  channelId?: string;
  threadTs?: string;
  triggeringUserId?: string;
  wakaTypedText?: string;
  wakaIsDm?: boolean;
  wakaAgentSessionActive?: boolean;
  wakaAgentSessionTitled?: boolean;
};

type SlackAgentSessionStoppedEvent = {
  channelId: string;
  threadTs: string;
  userId: string;
};

type SlackApiRequest = (operation: string, body: Record<string, unknown>) => Promise<SlackApiResponse>;

const MAX_AGENT_SESSION_TITLE_CHARS = 80;

function isScheduledSlackTurn(auth: SlackAgentSessionAuth): boolean {
  return typeof auth?.attributes?.scheduledSegmentId === "string";
}

function isTrackedSlackAgentTurn(auth: SlackAgentSessionAuth): boolean {
  return !isScheduledSlackTurn(auth) && auth?.attributes?.slackFollow !== "true";
}

type RawStoppedEvent = {
  type?: unknown;
  channel?: unknown;
  thread_ts?: unknown;
  user?: unknown;
};

/** Parse a signed Slack `agent_session_stopped` event for a thread-based agent session. */
export function parseAgentSessionStoppedEvent(payload: unknown): SlackAgentSessionStoppedEvent | null {
  const envelope = payload as { type?: unknown; event?: RawStoppedEvent } | null;
  if (envelope?.type !== "event_callback") return null;
  const event = envelope.event;
  if (event?.type !== "agent_session_stopped") return null;
  if (
    typeof event.channel !== "string" || !event.channel ||
    typeof event.thread_ts !== "string" || !event.thread_ts ||
    typeof event.user !== "string" || !event.user
  ) {
    return null;
  }
  return { channelId: event.channel, threadTs: event.thread_ts, userId: event.user };
}

/** Derive a concise title for a new Slack agent session from the opening user message. */
export function formatAgentSessionTitle(text: string | undefined): string | undefined {
  if (typeof text !== "string") return undefined;
  // Slack rejects pipe/vertical-bar separators in agents.sessions.rename with invalid_name.
  const normalized = text.replace(/[|｜¦]+/gu, " ").replace(/\s+/gu, " ").trim();
  if (!normalized) return undefined;
  const chars = Array.from(normalized);
  if (chars.length <= MAX_AGENT_SESSION_TITLE_CHARS) return normalized;
  return `${chars.slice(0, MAX_AGENT_SESSION_TITLE_CHARS - 1).join("").trimEnd()}…`;
}

function buildStatusBody(input: {
  channelId: string;
  threadTs: string;
  status: SlackAgentSessionStatus;
  initiatorUserId?: string | null;
  title?: string;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    channel_id: input.channelId,
    thread_ts: input.threadTs,
    status: input.status,
  };
  if (input.status === "processing") {
    if (typeof input.initiatorUserId === "string" && input.initiatorUserId) {
      body.initiator_user_id = input.initiatorUserId;
    }
    if (typeof input.title === "string" && input.title) {
      body.title = input.title;
    }
  }
  return body;
}

function reportStatusResponse(
  response: SlackApiResponse & { warning?: unknown },
  channelId: string,
  status: SlackAgentSessionStatus,
): boolean {
  if (response.ok !== true) {
    console.warn("Slack agents.sessions.setStatus returned not-ok", {
      channelId,
      status,
      error: response.error,
    });
    return false;
  }
  if (typeof response.warning === "string" && response.warning.includes("missing_agent_session_stopped_event_subscription")) {
    console.warn("Slack agents.sessions.setStatus warning: subscribe to agent_session_stopped for native stop button", {
      channelId,
      warning: response.warning,
    });
  }
  return true;
}

/**
 * Best-effort update of a thread-based Slack agent session lifecycle status (`agents.sessions.setStatus`).
 * Never throws: workspaces or apps without Agent mode log a warning and continue normal messaging.
 */
export async function setSlackAgentSessionStatus(input: {
  request: (operation: string, body: Record<string, unknown>) => Promise<SlackApiResponse>;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
  status: SlackAgentSessionStatus;
  initiatorUserId?: string | null;
  title?: string;
}): Promise<boolean> {
  if (!input.channelId || !input.threadTs) return false;
  const body = buildStatusBody({
    channelId: input.channelId,
    threadTs: input.threadTs,
    status: input.status,
    initiatorUserId: input.initiatorUserId,
    title: input.title,
  });
  try {
    const response = await input.request("agents.sessions.setStatus", body);
    return reportStatusResponse(response as SlackApiResponse & { warning?: unknown }, input.channelId, input.status);
  } catch (error) {
    console.warn("Slack agents.sessions.setStatus failed", {
      channelId: input.channelId,
      status: input.status,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Best-effort `agents.sessions.setStatus` call when only a bot token is in hand
 * (e.g., webhook `agent_session_stopped` or sign-in `interaction.opened`).
 */
export async function setSlackAgentSessionStatusWithToken(input: {
  botToken: string;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
  status: SlackAgentSessionStatus;
  initiatorUserId?: string | null;
  title?: string;
  fetchFn?: SlackFetch;
}): Promise<boolean> {
  if (!input.botToken || !input.channelId || !input.threadTs) return false;
  return setSlackAgentSessionStatus({
    request: (operation, body) => callSlackApi({
      api: { fetch: input.fetchFn ?? fetchSlack },
      botToken: input.botToken,
      operation,
      body,
    }),
    channelId: input.channelId,
    threadTs: input.threadTs,
    status: input.status,
    initiatorUserId: input.initiatorUserId,
    title: input.title,
  });
}

/**
 * Best-effort rename of a thread-based Slack agent session (`agents.sessions.rename`).
 * Used for the opening DM turn because Eve's default `received` hook calls
 * `assistant.threads.setStatus` before `turn.started`, which can auto-create the session
 * before `agents.sessions.setStatus` runs.
 */
async function renameSlackAgentSession(input: {
  request: SlackApiRequest;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
  title: string | undefined;
}): Promise<boolean> {
  if (!input.channelId || !input.threadTs || !input.title) return false;
  try {
    const response = await input.request("agents.sessions.rename", {
      channel_id: input.channelId,
      thread_ts: input.threadTs,
      title: input.title,
    });
    if (response.ok !== true) {
      if (response.error === "invalid_name") {
        console.debug("Slack agents.sessions.rename skipped invalid_name; keeping Slack auto-title", {
          channelId: input.channelId,
        });
      } else {
        console.warn("Slack agents.sessions.rename returned not-ok", {
          channelId: input.channelId,
          error: response.error,
        });
      }
      return false;
    }
    return true;
  } catch (error) {
    console.warn("Slack agents.sessions.rename failed", {
      channelId: input.channelId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/** Mark an interactive (non-scheduled, non-follow) Slack turn as `processing` in Slack's Agent session UI. */
export async function startSlackAgentSessionTurn(input: {
  auth: SlackAgentSessionAuth;
  state: SlackAgentSessionState;
  request: SlackApiRequest;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
}): Promise<boolean> {
  if (!isTrackedSlackAgentTurn(input.auth)) return false;
  const slackUserId = typeof input.auth?.attributes?.slackUserId === "string"
    ? input.auth.attributes.slackUserId
    : input.state.triggeringUserId;
  const isDm = input.state.wakaIsDm === true || Boolean(input.channelId?.startsWith("D"));
  const title = !input.state.wakaAgentSessionTitled && isDm
    ? formatAgentSessionTitle(input.state.wakaTypedText)
    : undefined;
  if (title) input.state.wakaAgentSessionTitled = true;
  input.state.wakaAgentSessionActive = true;
  const ok = await setSlackAgentSessionStatus({
    request: input.request,
    channelId: input.channelId,
    threadTs: input.threadTs,
    status: "processing",
    initiatorUserId: slackUserId,
    title,
  });
  if (ok && title) {
    await renameSlackAgentSession({
      request: input.request,
      channelId: input.channelId,
      threadTs: input.threadTs,
      title,
    });
  }
  return ok;
}

/** Mark a Slack agent session as `suspended` while the turn is parked waiting for user input. */
export async function suspendSlackAgentSession(input: {
  auth: SlackAgentSessionAuth;
  state: SlackAgentSessionState;
  request: SlackApiRequest;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
}): Promise<boolean> {
  if (isScheduledSlackTurn(input.auth)) return false;
  input.state.wakaAgentSessionActive = true;
  return setSlackAgentSessionStatus({
    request: input.request,
    channelId: input.channelId,
    threadTs: input.threadTs,
    status: "suspended",
  });
}

/** Transition a suspended Slack agent session back to `processing` once user input or sign-in settles. */
export async function resumeSlackAgentSession(input: {
  auth: SlackAgentSessionAuth;
  state: SlackAgentSessionState;
  request: SlackApiRequest;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
  requireActive?: boolean;
}): Promise<boolean> {
  if (isScheduledSlackTurn(input.auth)) return false;
  if (input.requireActive && !input.state.wakaAgentSessionActive) return false;
  input.state.wakaAgentSessionActive = true;
  return setSlackAgentSessionStatus({
    request: input.request,
    channelId: input.channelId,
    threadTs: input.threadTs,
    status: "processing",
  });
}

/** Reset an active Slack agent session back to `active` when a turn settles or the session ends. */
export async function finishSlackAgentSessionTurn(input: {
  state: SlackAgentSessionState;
  request: SlackApiRequest;
  channelId: string | null | undefined;
  threadTs: string | null | undefined;
}): Promise<boolean> {
  if (!input.state.wakaAgentSessionActive) return false;
  input.state.wakaAgentSessionActive = false;
  return setSlackAgentSessionStatus({
    request: input.request,
    channelId: input.channelId,
    threadTs: input.threadTs,
    status: "active",
  });
}
