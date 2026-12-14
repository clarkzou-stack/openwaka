import os
import posixpath
import re
import stat
import tempfile
import urllib.parse
import zipfile
from pathlib import Path, PureWindowsPath

OOXML_FAMILY = {
    ".docx": "docx",
    ".dotx": "docx",
    ".pptx": "pptx",
    ".potx": "pptx",
    ".xlsx": "xlsx",
    ".xltx": "xlsx",
}

_SCHEME_RE = re.compile(r"^[A-Za-z][A-Za-z0-9+.\-]*:")

SLIDE_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"


def one_line(text: str, limit: int) -> str:
    return "".join(c if c.isprintable() else c.encode("unicode_escape").decode() for c in text)[:limit]


def names_another_root(name: str) -> bool:
    return bool(PureWindowsPath(name).anchor)


def opc_target(target: str, source_part: str, target_mode: str = "") -> str | None:
    if not target:
        return None
    if target_mode.lower() == "external":
        return None
    target = urllib.parse.unquote(target)

    if _SCHEME_RE.match(target):
        return None

    if "\\" in target:
        raise ValueError(f"relationship target is not a POSIX part name: {target!r}")

    if target.startswith("/"):
        joined = target.lstrip("/")
    else:
        joined = posixpath.join(posixpath.dirname(source_part), target)

    parts: list[str] = []
    for segment in posixpath.normpath(joined).split("/"):
        if segment in ("", "."):
            continue
        if segment == "..":
            if not parts:
                raise ValueError(f"relationship target escapes the package: {target!r}")
            parts.pop()
        else:
            parts.append(segment)

    if not parts:
        raise ValueError(f"relationship target resolves to nothing: {target!r}")
    if names_another_root("/".join(parts)):  
        raise ValueError(f"relationship target is not a part name: {target!r}")
    return "/".join(parts)


def rels_source_part(rels_file: Path, unpacked_dir: Path) -> str:
    owner_dir = rels_file.parent.parent.relative_to(unpacked_dir)
    part = posixpath.join(owner_dir.as_posix(), rels_file.name[: -len(".rels")])
    return part.removeprefix("./")


def part_text(data: bytes) -> str:
    return data.decode("utf-8", "surrogateescape")


XML_SPACE = " \t\r\n"


def rendered_text(text: str, preserve: bool) -> str:
    return text if preserve else text.strip(XML_SPACE)


MAX_ARCHIVE_ENTRIES = 10_000
MAX_ARCHIVE_MEMBER_BYTES = 100 * 1024 * 1024
MAX_ARCHIVE_TOTAL_BYTES = 500 * 1024 * 1024
MAX_COMPRESSION_RATIO = 100
_RATIO_CHECK_MIN_BYTES = 10 * 1024 * 1024
_COPY_CHUNK_BYTES = 64 * 1024


def safe_extract(
    zf: zipfile.ZipFile,
    dest: Path,
    *,
    max_entries: int = MAX_ARCHIVE_ENTRIES,
    max_member_bytes: int = MAX_ARCHIVE_MEMBER_BYTES,
    max_total_bytes: int = MAX_ARCHIVE_TOTAL_BYTES,
    max_ratio: float = MAX_COMPRESSION_RATIO,
    ratio_min_bytes: int = _RATIO_CHECK_MIN_BYTES,
) -> None:
    dest = dest.resolve()
    members = zf.infolist()
    if len(members) > max_entries:
        raise ValueError(f"archive has too many entries ({len(members)} > {max_entries})")

    declared_total = 0
    targets: list[tuple[zipfile.ZipInfo, Path]] = []
    for m in members:
        if stat.S_ISLNK(m.external_attr >> 16):
            raise ValueError(f"symlink archive entry not allowed: {m.filename!r}")
        if names_another_root(m.filename):
            raise ValueError(f"unsafe archive entry: {m.filename!r}")
        target = (dest / m.filename).resolve()
        if not target.is_relative_to(dest):
            raise ValueError(f"unsafe archive entry: {m.filename!r}")
        if m.file_size > max_member_bytes:
            raise ValueError(
                f"archive entry exceeds size limit: {m.filename!r} ({m.file_size} > {max_member_bytes})"
            )
        declared_total += m.file_size
        if declared_total > max_total_bytes:
            raise ValueError(
                f"archive total uncompressed size exceeds limit ({declared_total} > {max_total_bytes})"
            )
        if m.file_size >= ratio_min_bytes:
            if m.compress_size <= 0 or (m.file_size / m.compress_size) > max_ratio:
                raise ValueError(
                    f"archive entry compression ratio exceeds limit: {m.filename!r}"
                )
        targets.append((m, target))

    written_total = 0
    for m, target in targets:
        if m.is_dir():
            target.mkdir(parents=True, exist_ok=True)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        member_written = 0
        with zf.open(m, "r") as src, open(target, "wb") as dst:
            while True:
                chunk = src.read(_COPY_CHUNK_BYTES)
                if not chunk:
                    break
                member_written += len(chunk)
                written_total += len(chunk)
                if member_written > max_member_bytes:
                    raise ValueError(
                        f"archive entry exceeds size limit while extracting: {m.filename!r}"
                    )
                if written_total > max_total_bytes:
                    raise ValueError("archive total uncompressed size exceeds limit while extracting")
                if member_written >= ratio_min_bytes:
                    if m.compress_size <= 0 or (member_written / m.compress_size) > max_ratio:
                        raise ValueError(
                            f"archive entry compression ratio exceeds limit while extracting: {m.filename!r}"
                        )
                dst.write(chunk)


def folder_entries(package: Path) -> list[str]:
    with zipfile.ZipFile(package) as zf:
        return [info.filename for info in zf.infolist() if info.is_dir()]


def rezip(src_dir: Path, out_path: Path) -> None:
    files = sorted(p for p in src_dir.rglob("*") if p.is_file())
    ct = src_dir / "[Content_Types].xml"
    fd, tmp_name = tempfile.mkstemp(
        prefix=out_path.name + ".", suffix=".tmp", dir=out_path.parent
    )
    tmp_out = Path(tmp_name)
    try:
        with os.fdopen(fd, "wb") as fh:
            with zipfile.ZipFile(fh, "w", zipfile.ZIP_DEFLATED) as zf:
                if ct.exists():
                    zf.write(ct, ct.relative_to(src_dir), compress_type=zipfile.ZIP_STORED)
                for f in files:
                    if f == ct:
                        continue
                    zf.write(f, f.relative_to(src_dir))
        if out_path.exists():
            mode = out_path.stat().st_mode & 0o777
        else:
            umask = os.umask(0)
            os.umask(umask)
            mode = 0o666 & ~umask
        os.chmod(tmp_out, mode)
        os.replace(tmp_out, out_path)
    finally:
        if tmp_out.exists():
            tmp_out.unlink()
