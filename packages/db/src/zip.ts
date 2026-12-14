import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * A small ZIP reader for skill imports: the central directory, then one entry at a time.
 * It reads stored (0) and deflate (8) entries, ZIP64 sizes and offsets, and the Unix mode (executable bit, symlinks).
 * Every entry inflates to at most the size the central directory declares, so a ZIP bomb stops at the sizes the
 * caller already checked. Names are decoded as UTF-8 and must stay inside the archive (no `..`, no absolute paths).
 */

export type ZipEntry = {
  /** Normalized path with `/` separators; a directory has no trailing slash. */
  path: string;
  directory: boolean;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
  encrypted: boolean;
  executable: boolean;
  symlink: boolean;
};

export class ZipError extends Error {
  constructor(
    readonly code: "archive_invalid" | "archive_too_large",
    message: string,
  ) {
    super(message);
  }
}

/** More entries than any skill archive needs; a repository archive beyond this is refused instead of parsed. */
const ZIP_MAX_ENTRIES = 20_000;

const EOCD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_EOCD = 0x06064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX32 = 0xffffffff;
const MAX16 = 0xffff;
const S_IFMT = 0o170000;
const S_IFLNK = 0o120000;
const S_IFDIR = 0o040000;

const invalid = (message: string) => new ZipError("archive_invalid", message);

/** The central directory: every entry's path, sizes and mode. Throws ZipError when the bytes are not a readable ZIP. */
export function listZipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(view);
  if (eocd < 0) throw invalid("not a ZIP archive");
  let count = view.getUint16(eocd + 10, true);
  let cdSize = view.getUint32(eocd + 12, true);
  let cdOffset = view.getUint32(eocd + 16, true);
  if (count === MAX16 || cdSize === MAX32 || cdOffset === MAX32) {
    const locator = eocd - 20;
    if (locator < 0 || view.getUint32(locator, true) !== ZIP64_LOCATOR) throw invalid("ZIP64 locator missing");
    const record = Number(view.getBigUint64(locator + 8, true));
    if (record + 56 > bytes.byteLength || view.getUint32(record, true) !== ZIP64_EOCD) throw invalid("ZIP64 directory missing");
    count = Number(view.getBigUint64(record + 32, true));
    cdSize = Number(view.getBigUint64(record + 40, true));
    cdOffset = Number(view.getBigUint64(record + 48, true));
  }
  if (count > ZIP_MAX_ENTRIES) throw new ZipError("archive_too_large", `the archive has ${count} entries (at most ${ZIP_MAX_ENTRIES})`);
  if (cdOffset + cdSize > bytes.byteLength) throw invalid("central directory is out of range");

  const decoder = new TextDecoder("utf-8");
  const entries: ZipEntry[] = [];
  let at = cdOffset;
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > bytes.byteLength || view.getUint32(at, true) !== CENTRAL) throw invalid("central directory entry is damaged");
    const madeBy = view.getUint16(at + 4, true) >> 8;
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    let compressedSize = view.getUint32(at + 20, true);
    let size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const external = view.getUint32(at + 38, true);
    let localOffset = view.getUint32(at + 42, true);
    const nameStart = at + 46;
    const extraStart = nameStart + nameLength;
    const next = extraStart + extraLength + commentLength;
    if (next > bytes.byteLength) throw invalid("central directory entry is damaged");
    if (size === MAX32 || compressedSize === MAX32 || localOffset === MAX32) {
      // ZIP64 extra field (0x0001): only the values that overflowed are present, in this order.
      for (let field = extraStart; field + 4 <= extraStart + extraLength; ) {
        const id = view.getUint16(field, true);
        const length = view.getUint16(field + 2, true);
        if (id === 0x0001) {
          let value = field + 4;
          const read = () => {
            const number = Number(view.getBigUint64(value, true));
            value += 8;
            return number;
          };
          if (size === MAX32) size = read();
          if (compressedSize === MAX32) compressedSize = read();
          if (localOffset === MAX32) localOffset = read();
          break;
        }
        field += 4 + length;
      }
    }
    const raw = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    const mode = madeBy === 3 ? external >>> 16 : 0;
    const directory = raw.endsWith("/") || raw.endsWith("\\") || (mode & S_IFMT) === S_IFDIR;
    const symlink = (mode & S_IFMT) === S_IFLNK;
    entries.push({
      path: safePath(raw),
      directory,
      method,
      compressedSize,
      size,
      localOffset,
      encrypted: (flags & 1) !== 0,
      executable: !directory && !symlink && (mode & 0o111) !== 0,
      symlink,
    });
    at = next;
  }
  return entries;
}

