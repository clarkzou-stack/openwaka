import { db } from "@waka/db";
import type { z } from "zod";

import { reminderChannelName, sessionIdentity } from "./identity";
import { verifySlackScheduledRun } from "./slack-auth";
import { currentTelegramLink, verifyTelegramScheduledRun } from "./telegram-auth";
import { verifyWebScheduledRun } from "./web-scheduled";
import { MEMBER_AUTHENTICATORS, verifyScheduledRun } from "./whatsapp-auth";

export type MemberAuth = {
  current?: {
    principalType: string;
    principalId: string;
    authenticator: string;
    attributes: Record<string, unknown>;
  } | null;
};

export function memberScope(auth: MemberAuth) {
  const principal = auth.current;
  if (!principal || !(MEMBER_AUTHENTICATORS as readonly string[]).includes(principal.authenticator) || typeof principal.attributes.orgId !== "string" || !principal.attributes.orgId) return null;
  const scope = sessionIdentity({ current: principal });
  if (principal.principalType === "user" && scope.userId === principal.principalId) return scope;
  return principal.principalType === "service" && principal.attributes.scheduledOccurrenceId && scope.userId === null && scope.memberId === null ? scope : null;
}

export async function requireMember(auth: MemberAuth) {
  const scope = memberScope(auth);
  if (!scope) throw new Error("A current workspace identity is required.");
  const attrs = auth.current?.attributes;
  if (attrs?.scheduledOccurrenceId) {
    if (typeof attrs.threadId !== "string" || typeof attrs.scheduledSegmentId !== "string") {
      throw new Error("This scheduled run has no verified recipient.");
    }
    if (auth.current?.authenticator === "waka-slack") {
      await verifySlackScheduledRun(scope, attrs.scheduledSegmentId, attrs.threadId,
        typeof attrs.slackTeamId === "string" ? attrs.slackTeamId : null);
      return scope;
    }
    if (auth.current?.authenticator === "waka-web") {
      await verifyWebScheduledRun(scope, attrs.scheduledSegmentId, attrs.threadId);
      return scope;
    }
    if (auth.current?.authenticator === "waka-telegram") {
      if (typeof attrs.telegramUserId !== "string" ||
          !await verifyTelegramScheduledRun(auth.current, attrs.telegramUserId, attrs.scheduledSegmentId)) {
        throw new Error("This scheduled run has no verified Telegram recipient.");
      }
      return scope;
    }
    if (typeof attrs.waUserId !== "string") {
      throw new Error("This scheduled run has no verified WhatsApp recipient.");
    }
    await verifyScheduledRun(scope, attrs.scheduledSegmentId, attrs.waUserId, attrs.threadId);
  } else {
    const member = scope.userId && await db.query.member.findFirst({ where: { organizationId: scope.orgId, userId: scope.userId }, columns: { id: true } }).then((row) => row ?? null);
    if (!member || member.id !== scope.memberId) throw new Error("A current workspace member is required.");
    if (auth.current?.authenticator === "waka-telegram" &&
        (typeof attrs?.telegramUserId !== "string" || !await currentTelegramLink(auth.current, attrs.telegramUserId))) {
      throw new Error("Your Telegram account is no longer linked.");
    }
  }
  return scope;
}

export function needsUserApproval(auth: MemberAuth) {
  if (auth.current?.attributes.scheduledOccurrenceId) {
    const channel = reminderChannelName(auth.current.authenticator);
    return { type: "denied" as const, reason: `This action needs approval. Ask the person to request it in their ${channel} chat.` };
  }
  return "user-approval" as const;
}

export function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function parseToolInput<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error("Invalid tool arguments. Check the input schema.");
  return result.data;
}

export const CALL_FAILED = "This call failed. Tell the user it could not be checked. Treat only a successful empty response as no results.";
export const WRITE_UNKNOWN = "The outcome is unknown and may already have taken effect. Check the result before retrying.";
