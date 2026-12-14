const FENCE_OPEN_RE = /^[ ]{0,3}(`{3,}|~{3,})/;
const REF_LINK_DEF_RE = /^[ ]{0,3}\[[^\]]+\]:[ \t]*(?:<[^\s>]+>|[^\s]+)/;
const AUTOLINK_RE = /^<https?:\/\/[^\s<>]+>/i;
const BARE_URL_START_RE = /^https?:\/\//i;
const ASCII_WORD_RE = /[A-Za-z0-9_]/;
const URL_STOP_RE = /[\s<>[\]{}"'`|\\^\u2000-\u206F\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
const TRAILING_PUNCT_RE = /[.,;:!?*_~]$/;

function findClosingBackticks(text: string, start: number, tickLen: number): number {
  let i = start;
  while (i < text.length) {
    if (text[i] === "`") {
      let run = 0;
      while (i + run < text.length && text[i + run] === "`") run += 1;
      if (run === tickLen) return i + run;
      i += run;
      continue;
    }
    i += 1;
  }
  return -1;
}

function findFenceEnd(text: string, start: number, fenceChar: string, fenceLen: number): number {
  const firstNewline = text.indexOf("\n", start);
  if (firstNewline === -1) return text.length;
  let pos = firstNewline + 1;
  const closeRe = new RegExp(`^[ ]{0,3}${fenceChar}{${fenceLen},}[ \\t]*$`);
  while (pos < text.length) {
    const nextNewline = text.indexOf("\n", pos);
    const lineEnd = nextNewline === -1 ? text.length : nextNewline;
    const line = text.slice(pos, lineEnd).replace(/\r$/, "");
    if (closeRe.test(line)) {
      return nextNewline === -1 ? text.length : nextNewline + 1;
    }
    if (nextNewline === -1) return text.length;
    pos = nextNewline + 1;
  }
  return text.length;
}

function findInlineLinkEnd(text: string, openBracket: number): number {
  let i = openBracket + 1;
  let bracketDepth = 1;
  while (i < text.length && bracketDepth > 0) {
    const ch = text[i]!;
    if (ch === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === "`") {
      let run = 0;
      while (i + run < text.length && text[i + run] === "`") run += 1;
      const close = findClosingBackticks(text, i + run, run);
      if (close !== -1) {
        i = close;
        continue;
      }
      i += run;
      continue;
    }
    if (ch === "\n" && text[i + 1] === "\n") return -1;
    if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth -= 1;
    i += 1;
  }
  if (bracketDepth !== 0 || text[i] !== "(") return -1;

  i += 1;
  while (i < text.length && (text[i] === " " || text[i] === "\t")) i += 1;
  if (i >= text.length) return -1;

  if (text[i] === "<") {
    i += 1;
    while (i < text.length && text[i] !== ">" && text[i] !== "\n") {
      if (text[i] === "\\" && i + 1 < text.length) {
        i += 2;
        continue;
      }
      i += 1;
    }
    if (text[i] !== ">") return -1;
    i += 1;
  } else {
    let parenDepth = 0;
    while (i < text.length) {
      const ch = text[i]!;
      if (ch === "\\" && i + 1 < text.length) {
        i += 2;
        continue;
      }
      if (ch === "\n" && text[i + 1] === "\n") return -1;
      if (ch === " " || ch === "\t" || ch === "\n") break;
      if (ch === "(") parenDepth += 1;
      else if (ch === ")") {
        if (parenDepth === 0) return i + 1;
        parenDepth -= 1;
      }
      i += 1;
    }
  }

  // Optional title before closing `)`.
  let parenDepth = 0;
  let quote: string | null = null;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === "\n" && text[i + 1] === "\n") return -1;
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")") {
      if (parenDepth === 0) return i + 1;
      parenDepth -= 1;
    }
    i += 1;
  }
  return -1;
}

