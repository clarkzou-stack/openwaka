import type { SkillImportSource } from "@/lib/api/real-client";

const isZip = (file: File) => /\.zip$/i.test(file.name);

type DirectoryEntry = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (success: (file: File) => void, failure: (error: unknown) => void) => void;
  createReader?: () => { readEntries: (success: (entries: DirectoryEntry[]) => void, failure: (error: unknown) => void) => void };
};

/** A File that reports `path` as its path inside the dropped folder: a File's own name cannot hold a "/", `importSkill` reads `webkitRelativePath`. */
function withPath(file: File, path: string): File {
  Object.defineProperty(file, "webkitRelativePath", { value: path, configurable: true });
  return file;
}

async function readDirectory(entry: DirectoryEntry, out: File[]): Promise<void> {
  const reader = entry.createReader!();
  for (;;) {
    // readEntries returns the entries in batches and an empty batch at the end.
    const batch = await new Promise<DirectoryEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return;
    for (const child of batch) await readEntry(child, out);
  }
}

async function readEntry(entry: DirectoryEntry, out: File[]): Promise<void> {
  if (entry.isDirectory) return readDirectory(entry, out);
  if (!entry.isFile || !entry.file) return;
  const file = await new Promise<File>((resolve, reject) => entry.file!(resolve, reject));
  out.push(withPath(file, entry.fullPath.replace(/^\/+/, "")));
}

/**
 * What a drop onto the upload zone holds: one ZIP, or the files of a dropped folder with their paths. Null when nothing
 * usable was dropped. Must be called inside the drop event, before any await: the entries are gone afterwards.
 */
export async function sourceFromDrop(transfer: DataTransfer): Promise<SkillImportSource | null> {
  const entries = Array.from(transfer.items ?? [])
    .filter((item) => item.kind === "file")
    .map((item) => (item as DataTransferItem & { webkitGetAsEntry?: () => DirectoryEntry | null }).webkitGetAsEntry?.() ?? null);
  const plain = Array.from(transfer.files ?? []);
  if (entries.length === 1 && entries[0]!.isFile && plain.length === 1 && isZip(plain[0]!)) return { zip: plain[0]! };
  if (entries.length > 0 && entries.every((entry) => entry !== null)) {
    const files: File[] = [];
    for (const entry of entries) await readEntry(entry!, files);
    return files.length > 0 ? { files } : null;
  }
  if (plain.length === 1 && isZip(plain[0]!)) return { zip: plain[0]! };
  return plain.length > 0 ? { files: plain } : null;
}

/** What a file input gives: the one ZIP, or the files of a picked folder (each carries its path in `webkitRelativePath`). */
export function sourceFromPicked(files: FileList | null, kind: "zip" | "folder"): SkillImportSource | null {
  const list = Array.from(files ?? []);
  if (list.length === 0) return null;
  return kind === "zip" ? { zip: list[0]! } : { files: list };
}
