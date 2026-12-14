import { initBotId } from "botid/client/core";

import { BOT_PROTECTED_REQUESTS } from "./lib/auth/bot-protection";
import { analyticsClient } from "./lib/analytics/client";

// Vercel BotID attaches the browser challenge result to sign-in code requests. Better Auth's captcha plugin verifies it (lib/auth/auth.ts).
// Load the challenge script on the first such request. BotID skips the script under next dev.
if (!document.documentElement.dataset.publicDocs) {
  initBotId({ protect: BOT_PROTECTED_REQUESTS });
  void analyticsClient();
}
