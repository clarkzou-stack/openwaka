/**
 * Trusted page shell for rendered Waka Markdown docs. Runs AFTER rehype-sanitize, alongside the other trusted
 * transforms, and builds plain hast (no user HTML). All ids here use the reserved `doc-` prefix; headings use
 * `h-*` and footnotes `user-content-fn*`, so the collision registry can reject any overlap.
 *
 * Contents entries must come from the collision-checked heading pass: h2/h3 with an `h-*` id, never the
 * footnote label (section.footnotes > h2#footnote-label.sr-only). Render contents only when entries.length > 1.
 */
export type HastProperties = Record<string, unknown>;

export type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  url?: string;
  identifier?: string;
  children?: HastNode[];
  properties?: HastProperties;
  position?: { start: { line: number; column: number } };
};

export type DocLocale = "zh" | "en" | "pt-BR" | "de";
export type TocEntry = { id: string; text: string; depth: 2 | 3 };
export type RenderedAttachment = { name: string; size: number; href: string };

type Labels = {
  contents: string;
  closeContents: string;
  attachments: string;
  attachmentCount: (count: number) => string;
  download: string;
  downloadLabel: (name: string, size: string) => string;
};

const LABELS: Record<DocLocale, Labels> = {
  zh: {
    contents: "目录",
    closeContents: "关闭目录",
    attachments: "附件",
    attachmentCount: (count) => `${count} 个文件`,
    download: "下载",
    downloadLabel: (name, size) => `下载 ${name}（${size}）`,
  },
  "pt-BR": {
    contents: "Sumário",
    closeContents: "Fechar sumário",
    attachments: "Anexos",
    attachmentCount: (count) => (count === 1 ? "1 arquivo" : `${count} arquivos`),
    download: "Baixar",
    downloadLabel: (name, size) => `Baixar ${name} (${size})`,
  },
  de: {
    contents: "Inhalt",
    closeContents: "Inhalt schließen",
    attachments: "Anhänge",
    attachmentCount: (count) => (count === 1 ? "1 Datei" : `${count} Dateien`),
    download: "Herunterladen",
    downloadLabel: (name, size) => `${name} herunterladen (${size})`,
  },
  en: {
    contents: "Contents",
    closeContents: "Close contents",
    attachments: "Attachments",
    attachmentCount: (count) => (count === 1 ? "1 file" : `${count} files`),
    download: "Download",
    downloadLabel: (name, size) => `Download ${name} (${size})`,
  },
};

