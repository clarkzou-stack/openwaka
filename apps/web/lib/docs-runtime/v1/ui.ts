/**
 * Trusted browser runtime for standalone Waka Markdown Docs.
 * Runs inside a script-allowed CSP sandbox without `allow-same-origin` (opaque `null` origin, `connect-src 'none'`).
 * Enhances Mermaid diagrams (interactive pan/zoom/reset), code copy bars, desktop contents scrollspy, and the
 * narrow-screen contents drawer (`inert` background focus lock + Escape close while keeping background visible).
 */

type MermaidApi = {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, text: string) => Promise<{ svg: string }>;
};

declare global {
  interface Window {
    mermaid?: MermaidApi;
  }
}

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Inter", "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", system-ui, sans-serif';

const SANKEY_PALETTE_MAP: Record<string, string> = {
  "#4e79a7": "#2945db",
  "#f28e2c": "#5b73e8",
  "#e15759": "#334155",
  "#76b7b2": "#0284c7",
  "#59a14f": "#4f46e5",
  "#edc949": "#64748b",
  "#af7aa1": "#818cf8",
  "#ff9da7": "#38bdf8",
  "#9c755f": "#1e3a8a",
  "#bab0ab": "#94a3b8",
};

function initMobileSheet() {
  const main = document.querySelector<HTMLElement>(".doc-main");
  const sheet = document.querySelector<HTMLElement>(".doc-toc-sheet");
  if (!main || !sheet) return;

  const opener = document.querySelector<HTMLElement>(".doc-toc-open");
  const close = sheet.querySelector<HTMLElement>(".doc-toc-close");
  const last = sheet.querySelector<HTMLElement>(".doc-toc-list li:last-child a");
  const sheetIsOpen = () => window.location.hash === "#doc-contents" && window.matchMedia("(max-width: 1023.98px)").matches;
  const sync = () => {
    const isOpen = sheetIsOpen();
    if (main.inert === isOpen) return;
    main.inert = isOpen;
    if (isOpen) close?.focus({ preventScroll: true });
    else if (window.location.hash === "#doc-close") opener?.focus({ preventScroll: true });
  };

  window.addEventListener("hashchange", sync);
  window.addEventListener("resize", sync, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (!sheetIsOpen()) return;
    if (event.key === "Tab" && close && last) {
      const from = event.shiftKey ? close : last;
      if (document.activeElement === from) {
        event.preventDefault();
        (event.shiftKey ? last : close).focus();
      }
    }
    if (event.key === "Escape") {
      event.preventDefault();
      window.location.hash = "doc-close";
    }
  });
  sync();
}

function initScrollspy() {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".doc-toc-desktop .doc-toc-list a[href^='#']"));
  if (!links.length) return;

  const targets = links
    .map((link) => {
      const id = decodeURIComponent(link.getAttribute("href")!.slice(1));
      const el = document.getElementById(id);
      return el ? { link, el } : null;
    })
    .filter((entry): entry is { link: HTMLAnchorElement; el: HTMLElement } => entry !== null);

  if (!targets.length) return;

  let activeLink: HTMLAnchorElement | null = null;
  let ticking = false;

  const update = () => {
    ticking = false;
    let current = targets[0]!.link;
    const threshold = 112;
    for (const item of targets) {
      if (item.el.getBoundingClientRect().top <= threshold) {
        current = item.link;
      } else {
        break;
      }
    }
    if (current === activeLink) return;
    if (activeLink) activeLink.removeAttribute("data-active");
    current.setAttribute("data-active", "true");
    activeLink = current;
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  update();
}

function fallbackCopyText(value: string): boolean {
  const area = document.createElement("textarea");
  area.value = value;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  area.style.pointerEvents = "none";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

function initCodeCopy() {
  const cards = document.querySelectorAll<HTMLElement>(".doc-code-card");
  cards.forEach((card) => {
    const btn = card.querySelector<HTMLButtonElement>(".doc-code-copy");
    const pre = card.querySelector<HTMLElement>("pre");
    if (!btn || !pre) return;
    let timer: number | undefined;

    btn.addEventListener("click", async () => {
      const code = pre.textContent ?? "";
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (!copied) copied = fallbackCopyText(code);
      if (!copied) return;

      const labelCopied = btn.getAttribute("data-label-copied") || "Copied";
      const labelCopy = btn.getAttribute("data-label-copy") || "Copy";
      btn.setAttribute("data-copied", "true");
      btn.textContent = labelCopied;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        btn.removeAttribute("data-copied");
        btn.textContent = labelCopy;
      }, 1800);
    });
  });
}

