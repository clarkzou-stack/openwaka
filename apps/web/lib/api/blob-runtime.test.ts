import assert from "node:assert/strict";
import { createServer, request, type IncomingMessage, type RequestOptions } from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { LocalDirBlobStore, S3BlobStore } from "@waka/db";

import { workspaceBlobStore } from "./blob-runtime";

describe("workspaceBlobStore", () => {
  const hosted = { NODE_ENV: "production" as const, VERCEL: "1", S3_BUCKET_NAME: "integration-bucket", AWS_REGION: "us-east-1",
    AWS_ROLE_ARN: "arn:aws:iam::123456789012:role/waka-bucket", WAKA_LOCAL_BLOB_DIR: "/tmp/waka-local" };
  const prefixed = { WAKA_S3_BUCKET_NAME: "waka-workspace", WAKA_AWS_REGION: "eu-west-1",
    WAKA_AWS_ROLE_ARN: "arn:aws:iam::123456789012:role/workspace" };
  const neon = { AWS_REGION: "us-east-2", AWS_ACCESS_KEY_ID: "NEONKEY", AWS_SECRET_ACCESS_KEY: "test-secret",
    AWS_ENDPOINT_URL_S3: "https://neon-storage.example.test" };

  it("uses the bucket provisioned by the AWS integration", () => {
    assert.ok(workspaceBlobStore(hosted) instanceof S3BlobStore);
    assert.ok(workspaceBlobStore({ NODE_ENV: "production", VERCEL: "1", ...prefixed }) instanceof S3BlobStore);
  });

  it("signs for the WAKA bucket with its OIDC role when Neon also provides AWS settings", async (t) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    t.mock.property(process, "env", { ...hosted, ...neon, ...prefixed,
      VERCEL_OIDC_TOKEN: `header.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`,
    });
    let exchange: URLSearchParams | undefined;
    let signature: string | undefined;
    const server = createServer(async (req, res) => {
      if (req.method === "POST") {
        const body: Buffer[] = [];
        for await (const chunk of req) body.push(chunk);
        exchange = new URLSearchParams(Buffer.concat(body).toString());
        res.setHeader("Content-Type", "text/xml");
        return res.end(`<AssumeRoleWithWebIdentityResponse><AssumeRoleWithWebIdentityResult><Credentials>
          <AccessKeyId>WORKSPACEKEY</AccessKeyId><SecretAccessKey>workspace-secret</SecretAccessKey>
          <SessionToken>workspace-session</SessionToken><Expiration>${new Date(exp * 1000).toISOString()}</Expiration>
          </Credentials></AssumeRoleWithWebIdentityResult></AssumeRoleWithWebIdentityResponse>`);
      }
      signature = req.headers.authorization;
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const hosts: string[] = [];
    // Both STS and S3 use the real SDK. Route their final HTTPS requests to the loopback fixture.
    t.mock.method(https, "request", (options: RequestOptions, callback: (res: IncomingMessage) => void) => {
      hosts.push(String(options.host));
      return request({ ...options, hostname: "127.0.0.1", port: (server.address() as AddressInfo).port, protocol: "http:", agent: false }, callback);
    });
    await workspaceBlobStore().head("probe");
    assert.deepEqual(hosts, ["sts.eu-west-1.amazonaws.com", "waka-workspace.s3.eu-west-1.amazonaws.com"]);
    assert.equal(exchange?.get("RoleArn"), prefixed.WAKA_AWS_ROLE_ARN);
    assert.match(signature ?? "", /Credential=WORKSPACEKEY\/\d+\/eu-west-1\/s3\/aws4_request/);
  });

  it("requires the bucket and OIDC role on Vercel", () => {
    assert.throws(() => workspaceBlobStore({ ...hosted, S3_BUCKET_NAME: "" }), /requires the AWS S3 integration/);
    assert.throws(() => workspaceBlobStore({ ...hosted, AWS_ROLE_ARN: "" }), /requires the AWS S3 integration/);
    assert.throws(() => workspaceBlobStore({ ...hosted, WAKA_S3_ENDPOINT: "http://localhost:9000" }), /requires the AWS S3 integration/);
    assert.throws(() => workspaceBlobStore({ NODE_ENV: "production", VERCEL: "1", ...neon }), /requires the AWS S3 integration.*WAKA_S3_BUCKET_NAME/);
    assert.throws(() => workspaceBlobStore({ ...hosted, ...prefixed, WAKA_AWS_REGION: " " }), /WAKA_AWS_REGION/);
    assert.throws(() => workspaceBlobStore({ ...hosted, ...prefixed, WAKA_AWS_ROLE_ARN: " " }), /WAKA_AWS_ROLE_ARN/);
  });

  it("accepts the local directory for development and e2e", () => {
    assert.ok(workspaceBlobStore({ NODE_ENV: "development", WAKA_LOCAL_BLOB_DIR: "/tmp/waka-local" }) instanceof LocalDirBlobStore);
    assert.throws(() => workspaceBlobStore({ NODE_ENV: "development" }), /configure an S3 bucket for local development/);
  });
});
