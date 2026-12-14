import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";

import { S3Client } from "@aws-sdk/client-s3";

import { clearObjectCache } from "@waka/db/testing";
import { ObjectFileSystem, fileScopePrefix } from "./fs/object-fs.ts";
import { S3BlobStore, readS3BlobConfig, type S3BlobClient } from "./s3-blob-store.ts";

function failing(error: unknown): S3BlobClient {
  return { send: async () => { throw error; } } as unknown as S3BlobClient;
}

describe("readS3BlobConfig", () => {
  it("uses the complete legacy connection when WAKA variables are empty", () => {
    const roleArn = "arn:aws:iam::123456789012:role/legacy";
    const integration = { S3_BUCKET_NAME: "vercel-bucket", AWS_REGION: "us-east-1", AWS_ROLE_ARN: roleArn,
      WAKA_S3_BUCKET_NAME: "", WAKA_AWS_REGION: " ", WAKA_AWS_ROLE_ARN: "" };
    assert.deepEqual(readS3BlobConfig(integration), {
      bucket: "vercel-bucket", region: "us-east-1", roleArn, endpoint: undefined, forcePathStyle: false,
    });
  });

  it("is off without a bucket", () => {
    assert.equal(readS3BlobConfig({}), null);
    assert.equal(readS3BlobConfig({ S3_BUCKET_NAME: "  ", AWS_REGION: "ap-east-1" }), null);
  });

  it("takes the region from AWS_REGION", () => {
    assert.deepEqual(readS3BlobConfig({ S3_BUCKET_NAME: "waka", AWS_REGION: "ap-east-1" }), {
      bucket: "waka",
      region: "ap-east-1",
      roleArn: undefined,
      endpoint: undefined,
      forcePathStyle: false,
    });
    assert.equal(readS3BlobConfig({ S3_BUCKET_NAME: "waka", AWS_REGION: "us-east-1" })?.region, "us-east-1");
  });

  it("refuses AWS without a region, and defaults to auto for an S3-compatible endpoint", () => {
    assert.throws(() => readS3BlobConfig({ S3_BUCKET_NAME: "waka" }), /s3_region_missing/);
    assert.deepEqual(readS3BlobConfig({ S3_BUCKET_NAME: "waka", WAKA_S3_ENDPOINT: "http://127.0.0.1:9000", WAKA_S3_FORCE_PATH_STYLE: "1" }), {
      bucket: "waka",
      region: "auto",
      roleArn: undefined,
      endpoint: "http://127.0.0.1:9000",
      forcePathStyle: true,
    });
  });
});