function bindDiagramInteractions(figure: HTMLElement) {
  const viewport = figure.querySelector<HTMLElement>(".doc-diagram-viewport");
  const stage = figure.querySelector<HTMLElement>(".doc-diagram-stage");
  const zoomIn = figure.querySelector<HTMLButtonElement>("[data-diagram-action='in']");
  const zoomOut = figure.querySelector<HTMLButtonElement>("[data-diagram-action='out']");
  const zoomReset = figure.querySelector<HTMLButtonElement>("[data-diagram-action='reset']");
  if (!viewport || !stage) return;

  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;

  const apply = () => {
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    if (zoomReset) zoomReset.textContent = `${Math.round(scale * 100)}%`;
    viewport.setAttribute("data-pannable", scale > 1 || tx !== 0 || ty !== 0 ? "true" : "false");
  };

  const clampScale = (next: number) => Math.min(3, Math.max(0.5, Math.round(next * 20) / 20));

  zoomIn?.addEventListener("click", () => {
    scale = clampScale(scale + 0.2);
    apply();
  });

  zoomOut?.addEventListener("click", () => {
    scale = clampScale(scale - 0.2);
    apply();
  });

  zoomReset?.addEventListener("click", () => {
    scale = 1;
    tx = 0;
    ty = 0;
    apply();
  });

  viewport.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.15 : -0.15;
      scale = clampScale(scale + delta);
      apply();
    },
    { passive: false },
  );

  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    originX = tx;
    originY = ty;
    viewport.setAttribute("data-dragging", "true");
    viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    tx = originX + (event.clientX - startX);
    ty = originY + (event.clientY - startY);
    apply();
  });

  const stopDrag = (event: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    viewport.removeAttribute("data-dragging");
    if (viewport.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
  };

  viewport.addEventListener("pointerup", stopDrag);
  viewport.addEventListener("pointercancel", stopDrag);
}

function prepareMermaidInput(raw: string): { code: string; labels?: Map<string, string>; isSankey?: boolean } {
  const lines = raw.split(/\r?\n/);
  const first = lines.findIndex(line => line.trim());
  const frontmatterEnd = lines[first]?.trim() === "---"
    ? lines.findIndex((line, i) => i > first && line.trim() === "---")
    : -1;
  const firstIdx = lines.findIndex((line, i) =>
    i > frontmatterEnd && line.trim() && !line.trim().startsWith("%%"),
  );
  if (firstIdx === -1) return { code: raw };
  const header = lines[firstIdx]!.trim();

  // Mermaid's sankey-beta Jison lexer only matches 7-bit ASCII [\x20-\x7E]; alias non-ASCII labels during layout.
  if (/^sankey(?:-beta)?\b/i.test(header)) {
    const labelToToken = new Map<string, string>();
    const tokenToLabel = new Map<string, string>();
    let seq = 1;
    const encodeCell = (cell: string) => {
      const clean = cell.trim().replace(/^"|"$/g, "").replace(/""/g, '"');
      let token = labelToToken.get(clean);
      if (!token) {
        const pad = "X".repeat(Math.max(0, clean.length * 2 - 6));
        token = `SK${seq++}_${pad}`;
        labelToToken.set(clean, token);
        tokenToLabel.set(token, clean);
      }
      return `"${token}"`;
    };
    const code = lines
      .map((line, idx) => {
        if (idx <= firstIdx) return line;
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("%%")) return line;
        const row = /^("(?:[^"]|"")*"|[^,"]+),\s*("(?:[^"]|"")*"|[^,"]+),\s*([^,]+)$/.exec(trimmed);
        if (!row || !Number.isFinite(Number(row[3]))) return line;
        return `${encodeCell(row[1]!)},${encodeCell(row[2]!)},${row[3]!.trim()}`;
      })
      .join("\n");
    return { code, labels: tokenToLabel, isSankey: true };
  }

  if (/^pie\b/i.test(header)) {
    return {
      code: lines.map((line) => line.replace(/^(\s*title\s+)"([^"]+)"\s*$/i, "$1$2")).join("\n"),
    };
  }

  return { code: raw };
}

