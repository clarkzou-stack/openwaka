import type { BetterAuthPlugin, GenericEndpointContext } from "@better-auth/core";
import type { User } from "better-auth";
import { queueAfterTransactionHook } from "@better-auth/core/context";
import { dubAnalytics } from "@dub/better-auth";
import { Dub } from "dub";
import { ResponseValidationError } from "dub/models/errors";
import { db, tables, type Database } from "@waka/db";
import { and, eq, gt, ne } from "drizzle-orm";

import { isPlaceholderEmail } from "../auth/placeholder-email";
import { applicationUrl } from "../partner-program";
import { DUB_WINDOW_DAYS, validDubClick } from "./dub-click";
import { isPublicMetaPixelRegistration } from "./meta-pixel";

const pending = tables.verification;
const signupKey = (userId: string) => `waka-dub-signup:${userId}`;
const leadKey = (organizationId: string) => `waka-dub-lead:${organizationId}`;

export function createDubClient() {
  const token = process.env.DUB_API_KEY?.trim();
  if (!applicationUrl || !token) return;
  return new Dub({ token, timeoutMs: 2500, retryConfig: { strategy: "none" } });
}

/** The plugin consumes dub_id on user creation. Waka bills teams, so defer the lead until we know its customer ID. */
export function dubPlugin(dubClient: Dub) {
  const plugin: BetterAuthPlugin = dubAnalytics({
    dubClient,
    customLeadTrack: async (user: User, ctx: GenericEndpointContext) => {
      const clickId = ctx.getCookie("dub_id");
      // The plugin also expires the cookie without a Path. Match the landing cookie across OTP and OAuth callbacks.
      ctx.setCookie("dub_id", "", { path: "/", maxAge: 0 });
      if (!validDubClick(clickId) || isPlaceholderEmail(user.email)
        || !isPublicMetaPixelRegistration(ctx.headers ?? ctx.request?.headers)) return;
      const id = signupKey(user.id);
      try {
        await db.insert(pending).values({
          id, identifier: id, value: clickId, expiresAt: new Date(Date.now() + DUB_WINDOW_DAYS * 86_400_000),
        }).onConflictDoNothing();
      } catch {
        console.warn("Dub signup attribution could not be saved");
      }
    },
  });
  // Install only the official signup hook. The optional /dub/link OAuth endpoint is not part of the partner program.
  return { id: plugin.id, init: plugin.init };
}

/** Move the expiring claim with the team transaction. Never send an event for a rolled-back team. */
export async function bindDubTeam(dub: Dub, tx: Database, userId: string, organizationId: string) {
  const [claim] = await tx.delete(pending).where(eq(pending.id, signupKey(userId))).returning();
  if (!claim || claim.expiresAt <= new Date()) return;
  const team = await tx.query.organization.findFirst({
    where: { id: organizationId }, columns: { starterCreditsEligible: true },
  });
  if (!team?.starterCreditsEligible || await tx.$count(tables.member, and(
    eq(tables.member.userId, userId), ne(tables.member.organizationId, organizationId),
  ))) return;
  const id = leadKey(organizationId);
  await tx.insert(pending).values({ id, identifier: id, value: claim.value, createdAt: claim.createdAt, expiresAt: claim.expiresAt });
  await queueAfterTransactionHook(() => deliverDubLead(dub, organizationId));
}

/** Dub deduplicates (customerExternalId, eventName). Keep failures for another attempt before Checkout. */
export async function deliverDubLead(dub: Dub, organizationId: string) {
  const id = leadKey(organizationId);
  try {
    const [claim] = await db.select({ clickId: pending.value, signupAt: pending.createdAt }).from(pending)
      .where(and(eq(pending.id, id), gt(pending.expiresAt, new Date())));
    if (!claim || !validDubClick(claim.clickId)) return;
    try {
      await dub.track.lead({
        clickId: claim.clickId, eventName: "Sign Up", customerExternalId: organizationId, mode: "wait",
        // The original time matters if an emailed reservation also exists.
        metadata: { signupAt: claim.signupAt.toISOString() },
      });
    } catch (error) {
      // Dub returns JSON null for a duplicate. The SDK expects a lead object even for a replay.
      if (!(error instanceof ResponseValidationError && error.statusCode === 200 && error.body.trim() === "null")) throw error;
    }
    await db.delete(pending).where(eq(pending.id, id));
  } catch {
    // Never log the response body, API key or click. Attribution must not prevent signup or payment.
    console.warn("Dub lead delivery failed");
  }
}