describe("S3BlobStore", () => {
  it("returns null when get and head see a missing key", async () => {
    const noSuchKey = Object.assign(new Error("The specified key does not exist."), { name: "NoSuchKey" });
    assert.equal(await new S3BlobStore("waka", failing(noSuchKey)).get("missing"), null);
    // HEAD has no body, so the SDK reports it without a code.
    const notFound = Object.assign(new Error("UnknownError"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });
    assert.equal(await new S3BlobStore("waka", failing(notFound)).head("missing"), null);
  });

  it("rethrows other failures", async () => {
    const denied = Object.assign(new Error("Access Denied"), { name: "AccessDenied", $metadata: { httpStatusCode: 403 } });
    const store = new S3BlobStore("waka", failing(denied));
    await assert.rejects(store.get("key"), /Access Denied/);
    await assert.rejects(store.head("key"), /Access Denied/);
    await assert.rejects(store.put("key", new Uint8Array([1])), /Access Denied/);
    await assert.rejects(store.delete("key"), /Access Denied/);
  });

  it("round-trips bytes through the AWS client against an S3-shaped HTTP server", async () => {
    const objects = new Map<string, Buffer>();
    // Path-style object requests only: /<bucket>/<key>. Errors are shaped as S3 sends them.
    const server = createServer(async (req, res) => {
      const key = decodeURIComponent(new URL(req.url ?? "/", "http://s3").pathname.replace(/^\/waka\//, ""));
      if (req.method === "PUT") {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        objects.set(key, Buffer.concat(chunks));
        res.writeHead(200, { etag: '"fake"' });
        return res.end();
      }
      if (req.method === "DELETE") {
        objects.delete(key);
        res.writeHead(204);
        return res.end();
      }
      const found = objects.get(key);
      if (!found) {
        res.writeHead(404, { "content-type": "application/xml" });
        return res.end(req.method === "HEAD" ? undefined : `<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message></Error>`);
      }
      res.writeHead(200, { "content-length": String(found.byteLength), "content-type": "application/octet-stream" });
      res.end(req.method === "HEAD" ? undefined : found);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const store = new S3BlobStore(
      "waka",
      new S3Client({
        region: "auto",
        endpoint: `http://127.0.0.1:${port}`,
        forcePathStyle: true,
        credentials: { accessKeyId: "test", secretAccessKey: "test" },
      }),
    );
    try {
      const key = "org/session/chat/blobs/abc def";
      const bytes = randomBytes(70_000);
      assert.equal(await store.get(key), null);
      assert.equal(await store.head(key), null);
      await store.put(key, bytes);
      assert.deepEqual(await store.head(key), { byteSize: bytes.byteLength });
      assert.deepEqual(Buffer.from((await store.get(key))!), bytes);
      await store.put(key, new Uint8Array());
      assert.deepEqual(await store.head(key), { byteSize: 0 });
      assert.equal((await store.get(key))?.byteLength, 0);
      await store.delete(key);
      await store.delete(key);
      assert.equal(await store.get(key), null);
    } finally {
      server.close();
    }
  });

  it("signs with the credentials it is given, and keeps one client per credentials id", async () => {
    const authorizations: string[] = [];
    const server = createServer((req, res) => {
      authorizations.push(String(req.headers.authorization));
      res.writeHead(404, { "content-type": "application/xml" });
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const config = { bucket: "waka", region: "ap-southeast-1", endpoint: `http://127.0.0.1:${port}`, forcePathStyle: true };
    const calls = { role: 0, other: 0, ignored: 0 };
    const provider = (name: keyof typeof calls, accessKeyId: string) => async () => {
      calls[name] += 1;
      return { accessKeyId, secretAccessKey: "secret" };
    };
    try {
      assert.equal(await S3BlobStore.fromConfig(config, { id: "role-a", provider: provider("role", "AKIAROLEA") }).head("k"), null);
      // The same id reuses the first client, so the second provider is never asked.
      assert.equal(await S3BlobStore.fromConfig(config, { id: "role-a", provider: provider("ignored", "AKIAIGNORED") }).head("k"), null);
      assert.equal(await S3BlobStore.fromConfig(config, { id: "role-b", provider: provider("other", "AKIAROLEB") }).head("k"), null);
      assert.ok(calls.role >= 1);
      assert.equal(calls.ignored, 0);
      assert.ok(calls.other >= 1);
      assert.match(authorizations[0]!, /Credential=AKIAROLEA\//);
      assert.match(authorizations[1]!, /Credential=AKIAROLEA\//);
      assert.match(authorizations[2]!, /Credential=AKIAROLEB\//);
    } finally {
      server.close();
    }
  });

  // A real bucket: WAKA_REAL_S3=1 with a workspace bucket and credentials. A local S3-compatible server also works
  // (WAKA_S3_ENDPOINT, WAKA_S3_FORCE_PATH_STYLE=1).
  const enabled = process.env.WAKA_REAL_S3 === "1" && Boolean(readS3BlobConfig(process.env));

  it("round-trips bytes on a real bucket", { skip: !enabled }, async () => {
    const store = S3BlobStore.fromConfig(readS3BlobConfig(process.env)!);
    const key = `waka-test/${randomBytes(8).toString("hex")}/blobs/roundtrip`;
    const bytes = randomBytes(300_000);
    try {
      assert.equal(await store.get(key), null);
      assert.equal(await store.head(key), null);
      await store.put(key, bytes);
      assert.deepEqual(await store.head(key), { byteSize: bytes.byteLength });
      assert.deepEqual(Buffer.from((await store.get(key))!), bytes);
      await store.put(key, Buffer.from("overwritten"));
      assert.equal(Buffer.from((await store.get(key))!).toString("utf8"), "overwritten");
      await store.put(`${key}-empty`, new Uint8Array());
      assert.deepEqual(await store.head(`${key}-empty`), { byteSize: 0 });
      assert.equal((await store.get(`${key}-empty`))?.byteLength, 0);
    } finally {
      await store.delete(key);
      await store.delete(`${key}-empty`);
    }
    assert.equal(await store.get(key), null);
    await store.delete(key);
  });

  it("the workspace filesystem keeps its files in a real bucket under their paths", { skip: !enabled }, async () => {
    const scope = { kind: "user" as const, organizationId: `waka-test-${randomBytes(6).toString("hex")}`, userId: "user_1" };
    const blobs = S3BlobStore.fromConfig(readS3BlobConfig(process.env)!);
    const files = new ObjectFileSystem({ scope, blobs });
    const keys = async () => {
      const found: string[] = [];
      for await (const item of blobs.objects().list(fileScopePrefix(scope))) found.push(item.key.slice(fileScopePrefix(scope).length));
      return found;
    };
    try {
      await files.mkdir("/workspace/outputs", { recursive: true });
      await files.writeFile("/workspace/outputs/report.txt", "第一版\n");
      await files.appendFile("/workspace/outputs/report.txt", "第二行\n");
      await files.cp("/workspace/outputs/report.txt", "/workspace/outputs/copy.txt");
      await files.mv("/workspace/outputs/copy.txt", "/workspace/outputs/moved.txt");
      await files.writeFile("/workspace/outputs/data.bin", randomBytes(200_000));
      assert.deepEqual(await keys(), [
        "workspace/",
        "workspace/outputs/",
        "workspace/outputs/data.bin",
        "workspace/outputs/moved.txt",
        "workspace/outputs/report.txt",
      ]);

      // A second filesystem with a cold cache must fetch the bytes from the bucket.
      clearObjectCache();
      const reader = new ObjectFileSystem({ scope, blobs });
      assert.equal(await reader.readFile("/workspace/outputs/moved.txt"), "第一版\n第二行\n");
      assert.equal((await reader.readFileBuffer("/workspace/outputs/data.bin")).byteLength, 200_000);
      assert.deepEqual((await reader.readdir("/workspace/outputs")).sort(), ["data.bin", "moved.txt", "report.txt"]);
      await reader.rm("/workspace", { recursive: true });
      assert.deepEqual(await keys(), []);
    } finally {
      const left: string[] = [];
      for await (const item of blobs.objects().list(`${scope.organizationId}/`)) left.push(item.key);
      await blobs.objects().deleteMany(left);
    }
  });
});