function attachmentBadge(name: string): string {
  const idx = name.lastIndexOf(".");
  if (idx <= 0 || idx === name.length - 1) return "FILE";
  const ext = name.slice(idx + 1);
  return /^[A-Za-z0-9]{1,6}$/.test(ext) ? ext.toUpperCase() : "FILE";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function h(tagName: string, properties: HastProperties, children: HastNode[] = []): HastNode {
  return { type: "element", tagName, properties, children };
}

const text = (value: string): HastNode => ({ type: "text", value });

/** 24px soft-rounded hairline icons matching the Craft / Notion card geometry. Decorative only. */
function icon(className: string, paths: string[], rect = false): HastNode {
  return h(
    "svg",
    {
      className: ["doc-toc-icon", className],
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      ariaHidden: "true",
      focusable: "false",
    },
    [...(rect ? [h("rect", { x: 3.5, y: 4, width: 17, height: 16, rx: 3 })] : []), ...paths.map((d) => h("path", { d }))],
  );
}

const LIST = ["M4 7h16", "M4 12h11", "M4 17h14"];
const PANEL_CLOSE = ["M9.5 4v16", "M15.5 14.5L13 12l2.5-2.5"];
const CLOSE = ["M17 7L7 17", "M7 7l10 10"];
const PAPERCLIP = ["M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"];
const DOWNLOAD = ["M12 4v11", "M7.5 11.5L12 16l4.5-4.5", "M5 20h14"];

function attachmentsSection(locale: DocLocale, attachments: RenderedAttachment[]): HastNode {
  const labels = LABELS[locale];
  return h("section", { className: ["doc-attachments"], id: "doc-attachments", ariaLabelledBy: "doc-attachments-heading" }, [
    h("div", { className: ["doc-attachments-head"] }, [
      h("div", { className: ["doc-attachments-title-wrap"] }, [
        icon("doc-attachments-icon", PAPERCLIP),
        h("span", { className: ["doc-attachments-title"], id: "doc-attachments-heading" }, [text(labels.attachments)]),
      ]),
      h("span", { className: ["doc-attachments-count"] }, [text(labels.attachmentCount(attachments.length))]),
    ]),
    h(
      "ul",
      { className: ["doc-attachments-list"] },
      attachments.map((item) => {
        const sizeLabel = formatBytes(item.size);
        return h("li", { className: ["doc-attachment-item"] }, [
          h(
            "a",
            {
              className: ["doc-attachment-link"],
              href: item.href,
              "data-doc-attachment": item.name,
              ariaLabel: labels.downloadLabel(item.name, sizeLabel),
            },
            [
              h("span", { className: ["doc-attachment-main"] }, [
                h("span", { className: ["doc-attachment-badge"], ariaHidden: "true" }, [text(attachmentBadge(item.name))]),
                h("span", { className: ["doc-attachment-name"] }, [text(item.name)]),
              ]),
              h("span", { className: ["doc-attachment-meta"] }, [
                h("span", { className: ["doc-attachment-size"] }, [text(sizeLabel)]),
                h("span", { className: ["doc-attachment-action"], ariaHidden: "true" }, [
                  icon("doc-attachment-download-icon", DOWNLOAD),
                  h("span", {}, [text(labels.download)]),
                ]),
              ]),
            ],
          ),
        ]);
      }),
    ),
  ]);
}

function tocList(entries: TocEntry[]): HastNode {
  return h(
    "ul",
    { className: ["doc-toc-list"] },
    entries.map((entry) =>
      h("li", { className: [entry.depth === 2 ? "toc-item" : "toc-sub"] }, [h("a", { href: `#${entry.id}` }, [text(entry.text)])]),
    ),
  );
}

/**
 * Returns the complete <body> children. `article` is the sanitized, already-transformed prose tree.
 * `progress` is optional: a 2px reading-progress bar that only appears where CSS scroll-driven animations exist.
 */
export function docBody(input: {
  locale: DocLocale;
  toc: TocEntry[];
  article: HastNode[];
  attachments?: RenderedAttachment[];
  progress?: boolean;
}): {
  bodyClassName: string[];
  children: HastNode[];
} {
  const labels = LABELS[input.locale];
  const hasToc = input.toc.length > 1;
  const children: HastNode[] = [];

  if (input.progress !== false) children.push(h("div", { className: ["doc-progress"], ariaHidden: "true" }));

  if (hasToc) {
    // Desktop (>=1024px): floating column, open by default, collapsed/expanded natively with the summary.
    children.push(
      h("details", { className: ["doc-toc-desktop"], open: true }, [
        h("summary", { className: ["doc-toc-toggle"] }, [
          icon("doc-toc-icon-open", PANEL_CLOSE, true),
          icon("doc-toc-icon-closed", LIST),
          h("span", {}, [text(labels.contents)]),
        ]),
        h("nav", { className: ["doc-toc-nav"], ariaLabel: labels.contents }, [tocList(input.toc)]),
      ]),
    );
    // Narrow (<1024px): the sheet opens with #doc-contents and closes when any other fragment becomes the target,
    // including every contents link. #doc-close intentionally matches no element, so closing does not scroll.
    children.push(
      h("div", { className: ["doc-toc-sheet"], id: "doc-contents", role: "dialog", ariaModal: "true", ariaLabel: labels.contents }, [
        h("a", { className: ["doc-toc-backdrop"], href: "#doc-close", tabIndex: -1, ariaHidden: "true" }),
        h("div", { className: ["doc-toc-panel"] }, [
          h("div", { className: ["doc-toc-panel-head"] }, [
            h("span", {}, [text(labels.contents)]),
            h("a", { className: ["doc-toc-close"], href: "#doc-close", ariaLabel: labels.closeContents }, [icon("doc-toc-icon-x", CLOSE)]),
          ]),
          h("nav", { className: ["doc-toc-nav"], ariaLabel: labels.contents }, [tocList(input.toc)]),
        ]),
      ]),
      // Must come after the sheet: `.doc-toc-sheet:target ~ .doc-toc-open` hides it while the sheet is open.
      h("a", { className: ["doc-toc-open"], href: "#doc-contents" }, [icon("doc-toc-icon-list", LIST), h("span", {}, [text(labels.contents)])]),
    );
  }

  const articleChildren = [...input.article];
  if (input.attachments?.length) {
    const section = attachmentsSection(input.locale, input.attachments);
    const firstElementIdx = articleChildren.findIndex((node) => node.type === "element");
    if (firstElementIdx !== -1 && articleChildren[firstElementIdx]?.tagName === "h1") {
      articleChildren.splice(firstElementIdx + 1, 0, section);
    } else {
      articleChildren.unshift(section);
    }
  }

  // Must come after the desktop <details>: `.doc-toc-desktop:not([open]) ~ .doc-main` recenters the text.
  children.push(h("main", { className: ["doc-main"] }, [h("article", { className: ["prose", "doc-article"] }, articleChildren)]));

  return { bodyClassName: hasToc ? ["doc", "doc-has-toc"] : ["doc"], children };
}
