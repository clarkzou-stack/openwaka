import type { McpIcon } from "@waka/connector-client/mcp";
import { parse } from "tldts";

/**
 * Icons for custom team MCP servers. Integrations get their icons from the OOMOL catalog; a custom server is only a URL,
 * so the page tries, in order: the icon the server declares (known after a successful connection test), the favicon of the server's
 * host, the favicon of its registrable domain, and finally a generic MCP icon.
 *
 * Browsers load these images directly, without a referrer. Every candidate is an inline data: image or lives on the server's own
 * registrable domain, as the MCP spec asks of icon URLs. Registrable domains come from the public suffix list including private
 * suffixes, so a server on someone.vercel.app never shows Vercel's icon. The page renders icons with <img>, where SVG scripts never run.
 */

const DATA_ICON = /^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2}$/;
const DATA_ICON_MAX = 100_000;

/** Favicon URLs for an HTTPS server URL: its host, then its registrable domain. None for IP addresses or names without a public suffix. */
export function mcpFaviconUrls(serverUrl: string): string[] {
  const url = httpsUrl(serverUrl);
  const domain = url ? registrableDomain(url) : null;
  if (!url || !domain) return [];
  const urls = [`https://${url.host}/favicon.ico`];
  if (url.hostname !== domain) urls.push(`https://${domain}/favicon.ico`);
  return urls;
}

/**
 * The declared icon (serverInfo.icons) the page may show: a base64 data: image, or an HTTPS image on the server's registrable domain.
 * Icons meant for dark backgrounds are skipped; scalable ones (SVG, "any", or no sizes, which the spec says fit any size) win, then
 * the largest.
 */
export function mcpDeclaredIcon(serverUrl: string, icons: readonly McpIcon[] | undefined): string | null {
  if (!icons?.length) return null;
  const server = httpOrHttpsUrl(serverUrl);
  const domain = server ? registrableDomain(server) : null;
  let best: { src: string; score: number } | null = null;
  for (const icon of icons) {
    if (icon.theme === "dark") continue;
    const src = allowedSource(icon, domain);
    if (!src) continue;
    const score = scale(icon);
    if (!best || score > best.score) best = { src, score };
  }
  return best?.src ?? null;
}

function allowedSource(icon: McpIcon, domain: string | null): string | null {
  if (icon.src.startsWith("data:")) return icon.src.length <= DATA_ICON_MAX && DATA_ICON.test(icon.src) ? icon.src : null;
  if (icon.mimeType && !icon.mimeType.startsWith("image/")) return null;
  const url = httpsUrl(icon.src);
  return url && domain && registrableDomain(url) === domain ? url.href : null;
}

function scale(icon: McpIcon): number {
  const scalable =
    !icon.sizes?.length || icon.sizes.includes("any") || icon.mimeType === "image/svg+xml" || icon.src.startsWith("data:image/svg+xml");
  if (scalable) return Number.POSITIVE_INFINITY;
  return Math.max(0, ...icon.sizes!.map((size) => Number(/^(\d+)x\d+$/i.exec(size)?.[1] ?? 0)));
}

/** eTLD+1 under the public suffix list (private suffixes included); null for IP addresses and unknown suffixes such as .internal. */
function registrableDomain(url: URL): string | null {
  const parsed = parse(url.hostname, { allowPrivateDomains: true });
  if (parsed.isIp || !parsed.domain || !(parsed.isIcann || parsed.isPrivate)) return null;
  return parsed.domain;
}

function httpsUrl(raw: string): URL | null {
  const url = httpOrHttpsUrl(raw);
  return url?.protocol === "https:" ? url : null;
}

function httpOrHttpsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}
