import { startChatConnect, startChatConnectDirect } from "@/lib/api/chat-connect";

export const dynamic = "force-dynamic";

/** Starts the sign-in a chat link asked for, from the button on the link's page. */
export async function POST(request: Request) {
  return startChatConnect(request);
}

/**
 * The link's page sends the person the link is for here when they are signed in, to skip the page. Without that
 * session (a link preview, a forwarded link) it starts nothing and goes back to the page.
 */
export async function GET(request: Request) {
  return startChatConnectDirect(request);
}
