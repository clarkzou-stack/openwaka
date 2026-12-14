import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { awsCredentialsProvider } from "@vercel/oidc-aws-credentials-provider";

import type { BlobHead, BlobStore } from "./blob-store";
import { S3ObjectStore, type ObjectStore } from "./object-store";
import { readS3IntegrationEnv } from "./s3-env";

/** The part of the AWS client the store uses. Tests pass a fake. */
export type S3BlobClient = Pick<S3Client, "send">;

export type S3BlobConfig = {
  bucket: string;
  region: string;
  roleArn?: string;
  /** S3-compatible services (R2, MinIO). Empty for AWS. */
  endpoint?: string;
  /** Bucket in the path instead of the host name. MinIO needs it. */
  forcePathStyle: boolean;
};

/** Returns null when the workspace has no bucket. The WAKA connection authenticates with Vercel OIDC. */
export function readS3BlobConfig(env: NodeJS.ProcessEnv): S3BlobConfig | null {
  const { WAKA_S3_BUCKET_NAME: bucket, WAKA_AWS_REGION: awsRegion, WAKA_AWS_ROLE_ARN: roleArn } = readS3IntegrationEnv(env);
  if (!bucket) return null;
  const endpoint = env.WAKA_S3_ENDPOINT?.trim() || undefined;
  // AWS needs a real region. S3-compatible services accept any; R2 documents "auto".
  const region = awsRegion || (endpoint ? "auto" : "");
  if (!region) throw new Error("s3_region_missing: set WAKA_AWS_REGION for the workspace bucket.");
  if (env.WAKA_S3_BUCKET_NAME?.trim() && !roleArn) {
    throw new Error("The WAKA bucket requires the AWS S3 integration. Set WAKA_AWS_ROLE_ARN.");
  }
  return { bucket, region, roleArn, endpoint, forcePathStyle: env.WAKA_S3_FORCE_PATH_STYLE === "1" };
}

/** Explicit credentials for a client. `id` distinguishes providers in the client cache. */
type S3BlobCredentials = { id: string; provider: NonNullable<S3ClientConfig["credentials"]> };

const clients = new Map<string, S3Client>();

/**
 * Private objects in one S3 bucket, under the same keys the other stores use.
 * `put` overwrites. `get` and `head` return null for a missing key. `delete` is silent on a missing key.
 */
export class S3BlobStore implements BlobStore {
  constructor(
    private readonly bucket: string,
    private readonly client: S3BlobClient,
  ) {}

  /** One client per configuration in a process: the web asks for a store on every request, and a client holds the connections. */
  static fromConfig(config: S3BlobConfig, credentials?: S3BlobCredentials): S3BlobStore {
    const cacheKey = JSON.stringify([config.region, config.endpoint, config.forcePathStyle, config.roleArn, credentials?.id]);
    let client = clients.get(cacheKey);
    if (!client) {
      client = new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: config.forcePathStyle,
        // Other integrations can inject AWS_ENDPOINT_URL_S3 and static keys into this process.
        ignoreConfiguredEndpointUrls: Boolean(config.roleArn),
        credentials: credentials?.provider ?? (config.roleArn
          ? awsCredentialsProvider({ roleArn: config.roleArn, clientConfig: { region: config.region } })
          : undefined),
      });
      clients.set(cacheKey, client);
    }
    return new S3BlobStore(config.bucket, client);
  }

  /** The same bucket and client, addressed by path. */
  objects(): ObjectStore {
    return new S3ObjectStore(this.bucket, this.client);
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: bytes, ContentType: "application/octet-stream" }),
    );
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return result.Body ? await result.Body.transformToByteArray() : null;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async head(key: string): Promise<BlobHead | null> {
    try {
      const result = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { byteSize: result.ContentLength ?? 0 };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    // S3 answers 204 whether or not the key existed.
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

/** GET reports a missing key as NoSuchKey; HEAD has no body, so it is NotFound with status 404. */
function isMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const row = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return row.name === "NoSuchKey" || row.name === "NotFound" || row.$metadata?.httpStatusCode === 404;
}