function scanBareUrl(text: string, start: number): string | null {
  let end = start;
  while (end < text.length && !URL_STOP_RE.test(text[end]!)) end += 1;
  let candidate = text.slice(start, end);

  let changed = true;
  while (changed && candidate.length > 0) {
    changed = false;
    while (TRAILING_PUNCT_RE.test(candidate)) {
      candidate = candidate.slice(0, -1);
      changed = true;
    }
    while (candidate.endsWith(")")) {
      let openCount = 0;
      let closeCount = 0;
      for (const ch of candidate) {
        if (ch === "(") openCount += 1;
        else if (ch === ")") closeCount += 1;
      }
      if (closeCount > openCount) {
        candidate = candidate.slice(0, -1);
        changed = true;
      } else {
        break;
      }
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".") && parsed.hostname !== "localhost") return null;
    return candidate;
  } catch {
    return null;
  }
}

/**
 * Wrap bare `http(s)://` URLs in standard Markdown links (`[url](url)`) before
 * sending to Slack `markdown_text` / `markdown` blocks.
 *
 * Slack's native Markdown parser reliably renders `[label](url)` even directly
 * adjacent to CJK full-width punctuation (e.g. `：https://...，`), whereas bare
 * URLs touching CJK punctuation degrade to unclickable plain text.
 */
export function linkifySlackMarkdown(markdown: string): string {
  if (!markdown || !/https?:\/\//i.test(markdown)) {
    return markdown;
  }

  const out: string[] = [];
  let i = 0;

  while (i < markdown.length) {
    const atLineStart = i === 0 || markdown[i - 1] === "\n";

    if (atLineStart) {
      const rest = markdown.slice(i);
      const fenceMatch = FENCE_OPEN_RE.exec(rest);
      if (fenceMatch) {
        const fence = fenceMatch[1]!;
        const lineEndIdx = markdown.indexOf("\n", i);
        const firstLine = markdown.slice(i, lineEndIdx === -1 ? markdown.length : lineEndIdx);
        const info = firstLine.slice(fenceMatch[0].length);
        // CommonMark forbids backticks in a backtick fence info string.
        if (fence[0] !== "`" || !info.includes("`")) {
          const end = findFenceEnd(markdown, i, fence[0]!, fence.length);
          out.push(markdown.slice(i, end));
          i = end;
          continue;
        }
      }

      const refMatch = REF_LINK_DEF_RE.exec(rest);
      if (refMatch) {
        out.push(refMatch[0]);
        i += refMatch[0].length;
        continue;
      }
    }

    const ch = markdown[i]!;

    if (ch === "`") {
      let run = 0;
      while (i + run < markdown.length && markdown[i + run] === "`") run += 1;
      const close = findClosingBackticks(markdown, i + run, run);
      if (close !== -1) {
        out.push(markdown.slice(i, close));
        i = close;
      } else {
        out.push(markdown.slice(i, i + run));
        i += run;
      }
      continue;
    }

    if (ch === "[") {
      const linkEnd = findInlineLinkEnd(markdown, i);
      if (linkEnd !== -1) {
        out.push(markdown.slice(i, linkEnd));
        i = linkEnd;
        continue;
      }
      out.push(ch);
      i += 1;
      continue;
    }

    if (ch === "<") {
      const autoMatch = AUTOLINK_RE.exec(markdown.slice(i));
      if (autoMatch) {
        out.push(autoMatch[0]);
        i += autoMatch[0].length;
        continue;
      }
      out.push(ch);
      i += 1;
      continue;
    }

    if (
      (ch === "h" || ch === "H") &&
      BARE_URL_START_RE.test(markdown.slice(i)) &&
      (i === 0 || !ASCII_WORD_RE.test(markdown[i - 1]!))
    ) {
      const url = scanBareUrl(markdown, i);
      if (url) {
        const destination = url.replace(/\(/g, "%28").replace(/\)/g, "%29");
        out.push(`[${url}](${destination})`);
        i += url.length;
        continue;
      }
    }

    out.push(ch);
    i += 1;
  }

  return out.join("");
}
