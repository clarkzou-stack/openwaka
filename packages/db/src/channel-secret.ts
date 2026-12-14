import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import { databaseSecret } from "./deployment-secret";

/** Explicit keys take precedence over the deployment-derived encryption key. */
function channelSecretKey(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const raw = env.CHANNEL_SECRET_KEY?.trim() || env.BETTER_AUTH_SECRET?.trim() || databaseSecret("channel-secret", env) || "";
  if (raw.length < 16) return null;
  return createHash("sha256").update(raw).digest();
}

export function sealChannelSecret(plaintext: string, env: NodeJS.ProcessEnv = process.env): string {
  const key = channelSecretKey(env);
  if (!key) throw new Error("channel_secret_missing");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${Buffer.concat([iv, tag, encrypted]).toString("base64url")}`;
}

export function openChannelSecret(sealed: string, env: NodeJS.ProcessEnv = process.env): string {
  const key = channelSecretKey(env);
  if (!key) throw new Error("channel_secret_missing");
  if (!sealed.startsWith("v1:")) throw new Error("channel_secret_invalid");
  const packed = sealed.slice(3);
  // Early secrets were v1:iv:tag:ciphertext, three segments. New writes are always a single v1 blob.
  if (packed.includes(":")) {
    const [ivPart, tagPart, dataPart] = packed.split(":");
    if (!ivPart || !tagPart || !dataPart || packed.split(":").length !== 3) {
      throw new Error("channel_secret_invalid");
    }
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
  }
  const buf = Buffer.from(packed, "base64url");
  if (buf.length < 12 + 16) throw new Error("channel_secret_invalid");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const encrypted = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
