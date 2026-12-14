import { isChannel } from "eve/channels";
import { defineTool } from "eve/tools";
import { z } from "zod";

import { workspaceBlobStore } from "../../lib/api/blob-runtime";
import channel from "../channels/whatsapp";
import { sessionIdentity } from "../lib/identity";
import { saveWhatsappAttachment } from "../lib/whatsapp-files";

export default defineTool({
  description: "Save a WhatsApp attachment from its Eve sandbox path to the sender's private inbox. For audio, also transcribe the voice note.",
  inputSchema: z.object({
    path: z.string().min(1).describe("The sandbox path from the attachment label."),
    mediaType: z.string().regex(/^[a-z0-9][a-z0-9.+_-]*\/[a-z0-9][a-z0-9.+_-]*$/i).describe("The media type from the attachment label."),
  }),
  async execute(input, ctx) {
    if (!isChannel(ctx.channel, channel)) throw new Error("This tool needs a WhatsApp attachment.");
    const auth = ctx.session.auth.current;
    const identity = sessionIdentity(auth ? { current: auth } : undefined);
    const blobs = workspaceBlobStore(process.env, identity.orgId);
    return saveWhatsappAttachment({ ...input, identity, blobs, sandbox: await ctx.getSandbox(), signal: ctx.abortSignal });
  },
});
