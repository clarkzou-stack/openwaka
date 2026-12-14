const MAX_DOC_IMAGE_PIXELS = 20_000_000;

type DocImageFormat = "png" | "jpeg" | "webp";

export type DocImageMeta = {
  format: DocImageFormat;
  width: number;
  height: number;
};

function readU16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0;
}

function ascii4(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!);
}

function inspectPng(bytes: Uint8Array): DocImageMeta | null {
  if (bytes.byteLength < 33) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (bytes[i] !== sig[i]) return null;
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let sawIhdr = false;
  let sawIend = false;
  let chunks = 0;

  while (offset + 12 <= bytes.byteLength) {
    if (++chunks > 10_000) return null;
    const length = readU32BE(bytes, offset);
    const type = ascii4(bytes, offset + 4);
    const dataStart = offset + 8;
    const chunkEnd = dataStart + length + 4;
    if (chunkEnd > bytes.byteLength) return null;

    if (!sawIhdr) {
      if (type !== "IHDR" || length !== 13) return null;
      width = readU32BE(bytes, dataStart);
      height = readU32BE(bytes, dataStart + 4);
      sawIhdr = true;
    } else if (type === "acTL") {
      // Reject animated PNG (APNG).
      return null;
    } else if (type === "IEND") {
      sawIend = true;
      break;
    }

    offset = chunkEnd;
  }

  if (!sawIhdr || !sawIend || width <= 0 || height <= 0) return null;
  return { format: "png", width, height };
}

function isJpegSofMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function inspectJpeg(bytes: Uint8Array): DocImageMeta | null {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  let width = 0;
  let height = 0;
  let segments = 0;

  while (offset < bytes.byteLength) {
    if (++segments > 10_000) return null;
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.byteLength) return null;
    const marker = bytes[offset++]!;

    // Standalone markers without payload length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    // Start of Scan or End of Image ends header parsing.
    if (marker === 0xda || marker === 0xd9) break;

    if (offset + 2 > bytes.byteLength) return null;
    const segLen = readU16BE(bytes, offset);
    if (segLen < 2 || offset + segLen > bytes.byteLength) return null;

    if (isJpegSofMarker(marker)) {
      if (segLen < 7) return null;
      height = readU16BE(bytes, offset + 3);
      width = readU16BE(bytes, offset + 5);
    }

    offset += segLen;
  }

  if (width <= 0 || height <= 0) return null;
  return { format: "jpeg", width, height };
}

function inspectWebp(bytes: Uint8Array): DocImageMeta | null {
  if (bytes.byteLength < 16) return null;
  if (ascii4(bytes, 0) !== "RIFF" || ascii4(bytes, 8) !== "WEBP") return null;
  const riffSize = readU32LE(bytes, 4);
  if (riffSize < 4 || riffSize + 8 > bytes.byteLength) return null;
  const limit = riffSize + 8;

  let offset = 12;
  let width = 0;
  let height = 0;
  let chunks = 0;

  while (offset + 8 <= limit) {
    if (++chunks > 10_000) return null;
    const fourcc = ascii4(bytes, offset);
    const chunkSize = readU32LE(bytes, offset + 4);
    const payloadStart = offset + 8;
    const payloadEnd = payloadStart + chunkSize;
    if (payloadEnd > limit) return null;

    if (fourcc === "ANIM" || fourcc === "ANMF") {
      // Reject animated WebP.
      return null;
    }

    if (fourcc === "VP8X") {
      if (chunkSize < 10) return null;
      const flags = bytes[payloadStart]!;
      if ((flags & 0x02) !== 0) return null;
      width = 1 + (bytes[payloadStart + 4]! | (bytes[payloadStart + 5]! << 8) | (bytes[payloadStart + 6]! << 16));
      height = 1 + (bytes[payloadStart + 7]! | (bytes[payloadStart + 8]! << 8) | (bytes[payloadStart + 9]! << 16));
    } else if (fourcc === "VP8 " && width === 0) {
      if (chunkSize < 10) return null;
      if ((bytes[payloadStart]! & 0x01) !== 0) return null;
      if (bytes[payloadStart + 3] !== 0x9d || bytes[payloadStart + 4] !== 0x01 || bytes[payloadStart + 5] !== 0x2a) {
        return null;
      }
      width = readU16LE(bytes, payloadStart + 6) & 0x3fff;
      height = readU16LE(bytes, payloadStart + 8) & 0x3fff;
    } else if (fourcc === "VP8L" && width === 0) {
      if (chunkSize < 5 || bytes[payloadStart] !== 0x2f) return null;
      const bits = readU32LE(bytes, payloadStart + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
    }

    offset = payloadEnd + (chunkSize & 1);
  }

  if (width <= 0 || height <= 0) return null;
  return { format: "webp", width, height };
}

/**
 * Validate raw local image bytes against the declared extension without native dependencies:
 * checks container headers, matches PNG/JPEG/WebP format, rejects animated PNG/WebP, and enforces the 20M pixel cap.
 */
export function validateDocImageBytes(bytes: Uint8Array, extension: string): DocImageMeta | null {
  const expected: DocImageFormat | null =
    extension === "png" ? "png" : extension === "jpg" || extension === "jpeg" ? "jpeg" : extension === "webp" ? "webp" : null;
  if (!expected) return null;

  const meta = expected === "png" ? inspectPng(bytes) : expected === "jpeg" ? inspectJpeg(bytes) : inspectWebp(bytes);
  if (!meta || meta.format !== expected) return null;
  if (meta.width <= 0 || meta.height <= 0 || meta.width * meta.height > MAX_DOC_IMAGE_PIXELS) return null;
  return meta;
}
