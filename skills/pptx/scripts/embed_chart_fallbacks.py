#!/usr/bin/env python3
"""Rasterize native OOXML charts to high-DPI <p:pic> images for universal preview compatibility.

Slack Web and Slack iOS use Slack's server-side PPTX-to-PDF preview converter, which
skips <mc:AlternateContent> children under <p:spTree> completely (leaving blank white
areas) and lacks CJK fonts for bare native <c:chart> XML (producing tofu boxes).
Meanwhile, Apple QuickLook (macOS Finder / iOS Files) drops bare pptxgenjs <c:chart>
elements as blank white areas.

By default this script:
  1. Validates native chart XML and theme palette compliance BEFORE rasterizing.
  2. Isolates each native <c:chart> onto a clean temporary slide (keeping only the
     slide background and enclosing plain background cards behind the chart) and
     renders it once at 300 DPI via headless sandbox LibreOffice (with Noto Sans CJK SC).
  3. Verifies the rendered PNG is non-blank and extracts chart titles, series, and
     key data values into <p:pic> alt text (descr) so slide_text.py and screen readers
     still capture all chart data.
  4. Replaces each chart <p:graphicFrame> (or legacy <mc:AlternateContent> chart wrapper)
     directly with a standard <p:pic> at identical coordinates and cleans up unreferenced
     ppt/charts/* and ppt/embeddings/* parts, relationships, and [Content_Types].xml
     overrides.

Pass --keep-native-charts ONLY when the user explicitly requests native PowerPoint-editable
charts and accepts that Slack Web/iOS inline previews may show blank chart regions. That
opt-in mode wraps each <p:graphicFrame> in <mc:AlternateContent> (Choice Requires="p15"
+ 300 DPI Fallback <p:pic>).

Usage:
    python scripts/embed_chart_fallbacks.py deck.pptx [-o out.pptx] [--dpi 300]
    python scripts/embed_chart_fallbacks.py deck.pptx --keep-native-charts [--refresh]
"""

from __future__ import annotations

import argparse
import copy
import os
import posixpath
import re
import stat
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

import lxml.etree as ET
from PIL import Image

SCRIPT_DIR = Path(__file__).resolve().parent
OFFICE_DIR = SCRIPT_DIR / "office"
if str(OFFICE_DIR) not in sys.path:
    sys.path.insert(0, str(OFFICE_DIR))

from helpers import opc_target  # noqa: E402
from helpers.pptx_chart import find_chart_problems  # noqa: E402
from soffice import run_soffice  # noqa: E402

NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main"
NS_P15 = "http://schemas.microsoft.com/office/powerpoint/2012/main"
NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS_C = "http://schemas.openxmlformats.org/drawingml/2006/chart"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"
NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
NS_CT = "http://schemas.openxmlformats.org/package/2006/content-types"

IMAGE_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
CHART_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart"
SLIDE_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
SLIDE_CONTENT_TYPE = (
    "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"
)

_SLIDE_RE = re.compile(r"^ppt/slides/slide(\d+)\.xml$")
_RID_RE = re.compile(r"^rId(\d+)$")
_HEX6_RE = re.compile(r"^[0-9A-F]{6}$")
_XML_PARSER = ET.XMLParser(resolve_entities=False, no_network=True)


def _parse_xml(data: bytes) -> ET._Element:
    return ET.fromstring(data, parser=_XML_PARSER)


def _tag(ns: str, local: str) -> str:
    return f"{{{ns}}}{local}"


def _is_chart_frame(elem: ET._Element) -> bool:
    return elem.tag == _tag(NS_P, "graphicFrame") and elem.find(f".//{_tag(NS_C, 'chart')}") is not None


def _chart_rid(graphic_frame: ET._Element) -> str | None:
    chart_el = graphic_frame.find(f".//{_tag(NS_C, 'chart')}")
    if chart_el is None:
        return None
    return chart_el.get(_tag(NS_R, "id"))


def _frame_bounds(elem: ET._Element) -> tuple[int, int, int, int] | None:
    xfrm = elem.find(_tag(NS_P, "xfrm"))
    if xfrm is None:
        sp_pr = elem.find(_tag(NS_P, "spPr"))
        if sp_pr is not None:
            xfrm = sp_pr.find(_tag(NS_A, "xfrm"))
    if xfrm is None:
        return None
    off = xfrm.find(_tag(NS_A, "off"))
    ext = xfrm.find(_tag(NS_A, "ext"))
    if off is None or ext is None:
        return None
    try:
        x = int(off.get("x", "0"))
        y = int(off.get("y", "0"))
        cx = int(ext.get("cx", "0"))
        cy = int(ext.get("cy", "0"))
    except ValueError:
        return None
    if cx <= 0 or cy <= 0:
        return None
    return (x, y, cx, cy)


