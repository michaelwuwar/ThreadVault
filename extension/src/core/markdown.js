/**
 * High-precision DOM-to-Markdown converter tailored for AI chat outputs.
 * Preserves fenced code blocks with language identifiers, KaTeX/LaTeX math,
 * nested lists, GitHub-flavored tables, blockquotes, links and headings,
 * while stripping copy buttons, feedback toolbars and hidden SR chrome.
 */

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "BUTTON",
  "SVG",
  "CANVAS",
  "IFRAME",
  "NAV",
  "TEMPLATE",
]);

const SKIP_CLASS_RE =
  /\b(copy-button|copy-code|feedback|action-bar|sr-only|visually-hidden|toolbar|tooltip|citation-pill-btn)\b/i;

function isSkippedElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (SKIP_TAGS.has(el.tagName)) return true;
  const cls = typeof el.className === "string" ? el.className : "";
  if (SKIP_CLASS_RE.test(cls)) return true;
  if (el.getAttribute && el.getAttribute("aria-hidden") === "true" && !cls.includes("katex")) {
    return true;
  }
  return false;
}

function detectCodeLanguage(preEl, codeEl) {
  const candidates = [
    codeEl?.className || "",
    preEl?.className || "",
    codeEl?.getAttribute?.("data-language") || "",
    preEl?.getAttribute?.("data-language") || "",
  ].join(" ");

  const m = candidates.match(/\b(?:language-|lang-)([a-z0-9_+#.-]+)/i);
  if (m) return m[1].toLowerCase();

  // Check preceding header span common in ChatGPT / Claude / DeepSeek code blocks
  const header = preEl?.querySelector?.(".code-block-header, [class*='header'] span, div > span");
  if (header && header.textContent) {
    const label = header.textContent.trim().toLowerCase();
    if (/^[a-z][a-z0-9_+#.-]{0,18}$/.test(label) && label !== "copy" && label !== "code") {
      return label;
    }
  }
  return "";
}

function extractMath(el) {
  // KaTeX stores original LaTeX inside <annotation encoding="application/x-tex">
  const ann = el.querySelector?.('annotation[encoding="application/x-tex"], annotation');
  if (ann && ann.textContent) {
    const tex = ann.textContent.trim();
    const isDisplay =
      el.classList?.contains("katex-display") ||
      el.tagName === "MATH" && el.getAttribute?.("display") === "block" ||
      el.closest?.(".katex-display");
    return isDisplay ? `\n\n$$\n${tex}\n$$\n\n` : `$${tex}$`;
  }
  return null;
}

function serializeTable(tableEl) {
  const rows = [];
  const trs = tableEl.querySelectorAll ? Array.from(tableEl.querySelectorAll("tr")) : [];
  for (const tr of trs) {
    const cells = Array.from(tr.children || [])
      .filter((c) => c.tagName === "TH" || c.tagName === "TD")
      .map((c) =>
        nodeToMarkdown(c, { inline: true })
          .replace(/\s+/g, " ")
          .replace(/\|/g, "\\|")
          .trim()
      );
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return "";
  const colCount = Math.max(...rows.map((r) => r.length));
  const padRow = (r) => {
    const out = r.slice();
    while (out.length < colCount) out.push("");
    return `| ${out.join(" | ")} |`;
  };
  const header = padRow(rows[0]);
  const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
  const body = rows.slice(1).map(padRow);
  return `\n\n${[header, sep, ...body].join("\n")}\n\n`;
}

function childrenToMarkdown(node, ctx) {
  let out = "";
  const kids = node.childNodes ? Array.from(node.childNodes) : [];
  for (const child of kids) {
    out += nodeToMarkdown(child, ctx);
  }
  return out;
}

export function nodeToMarkdown(node, ctx = {}) {
  if (!node) return "";
  if (node.nodeType === 3) {
    const text = node.nodeValue || "";
    return ctx.pre ? text : text.replace(/\u00a0/g, " ");
  }
  if (node.nodeType !== 1) return "";
  if (isSkippedElement(node)) return "";

  const tag = node.tagName;
  const cls = typeof node.className === "string" ? node.className : "";

  // KaTeX / MathML handling
  if (cls.includes("katex") || tag === "MATH") {
    const tex = extractMath(node);
    if (tex !== null) return tex;
  }

  if (tag === "BR") return ctx.inline ? " " : "  \n";
  if (tag === "HR") return "\n\n---\n\n";

  if (tag === "PRE") {
    const codeEl = node.querySelector?.("code") || node;
    const lang = detectCodeLanguage(node, codeEl);
    const raw = (codeEl.textContent || "").replace(/\r\n/g, "\n").replace(/\n+$/, "");
    const fence = raw.includes("```") ? "````" : "```";
    return `\n\n${fence}${lang}\n${raw}\n${fence}\n\n`;
  }

  if (tag === "CODE") {
    const raw = (node.textContent || "").replace(/\r\n/g, " ");
    if (!raw) return "";
    const tick = raw.includes("`") ? "``" : "`";
    const pad = raw.startsWith("`") || raw.endsWith("`") ? " " : "";
    return `${tick}${pad}${raw}${pad}${tick}`;
  }

  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    const inner = childrenToMarkdown(node, { ...ctx, inline: true }).trim();
    return inner ? `\n\n${"#".repeat(level)} ${inner}\n\n` : "";
  }

  if (tag === "STRONG" || tag === "B") {
    const inner = childrenToMarkdown(node, ctx).trim();
    return inner ? `**${inner}**` : "";
  }

  if (tag === "EM" || tag === "I") {
    const inner = childrenToMarkdown(node, ctx).trim();
    return inner ? `*${inner}*` : "";
  }

  if (tag === "DEL" || tag === "S") {
    const inner = childrenToMarkdown(node, ctx).trim();
    return inner ? `~~${inner}~~` : "";
  }

  if (tag === "A") {
    const href = (node.getAttribute?.("href") || "").trim();
    const label = childrenToMarkdown(node, { ...ctx, inline: true }).trim() || href;
    if (!href || href.startsWith("javascript:")) return label;
    return `[${label}](${href})`;
  }

  if (tag === "IMG") {
    const src = (node.getAttribute?.("src") || "").trim();
    const alt = (node.getAttribute?.("alt") || "image").trim();
    return src && !src.startsWith("data:") ? `![${alt}](${src})` : "";
  }

  if (tag === "BLOCKQUOTE") {
    const inner = childrenToMarkdown(node, ctx).trim();
    if (!inner) return "";
    const quoted = inner
      .split("\n")
      .map((line) => (line.trim() ? `> ${line}` : ">"))
      .join("\n");
    return `\n\n${quoted}\n\n`;
  }

  if (tag === "UL" || tag === "OL") {
    const depth = ctx.listDepth || 0;
    const indent = "  ".repeat(depth);
    let idx = Number(node.getAttribute?.("start") || 1);
    const items = [];
    for (const child of Array.from(node.children || [])) {
      if (child.tagName !== "LI") continue;
      const prefix = tag === "OL" ? `${idx++}. ` : "- ";
      const content = childrenToMarkdown(child, { ...ctx, listDepth: depth + 1 })
        .trim()
        .replace(/\n{2,}/g, `\n${indent}  `);
      if (content) items.push(`${indent}${prefix}${content}`);
    }
    return items.length ? `\n\n${items.join("\n")}\n\n` : "";
  }

  if (tag === "TABLE") {
    return serializeTable(node);
  }

  if (tag === "P") {
    const inner = childrenToMarkdown(node, ctx).trim();
    return inner ? `\n\n${inner}\n\n` : "";
  }

  const inner = childrenToMarkdown(node, ctx);
  if (tag === "DIV" || tag === "SECTION" || tag === "ARTICLE") {
    return inner.trim() ? `\n${inner}\n` : "";
  }
  return inner;
}

export function cleanMarkdown(raw) {
  return String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function htmlElementToMarkdown(el) {
  if (!el) return "";
  return cleanMarkdown(nodeToMarkdown(el, {}));
}
