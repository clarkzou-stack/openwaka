import { defineDynamic, defineInstructions, type DynamicContext } from "eve/instructions";

import { LANGUAGE_NAMES } from "../../lib/locale";
import { memberPreferences } from "../lib/member-preferences";
import { memberScope } from "../lib/tool-support";

export async function languageInstruction(ctx: DynamicContext) {
  const scope = memberScope(ctx.session.auth);
  if (!scope) return null;
  const { replyLanguage } = await memberPreferences(ctx, scope);
  const language = LANGUAGE_NAMES[replyLanguage];
  const scheduled = ctx.session.auth.current?.attributes.scheduledOccurrenceId;
  return defineInstructions({ content: scheduled ? `Write in ${language}.` :
    `If the user's latest message has no clear language (only a file, image, link, number or emoji), reply in ${language}.` });
}

export default defineDynamic(languageInstruction);