def _is_plain_background_card(elem: ET._Element, chart_bounds: tuple[int, int, int, int]) -> bool:
    """Return True if elem is a text-free shape that encloses chart_bounds behind the chart."""
    if elem.tag != _tag(NS_P, "sp"):
        return False
    texts = [t.text for t in elem.iter(_tag(NS_A, "t")) if t.text and t.text.strip()]
    if texts:
        return False
    bounds = _frame_bounds(elem)
    if bounds is None:
        return False
    sx, sy, scx, scy = bounds
    cx, cy, ccx, ccy = chart_bounds
    tol = 45720  # 0.05 in tolerance
    return (
        sx <= cx + tol
        and sy <= cy + tol
        and sx + scx >= cx + ccx - tol
        and sy + scy >= cy + ccy - tol
    )


def _slide_size_emu(pres_xml: bytes) -> tuple[int, int]:
    root = _parse_xml(pres_xml)
    sld_sz = root.find(_tag(NS_P, "sldSz"))
    if sld_sz is None:
        return (9144000, 5143500)  # Default 10" x 5.625"
    return (int(sld_sz.get("cx", "9144000")), int(sld_sz.get("cy", "5143500")))


def _next_rid(rels_root: ET._Element) -> str:
    max_id = 0
    for rel in rels_root.findall(_tag(NS_REL, "Relationship")):
        m = _RID_RE.match(rel.get("Id", ""))
        if m:
            max_id = max(max_id, int(m.group(1)))
    return f"rId{max_id + 1}"


def _max_cnvpr_id(slide_root: ET._Element) -> int:
    max_id = 1
    for elem in slide_root.iter(_tag(NS_P, "cNvPr")):
        raw = elem.get("id", "")
        if raw.isdigit():
            max_id = max(max_id, int(raw))
    return max_id


def _ensure_png_content_type(ct_root: ET._Element) -> None:
    for default in ct_root.findall(_tag(NS_CT, "Default")):
        if default.get("Extension", "").lower() == "png":
            return
    el = ET.Element(_tag(NS_CT, "Default"))
    el.set("Extension", "png")
    el.set("ContentType", "image/png")
    ct_root.insert(0, el)


def _is_neutral_hex(hex_color: str) -> bool:
    r = int(hex_color[0:2], 16)
    g = int(hex_color[2:4], 16)
    b = int(hex_color[4:6], 16)
    return (max(r, g, b) - min(r, g, b)) <= 40


def _theme_palette_colors(files: dict[str, bytes]) -> set[str] | None:
    theme_part = "ppt/theme/theme1.xml"
    if theme_part not in files:
        candidates = sorted(
            name for name in files if name.startswith("ppt/theme/theme") and name.endswith(".xml")
        )
        if not candidates:
            return None
        theme_part = candidates[0]
    try:
        root = _parse_xml(files[theme_part])
    except ET.XMLSyntaxError:
        return None
    ns = {"a": NS_A}
    colors: set[str] = set()
    for slot in root.xpath(".//a:clrScheme/*", namespaces=ns):
        for srgb in slot.xpath("a:srgbClr", namespaces=ns):
            val = (srgb.get("val") or "").strip().upper()
            if _HEX6_RE.fullmatch(val):
                colors.add(val)
        for sys_clr in slot.xpath("a:sysClr", namespaces=ns):
            val = (sys_clr.get("lastClr") or "").strip().upper()
            if _HEX6_RE.fullmatch(val):
                colors.add(val)
    return colors or None


def _resolve_rel_target(rels_root: ET._Element, rid: str, source_part: str) -> str | None:
    for rel in rels_root.findall(_tag(NS_REL, "Relationship")):
        if rel.get("Id") == rid:
            try:
                return opc_target(rel.get("Target", ""), source_part, rel.get("TargetMode", ""))
            except ValueError:
                return None
    return None


def _validate_charts_before_processing(
    files: dict[str, bytes],
    chart_parts: set[str],
    *,
    check_palette: bool,
) -> None:
    if not chart_parts:
        return

    chart_map = {part: files[part] for part in sorted(chart_parts) if part in files}
    problems = find_chart_problems(chart_map)
    if problems:
        details = "\n".join(f"  {msg}" for msg in problems)
        raise ValueError(
            f"Found {len(problems)} chart XML problem(s) before rasterizing:\n{details}\n"
            "Fix the chart options in your generator script and rebuild."
        )

    if not check_palette:
        return
    theme_colors = _theme_palette_colors(files)
    if not theme_colors:
        return

    off_theme: dict[str, list[str]] = {}
    ns = {"a": NS_A}
    for part in sorted(chart_map):
        try:
            root = _parse_xml(chart_map[part])
        except ET.XMLSyntaxError:
            continue
        for elem in root.xpath(".//a:srgbClr", namespaces=ns):
            val = (elem.get("val") or "").strip().upper()
            if not _HEX6_RE.fullmatch(val):
                continue
            if val in theme_colors or _is_neutral_hex(val):
                continue
            off_theme.setdefault(val, [])
            if part not in off_theme[val]:
                off_theme[val].append(part)

    if off_theme:
        lines = [
            f"  #{col} in {', '.join(where[:3])}"
            + (f" and {len(where) - 3} more" if len(where) > 3 else "")
            for col, where in sorted(off_theme.items())
        ]
        raise ValueError(
            f"Found {len(off_theme)} off-theme non-neutral chart color(s) outside ppt/theme/theme1.xml:\n"
            + "\n".join(lines)
            + "\n  Fix: restrict all chart colors to your chosen THEME.colors slots "
            "(applied via apply_theme.js) plus neutral grays/slates. See references/design-system.md."
        )


