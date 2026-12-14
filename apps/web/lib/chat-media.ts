import { isSameOriginUrl } from "./web-chat";

/**
 * Files Waka sends to web chat that the browser may show in the page. Only raster images and common video
 * containers: SVG and HTML can carry scripts, so they, like every other type, stay `attachment` downloads.
 */
const MEDIA_TYPES: Record<string, { kind: "image" | "video"; contentType: string }> = {
  png: { kind: "image", contentType: "image/png" },
  jpg: { kind: "image", contentType: "image/jpeg" },
  jpeg: { kind: "image", contentType: "image/jpeg" },
  gif: { kind: "image", contentType: "image/gif" },
  webp: { kind: "image", contentType: "image/webp" },
  mp4: { kind: "video", contentType: "video/mp4" },
  m4v: { kind: "video", contentType: "video/mp4" },
  webm: { kind: "video", contentType: "video/webm" },
  mov: { kind: "video", contentType: "video/quicktime" },
};

type ChatMedia = { kind: "image" | "video"; contentType: string };

/** The inline media type of a sent file, by its extension, or null when it must stay a download. */
export function chatMediaType(filename: string): ChatMedia | null {
  const dot = filename.lastIndexOf(".");
  if (dot <= 0) return null;
  return MEDIA_TYPES[filename.slice(dot + 1).toLowerCase()] ?? null;
}

/** `/api/orgs/<org>/files/<sha256>/<filename>`, the link shareChatFile gives web chat. */
const CHAT_FILE_PATH = /^\/api\/orgs\/[^/]+\/files\/[a-f0-9]{64}\/([^/]+)$/;

/** A same-origin chat file link that web chat shows as an image or video, with its decoded filename. */
export function chatMediaLink(href: string, currentOrigin?: string): (ChatMedia & { filename: string }) | null {
  if (!isSameOriginUrl(href, currentOrigin)) return null;
  let url: URL;
  try {
    url = new URL(href.trim(), currentOrigin ?? (typeof window !== "undefined" ? window.location.origin : "https://waka.invalid"));
  } catch {
    return null;
  }
  const match = CHAT_FILE_PATH.exec(url.pathname);
  if (!match || url.search || url.hash) return null;
  let filename: string;
  try {
    filename = decodeURIComponent(match[1]!);
  } catch {
    return null;
  }
  const media = chatMediaType(filename);
  return media && { ...media, filename };
}
