import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mcpDeclaredIcon, mcpFaviconUrls } from "./mcp-icon";

describe("mcp icons", () => {
  it("tries the server's host, then its registrable domain", () => {
    assert.deepEqual(mcpFaviconUrls("https://mcp.linear.app/mcp"), ["https://mcp.linear.app/favicon.ico", "https://linear.app/favicon.ico"]);
    assert.deepEqual(mcpFaviconUrls("https://bindings.mcp.cloudflare.com/mcp"), [
      "https://bindings.mcp.cloudflare.com/favicon.ico",
      "https://cloudflare.com/favicon.ico",
    ]);
    assert.deepEqual(mcpFaviconUrls("https://example.co.uk:8443/mcp"), ["https://example.co.uk:8443/favicon.ico"]);
  });

  it("never climbs to a hosting provider's own domain, and skips addresses without a public suffix", () => {
    assert.deepEqual(mcpFaviconUrls("https://orders.vercel.app/mcp"), ["https://orders.vercel.app/favicon.ico"]);
    assert.deepEqual(mcpFaviconUrls("https://tools.alice.workers.dev/mcp"), [
      "https://tools.alice.workers.dev/favicon.ico",
      "https://alice.workers.dev/favicon.ico",
    ]);
    for (const url of ["http://mcp.example.com/mcp", "https://203.0.113.5/mcp", "https://[2001:db8::1]/mcp", "https://localhost/mcp", "https://mcp.internal/mcp", "not a url"]) {
      assert.deepEqual(mcpFaviconUrls(url), [], url);
    }
  });

  it("shows a declared icon only when it is inline or on the server's own domain, preferring scalable then larger ones", () => {
    const server = "https://mcp.context7.com/mcp";
    assert.equal(
      mcpDeclaredIcon(server, [
        { src: "https://context7.com/icon.png", mimeType: "image/png", sizes: ["512x512"] },
        { src: "https://context7.com/icon.svg", mimeType: "image/svg+xml", sizes: ["any"] },
      ]),
      "https://context7.com/icon.svg",
    );
    assert.equal(
      mcpDeclaredIcon(server, [
        { src: "https://context7.com/a.png", sizes: ["32x32"] },
        { src: "https://context7.com/b.png", sizes: ["128x128"] },
      ]),
      "https://context7.com/b.png",
    );
    const refused = [
      { src: "https://cdn.other.example/icon.svg" },
      { src: "http://context7.com/icon.svg" },
      { src: "https://context7.com/page", mimeType: "text/html" },
      { src: "javascript:alert(1)" },
      { src: "data:text/html;base64,PGgxPg==" },
      { src: "data:image/svg+xml,<svg onload=alert(1)>" },
      { src: "https://context7.com/dark.svg", theme: "dark" as const },
    ];
    for (const icon of refused) assert.equal(mcpDeclaredIcon(server, [icon]), null, icon.src);
    assert.equal(mcpDeclaredIcon(server, undefined), null);

    const inline = "data:image/svg+xml;base64,PHN2Zy8+";
    assert.equal(mcpDeclaredIcon("http://127.0.0.1:4100/mcp", [{ src: inline }]), inline);
    assert.equal(mcpDeclaredIcon("http://127.0.0.1:4100/mcp", [{ src: "https://127.0.0.1/icon.png" }]), null);
  });
});