def _indexed_points(container: ET._Element | None) -> dict[int, str]:
    if container is None:
        return {}
    pts: dict[int, str] = {}
    fallback_idx = 0
    for pt in container.findall(f".//{_tag(NS_C, 'pt')}"):
        v = pt.find(_tag(NS_C, "v"))
        if v is None or v.text is None:
            continue
        raw_idx = pt.get("idx", "")
        if raw_idx.isdigit():
            idx = int(raw_idx)
            fallback_idx = max(fallback_idx, idx + 1)
        else:
            idx = fallback_idx
            fallback_idx += 1
        text = " ".join(v.text.split())
        if idx in pts:
            if text and text not in pts[idx].split(" / "):
                pts[idx] = f"{pts[idx]} / {text}"
        else:
            pts[idx] = text
    return pts


def _extract_chart_alt_text(
    files: dict[str, bytes],
    chart_part: str | None,
    fallback_label: str,
) -> str:
    if not chart_part or chart_part not in files:
        return fallback_label
    try:
        root = _parse_xml(files[chart_part])
    except ET.XMLSyntaxError:
        return fallback_label

    title_texts = [
        " ".join(t.text.split())
        for t in root.findall(f".//{_tag(NS_C, 'title')}//{_tag(NS_A, 't')}")
        if t.text and t.text.strip()
    ]
    title = " ".join(title_texts).strip()

    series_summaries: list[str] = []
    for idx, ser in enumerate(root.findall(f".//{_tag(NS_C, 'ser')}"), start=1):
        tx_vals = [
            " ".join(v.text.split())
            for v in ser.findall(f"{_tag(NS_C, 'tx')}//{_tag(NS_C, 'v')}")
            if v.text and v.text.strip()
        ]
        ser_name = tx_vals[0] if tx_vals else f"Series {idx}"

        cat_el = ser.find(_tag(NS_C, "cat"))
        if cat_el is None:
            cat_el = ser.find(_tag(NS_C, "xVal"))
        val_el = ser.find(_tag(NS_C, "val"))
        if val_el is None:
            val_el = ser.find(_tag(NS_C, "yVal"))

        cats = _indexed_points(cat_el)
        vals = _indexed_points(val_el)
        if not vals:
            continue

        pairs: list[tuple[str, str]] = [
            (cats.get(pt_idx, str(pt_idx + 1)), v) for pt_idx, v in sorted(vals.items())
        ]
        if len(pairs) <= 12:
            body = ", ".join(f"{c}={v}" for c, v in pairs)
            series_summaries.append(f"{ser_name}: {body}")
        else:
            first_c, first_v = pairs[0]
            last_c, last_v = pairs[-1]
            numeric_pts: list[tuple[float, str, str]] = []
            for c, v in pairs:
                try:
                    numeric_pts.append((float(v), c, v))
                except ValueError:
                    pass
            if numeric_pts:
                min_pt = min(numeric_pts, key=lambda item: item[0])
                max_pt = max(numeric_pts, key=lambda item: item[0])
                series_summaries.append(
                    f"{ser_name} ({len(pairs)} pts): {first_c}={first_v} .. "
                    f"min {min_pt[2]} ({min_pt[1]}), max {max_pt[2]} ({max_pt[1]}) .. "
                    f"{last_c}={last_v}"
                )
            else:
                series_summaries.append(
                    f"{ser_name} ({len(pairs)} pts): {first_c}={first_v} .. {last_c}={last_v}"
                )

    parts: list[str] = []
    if title:
        parts.append(f"Chart: {title}")
    elif fallback_label:
        parts.append(fallback_label)
    if series_summaries:
        parts.append(" | ".join(series_summaries))
    summary = " — ".join(parts) if parts else fallback_label
    summary = "".join(ch if ch.isprintable() else " " for ch in summary)
    summary = " ".join(summary.split())
    if len(summary) > 1200:
        summary = summary[:1197].rstrip() + "..."
    return summary or fallback_label