/** One entry's bytes, inflated to exactly its declared size. */
export function readZipEntry(bytes: Uint8Array, entry: ZipEntry): Uint8Array {
  if (entry.encrypted) throw invalid(`${entry.path} is encrypted`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = entry.localOffset;
  if (at + 30 > bytes.byteLength || view.getUint32(at, true) !== LOCAL) throw invalid(`${entry.path}: local header is damaged`);
  const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  if (start + entry.compressedSize > bytes.byteLength) throw invalid(`${entry.path} is cut off`);
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) {
    if (data.byteLength !== entry.size) throw invalid(`${entry.path}: stored size does not match`);
    return new Uint8Array(data);
  }
  if (entry.method !== 8) throw invalid(`${entry.path} uses compression method ${entry.method}; zip it again with standard (deflate) compression`);
  let out: Buffer;
  try {
    out = inflateRawSync(data, { maxOutputLength: Math.max(1, entry.size) });
  } catch {
    throw invalid(`${entry.path} does not inflate to its declared size`);
  }
  if (out.byteLength !== entry.size) throw invalid(`${entry.path} does not inflate to its declared size`);
  return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
}

function findEocd(view: DataView): number {
  const last = view.byteLength - 22;
  for (let at = last; at >= 0 && at >= last - MAX16; at -= 1) {
    if (view.getUint32(at, true) === EOCD && at + 22 + view.getUint16(at + 20, true) <= view.byteLength) return at;
  }
  return -1;
}

/** `a\b/./c/` → `a/b/c`. Refuses absolute paths, drive letters and `..`, so no entry can point outside the archive. */
function safePath(raw: string): string {
  if (raw.includes("\0")) throw invalid("an entry name contains a NUL byte");
  const slashed = raw.replace(/\\/g, "/");
  if (slashed.startsWith("/") || /^[A-Za-z]:/.test(slashed)) throw invalid(`${raw} is an absolute path`);
  const parts = slashed.split("/").filter((part) => part !== "" && part !== ".");
  if (parts.includes("..")) throw invalid(`${raw} points outside the archive`);
  return parts.join("/");
}

/** Standard UTF-8 ZIP for bounded skill files; preserves file bytes and Unix executable permissions. */
export function writeZip(files: readonly { path: string; bytes: Uint8Array; executable?: boolean }[]): Uint8Array<ArrayBuffer> {
  if (files.length > ZIP_MAX_ENTRIES) throw new ZipError("archive_too_large", "too many files");
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const paths = new Set<string>();
  for (const file of files) {
    const path = safePath(file.path);
    if (!path || paths.has(path)) throw invalid("empty or duplicate file path");
    paths.add(path);
    const name = Buffer.from(path, "utf8");
    if (name.length > MAX16) throw invalid("file path is too long");
    const data = deflateRawSync(file.bytes);
    const crc = crc32(file.bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(LOCAL, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6); // UTF-8 names.
    header.writeUInt16LE(8, 8); // Deflate.
    header.writeUInt16LE(33, 12); // 1980-01-01, a valid fixed DOS date.
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(file.bytes.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, data);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(CENTRAL, 0);
    record.writeUInt16LE((3 << 8) | 20, 4); // Unix creator, ZIP 2.0.
    header.copy(record, 6, 4, 28);
    record.writeUInt32LE(((file.executable ? 0o100755 : 0o100644) * 0x10000) >>> 0, 38);
    record.writeUInt32LE(offset, 42);
    central.push(record, name);
    offset += header.length + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, directory, end]));
}