function harmonizeSankeyColors(stage: HTMLElement) {
  for (const attr of ["fill", "stop-color", "stroke"] as const) {
    stage.querySelectorAll<SVGElement>(`[${attr}]`).forEach((node) => {
      const raw = node.getAttribute(attr)?.toLowerCase();
      if (raw && SANKEY_PALETTE_MAP[raw]) {
        node.setAttribute(attr, SANKEY_PALETTE_MAP[raw]);
      }
    });
  }
}

async function initMermaid() {
  const figures = Array.from(document.querySelectorAll<HTMLElement>("figure.doc-diagram"));
  if (!figures.length || !window.mermaid) return;

  window.mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    fontFamily: FONT_STACK,
    flowchart: {
      htmlLabels: false,
      curve: "basis",
      padding: 14,
      nodeSpacing: 34,
      rankSpacing: 42,
      useMaxWidth: true,
    },
    sequence: {
      actorMargin: 44,
      boxMargin: 10,
      messageMargin: 34,
      mirrorActors: false,
      useMaxWidth: true,
    },
    gantt: {
      barHeight: 24,
      barGap: 6,
      topPadding: 42,
      fontSize: 12,
      useMaxWidth: true,
    },
    pie: {
      textPosition: 0.72,
      useMaxWidth: true,
    },
    xyChart: {
      width: 660,
      height: 360,
      titleFontSize: 15,
      axisLabelFontSize: 12,
      axisTitleFontSize: 12,
    },
    themeVariables: {
      fontFamily: FONT_STACK,
      fontSize: "13px",
      background: "#ffffff",
      primaryColor: "#F2F5FF",
      primaryTextColor: "#0F172A",
      primaryBorderColor: "#93A8F4",
      secondaryColor: "#F8FAFC",
      secondaryTextColor: "#1E293B",
      secondaryBorderColor: "#CBD5E1",
      tertiaryColor: "#F8FAFF",
      tertiaryTextColor: "#334155",
      tertiaryBorderColor: "#E2E8F0",
      lineColor: "#7B8494",
      textColor: "#1E293B",
      mainBkg: "#F2F5FF",
      nodeBorder: "#93A8F4",
      clusterBkg: "#F8FAFC",
      clusterBorder: "#E2E8F0",
      defaultLinkColor: "#7B8494",
      titleColor: "#0F172A",
      edgeLabelBackground: "#FFFFFF",
      actorBkg: "#F2F5FF",
      actorBorder: "#93A8F4",
      actorTextColor: "#0F172A",
      actorLineColor: "#94A3B8",
      signalColor: "#475569",
      signalTextColor: "#0F172A",
      labelBoxBkgColor: "#F8FAFC",
      labelBoxBorderColor: "#E2E8F0",
      labelTextColor: "#334155",
      loopTextColor: "#334155",
      noteBkgColor: "#F5F7FF",
      noteBorderColor: "#C7D2FE",
      noteTextColor: "#1E3A8A",
      sectionBkgColor: "#F8FAFC",
      altSectionBkgColor: "#FFFFFF",
      sectionBkgColor2: "#F3F6FF",
      taskBkgColor: "#4F67E4",
      taskBorderColor: "#2945DB",
      taskTextColor: "#FFFFFF",
      taskTextLightColor: "#FFFFFF",
      taskTextDarkColor: "#1E293B",
      taskTextOutsideColor: "#1E293B",
      activeTaskBkgColor: "#2945DB",
      activeTaskBorderColor: "#1E36B0",
      doneTaskBkgColor: "#DCE3F2",
      doneTaskBorderColor: "#94A3B8",
      critBkgColor: "#1E3A8A",
      critBorderColor: "#172554",
      gridColor: "#E2E8F0",
      todayLineColor: "#2945DB",
      pie1: "#2945DB",
      pie2: "#5B73E8",
      pie3: "#334155",
      pie4: "#93A8F4",
      pie5: "#64748B",
      pie6: "#0284C7",
      pie7: "#C7D2FE",
      pie8: "#CBD5E1",
      pieTitleTextSize: "15px",
      pieTitleTextColor: "#0F172A",
      pieSectionTextSize: "12px",
      pieSectionTextColor: "#FFFFFF",
      pieLegendTextSize: "12px",
      pieLegendTextColor: "#334155",
      pieStrokeColor: "#FFFFFF",
      pieStrokeWidth: "2px",
      pieOuterStrokeWidth: "0px",
      pieOpacity: "1",
      quadrant1Fill: "#EEF2FF",
      quadrant2Fill: "#F8FAFC",
      quadrant3Fill: "#F6F6F8",
      quadrant4Fill: "#F5F7FF",
      quadrant1TextFill: "#1E36B0",
      quadrant2TextFill: "#334155",
      quadrant3TextFill: "#64748B",
      quadrant4TextFill: "#475569",
      quadrantPointFill: "#2945DB",
      quadrantPointTextFill: "#0F172A",
      quadrantXAxisTextFill: "#475569",
      quadrantYAxisTextFill: "#475569",
      quadrantInternalBorderStrokeFill: "#E2E8F0",
      quadrantExternalBorderStrokeFill: "#CBD5E1",
      xyChart: {
        backgroundColor: "transparent",
        titleColor: "#0F172A",
        xAxisTitleColor: "#475569",
        xAxisLabelColor: "#475569",
        xAxisTickColor: "#CBD5E1",
        xAxisLineColor: "#CBD5E1",
        yAxisTitleColor: "#475569",
        yAxisLabelColor: "#475569",
        yAxisTickColor: "#CBD5E1",
        yAxisLineColor: "#CBD5E1",
        plotColorPalette: "#2945DB,#334155,#5B73E8,#93A8F4,#1E36B0",
      },
    },
  });

  for (const [index, figure] of figures.entries()) {
    const sourceEl = figure.querySelector<HTMLElement>(".doc-mermaid-source");
    const stage = figure.querySelector<HTMLElement>(".doc-diagram-stage");
    if (!sourceEl || !stage) continue;
    const rawCode = (sourceEl.textContent ?? "").trim();
    if (!rawCode) continue;
    const { code, labels, isSankey } = prepareMermaidInput(rawCode);
    const renderId = `doc-mmd-${index}`;
    try {
      const { svg } = await window.mermaid.render(renderId, code);
      stage.innerHTML = svg;
      if (labels) {
        const textNodes = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
        while (textNodes.nextNode()) {
          const node = textNodes.currentNode;
          node.nodeValue = node.nodeValue?.replace(/SK\d+_X*/g, token => labels.get(token) ?? token) ?? "";
        }
      }
      if (isSankey) {
        harmonizeSankeyColors(stage);
      }
      const svgEl = stage.querySelector<SVGSVGElement>("svg");
      if (svgEl) {
        svgEl.removeAttribute("height");
        svgEl.style.maxWidth = "100%";
        svgEl.style.height = "auto";
      }
      figure.setAttribute("data-rendered", "true");
      bindDiagramInteractions(figure);
    } catch {
      document.getElementById(`d${renderId}`)?.remove();
      document.getElementById(renderId)?.remove();
      figure.setAttribute("data-rendered", "error");
      const message = document.createElement("figcaption");
      message.textContent = document.documentElement.lang === "zh" ? "图表未能显示，请检查下方 Mermaid 源码。" : "Diagram could not be displayed. Check the Mermaid source below.";
      figure.prepend(message);
    }
  }
}

function boot() {
  document.documentElement.dataset.docRuntime = "v1";
  initMobileSheet();
  initScrollspy();
  initCodeCopy();
  void initMermaid();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}

export {};
