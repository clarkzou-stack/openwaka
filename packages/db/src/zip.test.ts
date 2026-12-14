import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ZipError, listZipEntries, readZipEntry, writeZip } from "./zip";
import { zipFixture } from "@waka/db/testing";

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("utf8");

describe("zip export", () => {
  it("round-trips Unicode paths, executable scripts, binary and empty files", () => {
    const files = [
      { path: "pack/SKILL.md", bytes: Buffer.from("# Instructions\n".repeat(100)), executable: false },
      { path: "pack/scripts/run", bytes: Buffer.from("#!/bin/sh\necho hi\n"), executable: true },
      { path: "pack/assets/示例.bin", bytes: new Uint8Array([0, 255, 128, 13, 10]), executable: false },
      { path: "pack/assets/empty", bytes: new Uint8Array(), executable: false },
    ];
    const zip = writeZip(files);
    const entries = listZipEntries(zip);
    assert.deepEqual(entries.map(({ path, executable }) => ({ path, executable })), files.map(({ path, executable }) => ({ path, executable })));
    for (const [index, entry] of entries.entries()) assert.deepEqual([...readZipEntry(zip, entry)], [...files[index]!.bytes]);
  });

  it("does not export ambiguous or escaping paths", () => {
    for (const path of ["", "../outside", "/absolute", "C:/absolute"]) {
      assert.throws(() => writeZip([{ path, bytes: new Uint8Array() }]), ZipError);
    }
    assert.throws(() => writeZip([
      { path: "pack/a", bytes: new Uint8Array() },
      { path: "pack/./a", bytes: new Uint8Array() },
    ]), /duplicate/);
  });
});

describe("zip reader", () => {
  it("lists entries with modes and reads stored and deflated files", () => {
    const bytes = zipFixture([
      { path: "pack", directory: true },
      { path: "pack/SKILL.md", data: "# hello\n".repeat(50) },
      { path: "pack/scripts/run.sh", data: "#!/bin/bash\necho hi\n", mode: 0o100755, method: 0 },
      { path: "pack/link", data: "SKILL.md", mode: 0o120777 },
      { path: "pack/说明.md", data: "中文" },
    ]);
    const entries = listZipEntries(bytes);
    assert.deepEqual(
      entries.map((entry) => [entry.path, entry.directory, entry.executable, entry.symlink]),
      [
        ["pack", true, false, false],
        ["pack/SKILL.md", false, false, false],
        ["pack/scripts/run.sh", false, true, false],
        ["pack/link", false, false, true],
        ["pack/说明.md", false, false, false],
      ],
    );
    assert.equal(text(readZipEntry(bytes, entries[1]!)), "# hello\n".repeat(50));
    assert.equal(text(readZipEntry(bytes, entries[2]!)), "#!/bin/bash\necho hi\n");
    assert.equal(text(readZipEntry(bytes, entries[4]!)), "中文");
  });

  it("refuses paths that leave the archive and bytes that are not a ZIP", () => {
    for (const path of ["../evil.sh", "a/../../evil.sh", "/etc/passwd", "C:/evil.bat", "a\\..\\..\\evil"]) {
      assert.throws(() => listZipEntries(zipFixture([{ path, data: "x" }])), (error: unknown) => error instanceof ZipError && error.code === "archive_invalid", path);
    }
    assert.throws(() => listZipEntries(new TextEncoder().encode("not a zip at all")), /not a ZIP archive/);
    assert.throws(() => listZipEntries(new Uint8Array()), /not a ZIP archive/);
  });

  it("never inflates past the declared size, and refuses encrypted or unknown entries", () => {
    // A bomb: 4MB of zeros declared as 10 bytes.
    const bomb = zipFixture([{ path: "zeros.txt", data: new Uint8Array(4 * 1024 * 1024), declaredSize: 10 }]);
    const [entry] = listZipEntries(bomb);
    assert.equal(entry!.size, 10);
    assert.throws(() => readZipEntry(bomb, entry!), /does not inflate to its declared size/);

    const short = zipFixture([{ path: "short.txt", data: "abc", declaredSize: 50 }]);
    assert.throws(() => readZipEntry(short, listZipEntries(short)[0]!), /does not inflate to its declared size/);

    const locked = zipFixture([{ path: "secret.txt", data: "x", flags: 1 }]);
    assert.throws(() => readZipEntry(locked, listZipEntries(locked)[0]!), /is encrypted/);

    const bzip = zipFixture([{ path: "b.txt", data: "x", method: 12 }]);
    assert.throws(() => readZipEntry(bzip, listZipEntries(bzip)[0]!), /compression method 12/);
  });

  it("reads an archive with a comment, the way GitHub serves them", () => {
    const bytes = zipFixture([{ path: "repo-main/README.md", data: "hi" }], { comment: "2c5958ecac7cee2b583967a2c4981d0f4a75c579" });
    assert.deepEqual(listZipEntries(bytes).map((entry) => entry.path), ["repo-main/README.md"]);
  });
});
