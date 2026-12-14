/** Stop reading an import at the byte limit, including requests without a Content-Length header. */
export class SkillImportTooLarge extends Error {}

export async function readImportBytes(body: ReadableStream<Uint8Array>, limit: number) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, total);
      total += value.byteLength;
      if (total > limit) throw new SkillImportTooLarge("The import exceeds the size limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
}
