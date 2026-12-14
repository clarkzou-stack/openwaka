import { finishChatConnect } from "@/lib/api/chat-connect";

export const dynamic = "force-dynamic";

/** Where a sign-in started from a chat link returns: settles it, resumes the chat, and shows the result page. */
export async function GET(request: Request) {
  return finishChatConnect(request);
}
