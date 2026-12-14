import { defineDynamic, defineTool } from "eve/tools";
import { webFetch } from "eve/tools/web_fetch";

import { externalOutput, summarizeResult, type OutputSession } from "../lib/external-output";

export function webFetchTool(session: OutputSession) {
  return defineTool({
    ...webFetch,
    toModelOutput: externalOutput({
      session, folder: "web_fetch", inline: webFetch.toModelOutput,
      metadata: ({ truncated }) => ({ sourceTruncated: truncated }),
      summarize: ({ content }) => summarizeResult(content),
    }),
  });
}

export default defineDynamic(({ session }) => webFetchTool(session));
