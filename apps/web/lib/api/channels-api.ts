import { db, whatsappBindingView, readWhatsappSettings } from "@waka/db";

import type { ChannelView } from "@/lib/channel-view";

import type { OrgActor } from "./org-context";

/** The caller's channels in this organization: WhatsApp, listed only when the deployment has a WhatsApp number. Linking is per member. */
export async function listChannelsForOrg(actor: OrgActor) {
  const member = await db.query.member.findFirst({ where: { organizationId: actor.organizationId, userId: actor.userId }, columns: { id: true } }).then((row) => row ?? null);
  const channels: ChannelView[] = [];
  const whatsappNumber = readWhatsappSettings()?.displayNumber;
  if (member && whatsappNumber) {
    const binding = await whatsappBindingView(member.id, whatsappNumber);
    channels.push({
      platform: "whatsapp",
      phase: binding.linked ? "connected" : "not_bound",
      live: binding.linked,
      canDeliver: binding.linked,
      canManage: true,
      since: binding.linkedAt?.toISOString() ?? null,
      displayName: "WhatsApp",
      openUrl: binding.linked && binding.aiChatAvailable !== false ? `https://wa.me/${whatsappNumber}` : null,
    });
  }
  return { channels };
}
