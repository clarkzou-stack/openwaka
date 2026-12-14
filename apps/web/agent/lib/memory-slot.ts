import { defaultNamespace, defineMemory, type MemoryNamespaceContext, type MemoryRecallMessage, type MemoryTurnStartedContext } from "eve/memory";
import { fileMemory } from "eve/memory/file";
import { toolOutput } from "eve/tools";

import { memoryGrant, type MemorySlot } from "./memory-scope";
import { workspaceBlobStore } from "../../lib/api/blob-runtime";
import { memberScope } from "./tool-support";
import { memoryBackend } from "./memory-store";

// Eve dev runs rebuilt code under different snapshot paths. The logical app stays the same.
export function conversationNamespace(context: MemoryNamespaceContext) {
  return defaultNamespace({ ...context, appRoot: "openwaka" });
}

/** More recall messages after the slot's own entries, for the same authorized scope. */
type ExtraRecall = (ctx: MemoryTurnStartedContext) => Promise<MemoryRecallMessage[]>;

export function conversationMemory(slot: MemorySlot, description: string, extraRecall?: ExtraRecall) {
  const provider = fileMemory({ backend: memoryBackend(undefined, undefined, slot) });
  const recall = !extraRecall ? provider.recall : {
    async "turn.started"(ctx: MemoryTurnStartedContext) {
      const own = await provider.recall["turn.started"](ctx);
      const messages = [...(own?.messages ?? []), ...await extraRecall(ctx)];
      return messages.length ? { messages } : null;
    },
  };
  return defineMemory({
    description,
    namespace: conversationNamespace,
    scope: async ({ session, abortSignal }) => (await memoryGrant(slot, session.auth, abortSignal))?.scope ?? null,
    provider: {
      recall,
      async tools(ctx) {
        const expected = JSON.stringify(ctx.memory.scope.value);
        const allowed = async (fresh: boolean) => {
          const grant = await memoryGrant(slot, ctx.session.auth, ctx.abortSignal, fresh);
          return grant?.writable && JSON.stringify(grant.scope) === expected;
        };
        if (!await allowed(false)) return null;
        const authorize = async () => {
          if (!await allowed(true)) throw new Error("Your permission to change this memory has expired.");
        };
        const orgId = memberScope(ctx.session.auth)?.orgId;
        const guarded = memoryBackend(() => workspaceBlobStore(process.env, orgId).objects(), authorize, slot);
        const tools = await provider.tools!(ctx);
        for (const [name, tool] of Object.entries(tools ?? {})) {
          tool.execute = async (input, options) => {
            let written = false;
            const native = fileMemory({ backend: {
              read: guarded.read,
              async write(request) {
                const result = await guarded.write(request);
                written = true;
                return result;
              },
            } });
            const nativeTools = await native.tools!(ctx);
            try {
              return await nativeTools![name]!.execute(input, options);
            } finally {
              // Duplicate saves and missing indices finish without a write. Check access
              // before returning their receipt (or a document error) to the caller.
              if (!written) await authorize();
            }
          };
          tool.toModelOutput = () => toolOutput.json({ success: true });
        }
        return tools;
      },
    },
  });
}