def _assert_non_blank_chart(cropped: Image.Image, slide_num: int, chart_ordinal: int) -> None:
    extrema = cropped.convert("RGB").getextrema()
    if all(hi - lo <= 2 for lo, hi in extrema):
        raise RuntimeError(
            f"Rendered chart image for slide {slide_num} chart #{chart_ordinal} is blank "
            f"(solid color extrema={extrema}); check chart data/axes and LibreOffice rendering."
        )


def _build_isolated_deck(
    original_files: dict[str, bytes],
    jobs: list[dict],
    out_pptx: Path,
) -> None:
    """Create a temporary PPTX with one clean slide per chart for crisp isolated rendering."""
    pres_root = _parse_xml(original_files["ppt/presentation.xml"])
    pres_rels_root = _parse_xml(original_files["ppt/_rels/presentation.xml.rels"])
    ct_root = _parse_xml(original_files["[Content_Types].xml"])

    for rel in list(pres_rels_root.findall(_tag(NS_REL, "Relationship"))):
        if rel.get("Type") == SLIDE_REL_TYPE:
            pres_rels_root.remove(rel)
    for ov in list(ct_root.findall(_tag(NS_CT, "Override"))):
        if _SLIDE_RE.match(ov.get("PartName", "").lstrip("/")):
            ct_root.remove(ov)

    sld_id_lst = pres_root.find(_tag(NS_P, "sldIdLst"))
    if sld_id_lst is None:
        sld_id_lst = ET.SubElement(pres_root, _tag(NS_P, "sldIdLst"))
    else:
        for child in list(sld_id_lst):
            sld_id_lst.remove(child)

    temp_files = {
        k: v
        for k, v in original_files.items()
        if not k.startswith("ppt/slides/slide")
        and not k.startswith("ppt/slides/_rels/slide")
        and not k.startswith("ppt/notesSlides/")
    }

    for idx, job in enumerate(jobs, start=1):
        slide_name = f"slide{idx}.xml"
        slide_part = f"ppt/slides/{slide_name}"
        rels_part = f"ppt/slides/_rels/{slide_name}.rels"

        src_root = copy.deepcopy(job["slide_root"])
        src_root.set("showMasterSp", "0")
        # Hidden slides (show="0") are omitted by LibreOffice PDF export, which
        # would desync rendered page count from jobs.
        src_root.attrib.pop("show", None)
        sp_tree = src_root.find(f".//{_tag(NS_P, 'spTree')}")
        assert sp_tree is not None

        target_pos = job["sp_tree_index"]
        chart_bounds = job["bounds"]
        kept = []
        for pos, child in enumerate(list(sp_tree)):
            if child.tag in (_tag(NS_P, "nvGrpSpPr"), _tag(NS_P, "grpSpPr")):
                kept.append(child)
            elif pos == target_pos:
                kept.append(copy.deepcopy(job["graphic_frame"]))
            elif pos < target_pos and _is_plain_background_card(child, chart_bounds):
                kept.append(child)

        for child in list(sp_tree):
            sp_tree.remove(child)
        for child in kept:
            sp_tree.append(child)

        temp_files[slide_part] = ET.tostring(
            src_root, xml_declaration=True, encoding="UTF-8", standalone=True
        )

        src_rels_part = job["rels_part"]
        if src_rels_part in original_files:
            rels_root = _parse_xml(original_files[src_rels_part])
            for rel in list(rels_root.findall(_tag(NS_REL, "Relationship"))):
                if "notesSlide" in rel.get("Type", ""):
                    rels_root.remove(rel)
            temp_files[rels_part] = ET.tostring(
                rels_root, xml_declaration=True, encoding="UTF-8", standalone=True
            )

        rid = _next_rid(pres_rels_root)
        rel_el = ET.SubElement(pres_rels_root, _tag(NS_REL, "Relationship"))
        rel_el.set("Id", rid)
        rel_el.set("Type", SLIDE_REL_TYPE)
        rel_el.set("Target", f"slides/{slide_name}")

        sld_id = ET.SubElement(sld_id_lst, _tag(NS_P, "sldId"))
        sld_id.set("id", str(256 + idx))
        sld_id.set(_tag(NS_R, "id"), rid)

        ov = ET.SubElement(ct_root, _tag(NS_CT, "Override"))
        ov.set("PartName", f"/{slide_part}")
        ov.set("ContentType", SLIDE_CONTENT_TYPE)

    temp_files["ppt/presentation.xml"] = ET.tostring(
        pres_root, xml_declaration=True, encoding="UTF-8", standalone=True
    )
    temp_files["ppt/_rels/presentation.xml.rels"] = ET.tostring(
        pres_rels_root, xml_declaration=True, encoding="UTF-8", standalone=True
    )
    temp_files["[Content_Types].xml"] = ET.tostring(
        ct_root, xml_declaration=True, encoding="UTF-8", standalone=True
    )

    with zipfile.ZipFile(out_pptx, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        for name, data in temp_files.items():
            zout.writestr(name, data)


def _render_isolated_charts(isolated_pptx: Path, work_dir: Path, dpi: int) -> list[Path]:
    res = run_soffice(
        ["--headless", "--convert-to", "pdf", "--outdir", str(work_dir), str(isolated_pptx)],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        raise RuntimeError(f"LibreOffice PDF conversion failed: {res.stderr or res.stdout}")
    pdf_path = work_dir / f"{isolated_pptx.stem}.pdf"
    if not pdf_path.is_file():
        raise RuntimeError(f"Expected rendered PDF not found at {pdf_path}")

    prefix = work_dir / "chart_page"
    ppm = subprocess.run(
        ["pdftoppm", "-png", "-r", str(dpi), str(pdf_path), str(prefix)],
        capture_output=True,
        text=True,
    )
    if ppm.returncode != 0:
        raise RuntimeError(f"pdftoppm failed: {ppm.stderr or ppm.stdout}")

    pages = sorted(
        work_dir.glob("chart_page-*.png"),
        key=lambda p: int(p.stem.rsplit("-", 1)[-1]),
    )
    return pages


def _make_pic_element(
    image_rid: str,
    pic_id: int,
    name: str,
    descr: str,
    bounds: tuple[int, int, int, int],
) -> ET._Element:
    x, y, cx, cy = bounds
    pic = ET.Element(_tag(NS_P, "pic"))
    nv_pic_pr = ET.SubElement(pic, _tag(NS_P, "nvPicPr"))
    c_nv_pr = ET.SubElement(nv_pic_pr, _tag(NS_P, "cNvPr"))
    c_nv_pr.set("id", str(pic_id))
    c_nv_pr.set("name", name)
    c_nv_pr.set("descr", descr)
    c_nv_pic_pr = ET.SubElement(nv_pic_pr, _tag(NS_P, "cNvPicPr"))
    pic_locks = ET.SubElement(c_nv_pic_pr, _tag(NS_A, "picLocks"))
    pic_locks.set("noChangeAspect", "1")
    ET.SubElement(nv_pic_pr, _tag(NS_P, "nvPr"))

    blip_fill = ET.SubElement(pic, _tag(NS_P, "blipFill"))
    blip = ET.SubElement(blip_fill, _tag(NS_A, "blip"))
    blip.set(_tag(NS_R, "embed"), image_rid)
    stretch = ET.SubElement(blip_fill, _tag(NS_A, "stretch"))
    ET.SubElement(stretch, _tag(NS_A, "fillRect"))

    sp_pr = ET.SubElement(pic, _tag(NS_P, "spPr"))
    xfrm = ET.SubElement(sp_pr, _tag(NS_A, "xfrm"))
    off = ET.SubElement(xfrm, _tag(NS_A, "off"))
    off.set("x", str(x))
    off.set("y", str(y))
    ext = ET.SubElement(xfrm, _tag(NS_A, "ext"))
    ext.set("cx", str(cx))
    ext.set("cy", str(cy))
    prst_geom = ET.SubElement(sp_pr, _tag(NS_A, "prstGeom"))
    prst_geom.set("prst", "rect")
    ET.SubElement(prst_geom, _tag(NS_A, "avLst"))
    return pic


def _make_alternate_content(
    graphic_frame: ET._Element,
    image_rid: str,
    pic_id: int,
    name: str,
    descr: str,
    bounds: tuple[int, int, int, int],
) -> ET._Element:
    ac = ET.Element(_tag(NS_MC, "AlternateContent"), nsmap={"mc": NS_MC, "p15": NS_P15, "c": NS_C})
    choice = ET.SubElement(ac, _tag(NS_MC, "Choice"))
    choice.set("Requires", "p15")
    choice.append(copy.deepcopy(graphic_frame))

    fallback = ET.SubElement(ac, _tag(NS_MC, "Fallback"))
    fallback.append(_make_pic_element(image_rid, pic_id, f"{name} fallback", descr, bounds))
    return ac


def _rels_source_part(rels_part: str) -> str:
    parent = posixpath.dirname(posixpath.dirname(rels_part))
    base = posixpath.basename(rels_part)
    if base.endswith(".rels"):
        base = base[: -len(".rels")]
    return posixpath.join(parent, base) if parent else base


def _cleanup_unreferenced_parts(
    files: dict[str, bytes],
    ct_root: ET._Element,
    candidate_charts: set[str],
    candidate_media: set[str] | None = None,
) -> None:
    if not candidate_charts and not candidate_media:
        return

    referenced_charts: set[str] = set()
    for rels_part, data in files.items():
        if not rels_part.endswith(".rels"):
            continue
        source_part = _rels_source_part(rels_part)
        try:
            root = _parse_xml(data)
        except ET.XMLSyntaxError:
            continue
        for rel in root.findall(_tag(NS_REL, "Relationship")):
            if rel.get("Type") != CHART_REL_TYPE:
                continue
            try:
                resolved = opc_target(rel.get("Target", ""), source_part, rel.get("TargetMode", ""))
            except ValueError:
                continue
            if resolved:
                referenced_charts.add(resolved)

    removed_parts: set[str] = set()
    candidate_secondary: set[str] = set()
    for chart_part in sorted(candidate_charts):
        if chart_part in referenced_charts:
            continue
        chart_rels = f"{posixpath.dirname(chart_part)}/_rels/{posixpath.basename(chart_part)}.rels"
        if chart_rels in files:
            try:
                rels_root = _parse_xml(files[chart_rels])
            except ET.XMLSyntaxError:
                rels_root = None
            if rels_root is not None:
                for rel in rels_root.findall(_tag(NS_REL, "Relationship")):
                    try:
                        resolved = opc_target(
                            rel.get("Target", ""), chart_part, rel.get("TargetMode", "")
                        )
                    except ValueError:
                        continue
                    if resolved:
                        candidate_secondary.add(resolved)
            files.pop(chart_rels, None)
        if chart_part in files:
            files.pop(chart_part, None)
            removed_parts.add(chart_part)

    if candidate_media:
        candidate_secondary.update(candidate_media)

    if candidate_secondary:
        still_referenced: set[str] = set()
        for rels_part, data in files.items():
            if not rels_part.endswith(".rels"):
                continue
            source_part = _rels_source_part(rels_part)
            try:
                root = _parse_xml(data)
            except ET.XMLSyntaxError:
                continue
            for rel in root.findall(_tag(NS_REL, "Relationship")):
                try:
                    resolved = opc_target(
                        rel.get("Target", ""), source_part, rel.get("TargetMode", "")
                    )
                except ValueError:
                    continue
                if resolved:
                    still_referenced.add(resolved)

        for part in sorted(candidate_secondary):
            if part in still_referenced:
                continue
            part_rels = f"{posixpath.dirname(part)}/_rels/{posixpath.basename(part)}.rels"
            files.pop(part_rels, None)
            if part in files:
                files.pop(part, None)
                removed_parts.add(part)

    if removed_parts:
        for ov in list(ct_root.findall(_tag(NS_CT, "Override"))):
            part_name = ov.get("PartName", "").lstrip("/")
            if part_name in removed_parts:
                ct_root.remove(ov)


def embed_chart_fallbacks(
    deck_path: Path,
    out_path: Path | None = None,
    *,
    dpi: int = 300,
    refresh: bool = False,
    keep_native_charts: bool = False,
    check_palette: bool = True,
) -> int:
    """Rasterize native charts to 300 DPI <p:pic> images (default) or wrap in mc:AlternateContent.

    Returns the number of charts processed.
    """
    target = out_path or deck_path
    with zipfile.ZipFile(deck_path, "r") as zin:
        files = {
            info.filename: zin.read(info.filename)
            for info in zin.infolist()
            if not info.is_dir()
        }

    if "ppt/presentation.xml" not in files:
        raise ValueError(f"{deck_path} is not a valid PPTX (missing ppt/presentation.xml)")

    slide_cx, slide_cy = _slide_size_emu(files["ppt/presentation.xml"])

    slide_parts = sorted(
        (name for name in files if _SLIDE_RE.match(name)),
        key=lambda name: int(_SLIDE_RE.match(name).group(1)),  # type: ignore[union-attr]
    )

    jobs: list[dict] = []
    parsed_slides: dict[str, ET._Element] = {}
    parsed_rels: dict[str, ET._Element] = {}
    referenced_chart_parts: set[str] = set()

    for slide_part in slide_parts:
        slide_num = int(_SLIDE_RE.match(slide_part).group(1))  # type: ignore[union-attr]
        rels_part = f"ppt/slides/_rels/{posixpath.basename(slide_part)}.rels"
        slide_root = _parse_xml(files[slide_part])
        parsed_slides[slide_part] = slide_root
        if rels_part in files:
            parsed_rels[rels_part] = _parse_xml(files[rels_part])
        else:
            parsed_rels[rels_part] = ET.Element(_tag(NS_REL, "Relationships"))

        sp_tree = slide_root.find(f".//{_tag(NS_P, 'spTree')}")
        if sp_tree is None:
            continue

        chart_ordinal = 0
        for pos, child in enumerate(list(sp_tree)):
            if child.tag == _tag(NS_MC, "AlternateContent") and (refresh or not keep_native_charts):
                choice_gf = child.find(f"{_tag(NS_MC, 'Choice')}/{_tag(NS_P, 'graphicFrame')}")
                if choice_gf is not None and _is_chart_frame(choice_gf):
                    bounds = _frame_bounds(choice_gf)
                    if bounds is None:
                        continue
                    old_blip = child.find(f".//{_tag(NS_MC, 'Fallback')}//{_tag(NS_A, 'blip')}")
                    old_rid = old_blip.get(_tag(NS_R, "embed")) if old_blip is not None else None
                    c_rid = _chart_rid(choice_gf)
                    c_part = (
                        _resolve_rel_target(parsed_rels[rels_part], c_rid, slide_part)
                        if c_rid
                        else None
                    )
                    if c_part:
                        referenced_chart_parts.add(c_part)
                    chart_ordinal += 1
                    jobs.append(
                        {
                            "slide_part": slide_part,
                            "rels_part": rels_part,
                            "slide_num": slide_num,
                            "chart_ordinal": chart_ordinal,
                            "slide_root": slide_root,
                            "sp_tree_index": pos,
                            "target_elem": child,
                            "graphic_frame": choice_gf,
                            "bounds": bounds,
                            "old_fallback_rid": old_rid,
                            "chart_rid": c_rid,
                            "chart_part": c_part,
                        }
                    )
            elif _is_chart_frame(child):
                bounds = _frame_bounds(child)
                if bounds is None:
                    continue
                c_rid = _chart_rid(child)
                c_part = (
                    _resolve_rel_target(parsed_rels[rels_part], c_rid, slide_part)
                    if c_rid
                    else None
                )
                if c_part:
                    referenced_chart_parts.add(c_part)
                chart_ordinal += 1
                jobs.append(
                    {
                        "slide_part": slide_part,
                        "rels_part": rels_part,
                        "slide_num": slide_num,
                        "chart_ordinal": chart_ordinal,
                        "slide_root": slide_root,
                        "sp_tree_index": pos,
                        "target_elem": child,
                        "graphic_frame": child,
                        "bounds": bounds,
                        "chart_rid": c_rid,
                        "chart_part": c_part,
                    }
                )

    if not jobs:
        if out_path and out_path != deck_path:
            out_path.write_bytes(deck_path.read_bytes())
        return 0

    _validate_charts_before_processing(
        files,
        referenced_chart_parts,
        check_palette=check_palette,
    )

    candidate_removed_charts: set[str] = set()
    candidate_removed_media: set[str] = set()
    media_prefix = "chart_fallback" if keep_native_charts else "chart_raster"

    with tempfile.TemporaryDirectory(prefix="waka_chart_fb_") as tmp:
        tmp_dir = Path(tmp)
        isolated_pptx = tmp_dir / "isolated_charts.pptx"
        _build_isolated_deck(files, jobs, isolated_pptx)
        rendered_pages = _render_isolated_charts(isolated_pptx, tmp_dir, dpi)
        if len(rendered_pages) != len(jobs):
            raise RuntimeError(
                f"Expected {len(jobs)} rendered chart page(s), got {len(rendered_pages)}"
            )

        next_pic_id: dict[str, int] = {
            sp: _max_cnvpr_id(root) + 1 for sp, root in parsed_slides.items()
        }

        for job, page_png in zip(jobs, rendered_pages):
            slide_part = job["slide_part"]
            rels_part = job["rels_part"]
            x, y, cx, cy = job["bounds"]

            with Image.open(page_png) as img:
                img_w, img_h = img.size
                left = max(0, min(img_w - 1, round(x / slide_cx * img_w)))
                top = max(0, min(img_h - 1, round(y / slide_cy * img_h)))
                right = max(left + 1, min(img_w, round((x + cx) / slide_cx * img_w)))
                bottom = max(top + 1, min(img_h, round((y + cy) / slide_cy * img_h)))
                cropped = img.crop((left, top, right, bottom))
                _assert_non_blank_chart(cropped, job["slide_num"], job["chart_ordinal"])

                media_name = f"{media_prefix}_s{job['slide_num']}_c{job['chart_ordinal']}.png"
                suffix = 1
                while f"ppt/media/{media_name}" in files:
                    media_name = (
                        f"{media_prefix}_s{job['slide_num']}_c{job['chart_ordinal']}_{suffix}.png"
                    )
                    suffix += 1
                media_part = f"ppt/media/{media_name}"
                crop_out = tmp_dir / media_name
                cropped.save(crop_out, format="PNG", optimize=True)
                files[media_part] = crop_out.read_bytes()

            rels_root = parsed_rels[rels_part]
            old_rid = job.get("old_fallback_rid")
            if old_rid:
                for rel in list(rels_root.findall(_tag(NS_REL, "Relationship"))):
                    if rel.get("Id") == old_rid:
                        try:
                            old_media = opc_target(
                                rel.get("Target", ""), slide_part, rel.get("TargetMode", "")
                            )
                        except ValueError:
                            old_media = None
                        rels_root.remove(rel)
                        if old_media:
                            candidate_removed_media.add(old_media)

            rid = _next_rid(rels_root)
            rel_el = ET.SubElement(rels_root, _tag(NS_REL, "Relationship"))
            rel_el.set("Id", rid)
            rel_el.set("Type", IMAGE_REL_TYPE)
            rel_el.set("Target", f"../media/{media_name}")

            pic_id = next_pic_id[slide_part]
            next_pic_id[slide_part] = pic_id + 1

            nv_pr = job["graphic_frame"].find(
                f"{_tag(NS_P, 'nvGraphicFramePr')}/{_tag(NS_P, 'cNvPr')}"
            )
            name = (nv_pr.get("name") if nv_pr is not None else None) or f"Chart {job['chart_ordinal']}"
            existing_descr = (nv_pr.get("descr") if nv_pr is not None else None) or ""
            descr = existing_descr or _extract_chart_alt_text(
                files, job.get("chart_part"), f"{name} preview"
            )

            target_elem = job["target_elem"]
            parent = target_elem.getparent()
            assert parent is not None
            if keep_native_charts:
                replacement = _make_alternate_content(
                    job["graphic_frame"], rid, pic_id, name, descr, job["bounds"]
                )
            else:
                replacement = _make_pic_element(rid, pic_id, name, descr, job["bounds"])
            parent.replace(target_elem, replacement)

            if not keep_native_charts:
                c_rid = job.get("chart_rid")
                c_part = job.get("chart_part")
                if c_rid:
                    slide_root = parsed_slides[slide_part]
                    still_used_on_slide = any(
                        el.get(_tag(NS_R, "id")) == c_rid
                        for el in slide_root.iter(_tag(NS_C, "chart"))
                    )
                    if not still_used_on_slide:
                        for rel in list(rels_root.findall(_tag(NS_REL, "Relationship"))):
                            if rel.get("Id") == c_rid and rel.get("Type") == CHART_REL_TYPE:
                                rels_root.remove(rel)
                if c_part:
                    candidate_removed_charts.add(c_part)

    for slide_part, root in parsed_slides.items():
        files[slide_part] = ET.tostring(
            root, xml_declaration=True, encoding="UTF-8", standalone=True
        )
    for rels_part, root in parsed_rels.items():
        files[rels_part] = ET.tostring(
            root, xml_declaration=True, encoding="UTF-8", standalone=True
        )

    ct_root = _parse_xml(files["[Content_Types].xml"])
    _ensure_png_content_type(ct_root)
    _cleanup_unreferenced_parts(
        files,
        ct_root,
        candidate_removed_charts if not keep_native_charts else set(),
        candidate_removed_media,
    )
    files["[Content_Types].xml"] = ET.tostring(
        ct_root, xml_declaration=True, encoding="UTF-8", standalone=True
    )

    orig_mode = stat.S_IMODE(target.stat().st_mode) if target.exists() else 0o644
    with tempfile.NamedTemporaryFile(
        dir=target.parent, prefix=f".{target.name}.", suffix=".tmp", delete=False
    ) as tmp_out:
        tmp_out_path = Path(tmp_out.name)
    try:
        with zipfile.ZipFile(tmp_out_path, "w", compression=zipfile.ZIP_DEFLATED) as zout:
            for name, data in files.items():
                zout.writestr(name, data)
        os.chmod(tmp_out_path, orig_mode)
        tmp_out_path.replace(target)
    except Exception:
        tmp_out_path.unlink(missing_ok=True)
        raise

    return len(jobs)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("deck", type=Path, help="Input .pptx file")
    parser.add_argument(
        "-o", "--output", type=Path, default=None, help="Output .pptx file (default: overwrite input)"
    )
    parser.add_argument("--dpi", type=int, default=300, help="Rendered chart PNG DPI (default: 300)")
    parser.add_argument(
        "--keep-native-charts",
        action="store_true",
        help="Opt-in: keep native OOXML charts wrapped in <mc:AlternateContent> instead of replacing with <p:pic> (warning: Slack Web/iOS inline previews skip <mc:AlternateContent>)",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Re-render charts already wrapped in <mc:AlternateContent> (used with --keep-native-charts)",
    )
    parser.add_argument(
        "--skip-palette-check",
        action="store_true",
        help="Skip theme palette validation on chart XML before rasterizing (e.g., for template-derived decks)",
    )
    args = parser.parse_args()

    if not args.deck.is_file():
        sys.exit(f"Error: {args.deck} not found")
    try:
        count = embed_chart_fallbacks(
            args.deck,
            args.output,
            dpi=args.dpi,
            refresh=args.refresh,
            keep_native_charts=args.keep_native_charts,
            check_palette=not args.skip_palette_check,
        )
    except (ValueError, RuntimeError) as exc:
        sys.exit(f"Error: {exc}")
    dest = args.output or args.deck
    if args.keep_native_charts:
        print(f"Embedded {count} chart fallback(s) into {dest}")
    else:
        print(f"Rasterized {count} chart(s) to {args.dpi} DPI pictures in {dest}")


if __name__ == "__main__":
    main()
