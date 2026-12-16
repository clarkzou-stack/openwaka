import { createHash } from "node:crypto";
import {
  ConnectionAuthorizationFailedError,
  ConnectionAuthorizationRequiredError,
  defineInteractiveAuthorization,
} from "eve/connections";

import { connectLinkUrl, CONNECT_LINK_TTL_MS, type ChatAppChannel } from "../../lib/connect-link";
import { type Locale } from "../../lib/locale";

/**
 * Connecting a chat app (Telegram personal link or Slack team install) from inside chat.
 * Mirrors connector-sign-in.ts: eve's interactive sign-in renders the button card in Web chat
 * (ChatSignInCard) and Slack (Block Kit button), pauses the turn, and resumes it once the
 * Telegram /start webhook or Slack OAuth callback delivers the one-time callback.
 */

export type ChatAppConnectTarget = {
  orgId: string;
  userId: string;
  memberId: string;
  channel: ChatAppChannel;
  locale: Locale;
  callId: string;
};

const DISPLAY_NAME: Record<ChatAppChannel, string> = {
  telegram: "Telegram",
  slack: "Slack",
};

const SIGN_IN_TEXT: Record<Locale, Record<ChatAppChannel, string>> = {
  zh: {
    telegram: "打开链接，绑定你自己的 Telegram 账号。链接 1 小时内有效，只供你本人使用，请不要转发。在 Telegram 里点 Start 完成后，我会回到这里确认。",
    slack: "打开链接，为团队连接 Slack 工作区。需要用团队管理员身份在浏览器完成授权，链接 1 小时内有效。连上后我会在这里确认。",
  },
  en: {
    telegram: "Open the link to link your own Telegram account. It works for 1 hour and only for you, so don't forward it. After you tap Start in Telegram, I'll confirm right here.",
    slack: "Open the link to connect Slack for the team. You need to approve it in the browser as a team admin. The link works for 1 hour, and I'll confirm here once connected.",
  },
  "pt-BR": {
    telegram: "Abra o link para vincular sua conta do Telegram. Ele vale por 1 hora e só para você, então não o encaminhe. Depois de tocar em Start no Telegram, eu confirmo aqui.",
    slack: "Abra o link para conectar o Slack para a equipe. É preciso aprovar no navegador como administrador da equipe. O link vale por 1 hora e eu confirmo aqui assim que conectar.",
  },
  de: {
    telegram: "Öffnen Sie den Link, um Ihr eigenes Telegram-Konto zu verknüpfen. Er gilt 1 Stunde lang und nur für Sie, leiten Sie ihn also nicht weiter. Sobald Sie in Telegram auf Start getippt haben, bestätige ich das hier.",
    slack: "Öffnen Sie den Link, um Slack für das Team zu verbinden. Sie müssen die Verbindung als Team-Admin im Browser freigeben. Der Link gilt 1 Stunde lang, und ich bestätige es hier, sobald die Verbindung steht.",
  },
};

export function chatAppDisplayName(channel: ChatAppChannel): string {
  return DISPLAY_NAME[channel];
}

export function chatAppSignInInstructions(channel: ChatAppChannel, locale: Locale): string {
  return SIGN_IN_TEXT[locale][channel];
}

export function chatAppAuthKey(target: Pick<ChatAppConnectTarget, "channel" | "callId">): string {
  const call = createHash("sha256").update(target.callId).digest("hex").slice(0, 16);
  return `chat-app:${target.channel}:${call}`;
}

async function completeChatAppSignIn(name: string, params: Record<string, string | undefined>) {
  const { outcome, connection, error } = params;
  if (outcome !== "connected" || !connection) {
    throw new ConnectionAuthorizationFailedError(name, {
      reason: error && /^[a-z_]{1,60}$/.test(error) ? error : "connect_failed",
      retryable: false,
    });
  }
  return { token: connection, expiresAt: Date.now() + 60_000 };
}

export function chatAppSignIn(target: ChatAppConnectTarget, env: Record<string, string | undefined> = process.env) {
  const name = chatAppAuthKey(target);
  const displayName = chatAppDisplayName(target.channel);
  return defineInteractiveAuthorization({
    displayName,
    async getToken() {
      throw new ConnectionAuthorizationRequiredError(name);
    },
    async startAuthorization({ principal, callbackUrl }) {
      if (principal.type !== "user" || principal.id !== target.userId) {
        throw new ConnectionAuthorizationFailedError(name, { reason: "identity_changed", retryable: false });
      }
      const url = connectLinkUrl({
        kind: "channel",
        orgId: target.orgId,
        userId: target.userId,
        memberId: target.memberId,
        service: target.channel,
        scope: target.channel === "slack" ? "team" : "personal",
        callbackUrl,
        expiresAt: Date.now() + CONNECT_LINK_TTL_MS,
      }, env);
      if (!url) throw new ConnectionAuthorizationFailedError(name, { reason: "link_unavailable", retryable: false });
      return {
        challenge: {
          url,
          displayName,
          instructions: chatAppSignInInstructions(target.channel, target.locale),
        },
      };
    },
    completeAuthorization: ({ callback }) => completeChatAppSignIn(name, callback.params),
  });
}

class NoFinishedChatAppSignIn extends Error {}

/**
 * Probe whether this exact tool call already finished its sign-in callback so resumed turns
 * settle eve's sign-in once without starting a second sign-in.
 */
export async function finishedChatAppSignIn(
  getToken: (provider: ReturnType<typeof defineInteractiveAuthorization>, options: { authKey: string }) => Promise<{ token: string }>,
  target: Pick<ChatAppConnectTarget, "channel" | "callId">,
): Promise<string | null> {
  const name = chatAppAuthKey(target);
  const probe = defineInteractiveAuthorization({
    async getToken() {
      throw new NoFinishedChatAppSignIn();
    },
    async startAuthorization() {
      throw new NoFinishedChatAppSignIn();
    },
    completeAuthorization: ({ callback }) => completeChatAppSignIn(name, callback.params),
  });
  try {
    return (await getToken(probe, { authKey: name })).token;
  } catch (error) {
    if (error instanceof NoFinishedChatAppSignIn) return null;
    throw error;
  }
}
