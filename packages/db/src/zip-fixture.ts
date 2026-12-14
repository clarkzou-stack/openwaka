import { deflateRawSync } from "node:zlib";

/**
 * Builds ZIP archives for tests of skill imports: GitHub-shaped repository archives, uploads made on a Mac,
 * and broken or hostile ones (paths outside the archive, sizes that lie, encryption, symlinks).
 * Test-only: unlike zip.ts's production writer, this deliberately permits malformed entries.
 */
export type ZipFixtureEntry = {
  path: string;
  data?: string | Uint8Array;
  directory?: boolean;
  /** Unix mode; 0o100755 for an executable file, 0o120777 for a symlink. */
  mode?: number;
  /** 0 stored, 8 deflate (the default). */
  method?: number;
  /** Declared uncompressed size, when a test wants it to lie. */
  declaredSize?: number;
  /** Extra general-purpose flags (1 = encrypted). */
  flags?: number;
};

export function zipFixture(entries: ZipFixtureEntry[], options: { comment?: string } = {}): Uint8Array<ArrayBuffer> {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.directory ? `${entry.path.replace(/\/+$/, "")}/` : entry.path, "utf8");
    const raw = typeof entry.data === "string" ? Buffer.from(entry.data, "utf8") : Buffer.from(entry.data ?? new Uint8Array());
    const method = entry.directory ? 0 : (entry.method ?? 8);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const size = entry.declaredSize ?? raw.byteLength;
    const crc = crc32(raw);
    const flags = 0x0800 | (entry.flags ?? 0);
    const mode = entry.mode ?? (entry.directory ? 0o040755 : 0o100644);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.byteLength, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.byteLength, 26);
    parts.push(local, name, data);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE((3 << 8) | 20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(flags, 8);
    record.writeUInt16LE(method, 10);
    record.writeUInt32LE(crc, 16);
    record.writeUInt32LE(data.byteLength, 20);
    record.writeUInt32LE(size, 24);
    record.writeUInt16LE(name.byteLength, 28);
    record.writeUInt32LE((mode * 0x10000) >>> 0, 38);
    record.writeUInt32LE(offset, 42);
    central.push(record, name);
    offset += 30 + name.byteLength + data.byteLength;
  }
  const directory = Buffer.concat(central);
  const comment = Buffer.from(options.comment ?? "", "utf8");
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.byteLength, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(comment.byteLength, 20);
  return new Uint8Array(Buffer.concat([...parts, directory, end, comment]));
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
