import { getMessages } from "next-intl/server";
import type { ChannelId, LandingCopy } from "@/components/landing/copy";
import type { ProductMessages } from "@/components/landing/product-copy";

/**
 * The public pages' copy in the page's language: `Landing`, `Channels` (chat-app names) and `Product` from
 * messages/<locale>.json, which next-intl loads for the `[locale]` root segment (i18n/request.ts). JSON cannot carry the
 * copy types' literal unions (a demo message's `kind`), so lib/landing-copy.test.ts checks that every language has the
 * English structure.
 */
export async function getLandingMessages(): Promise<{ landing: LandingCopy; product: ProductMessages; names: Record<ChannelId, string> }> {
  const { Landing, Channels, Product } = await getMessages();
  return { landing: Landing as unknown as LandingCopy, product: Product as unknown as ProductMessages, names: (Channels as unknown as { names: Record<ChannelId, string> }).names };
}
