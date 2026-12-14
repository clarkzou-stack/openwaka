import { defineDynamic, defineInstructions } from "eve/instructions";

import { chatAudience, teamAudience } from "../lib/chat-audience";

export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current;
  if (auth?.authenticator !== "waka-slack" || auth.attributes.scheduledOccurrenceId ||
      teamAudience((await chatAudience(ctx.session.auth, ctx.turn)).audience)) return null;
  return defineInstructions({ content: [
    "This Slack room has external or unverified listeners. Skip acknowledgments like 'On it' and all progress messages.",
    "Write one final reply ready for the original thread. Waka sends it and any files to the requester privately for review before posting. Do not claim they have been posted or ask for approval in the draft.",
    "For a long report, create a new Doc with publish_doc and include its link, or generate and check a PDF in the temporary workspace and use send_file. Keep the reply short. Send raw Markdown (.md) only if requested.",
    "The requester reviews links and files in a DM. Approval makes each new Doc public to anyone with the link and posts the reply and files to the thread. Until then the Docs are team-only. Existing team Docs and workspace search are unavailable here (export_doc_pdf and search_files).",
  ].join("\n") });
});
