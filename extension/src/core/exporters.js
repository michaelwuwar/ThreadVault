/**
 * Export formatters for ThreadVault:
 *  - Free:  Full Clean Markdown (.md)
 *  - Pro:   Selective Turn Export, Obsidian/Notion YAML Frontmatter,
 *           Clean Print/PDF Standalone HTML (3 themes, zero code-block clipping),
 *           Structured JSON Archive, and NotebookLM Clean Source Pack.
 */

export function slugifyFilename(title, fallback = "ai-thread") {
  const cleaned = String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function filterTurns(conversation, selectedIds) {
  if (!selectedIds || !selectedIds.length) return conversation.turns;
  const set = new Set(selectedIds);
  return conversation.turns.filter((t) => set.has(t.id));
}

function escapeYaml(val) {
  const s = String(val ?? "").replace(/\r?\n/g, " ").trim();
  if (/[:#[\]{}&*!|>'"%@`]|^\s|\s$/.test(s) || !s) {
    return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return s;
}

export function buildFrontmatter(conversation, turns, options = {}) {
  const tags = (options.tags || ["ai-chat", conversation.platform.id])
    .map((t) => String(t).trim().replace(/^#/, ""))
    .filter(Boolean);
  const lines = [
    "---",
    `title: ${escapeYaml(conversation.title)}`,
    `source: ${escapeYaml(conversation.platform.name)}`,
    `url: ${escapeYaml(conversation.url)}`,
    `exported_at: ${escapeYaml(conversation.exportedAt)}`,
    `turns: ${turns.length}`,
  ];
  if (options.folder) {
    lines.push(`folder: ${escapeYaml(options.folder)}`);
  }
  lines.push("tags:");
  for (const tag of tags) {
    lines.push(`  - ${escapeYaml(tag)}`);
  }
  lines.push("---", "");
  return lines.join("\n");
}

export function exportMarkdown(conversation, options = {}) {
  const turns = filterTurns(conversation, options.selectedIds);
  const parts = [];

  if (options.includeFrontmatter) {
    parts.push(buildFrontmatter(conversation, turns, options));
  }

  parts.push(`# ${conversation.title}`);
  parts.push(
    `> Source: **${conversation.platform.name}** · Exported: ${conversation.exportedAt.slice(0, 16).replace("T", " ")} UTC · Turns: ${turns.length}`
  );
  if (conversation.url) {
    parts.push(`> Original Thread: ${conversation.url}`);
  }
  parts.push("");

  for (const turn of turns) {
    const label = turn.role === "user" ? "## Prompt" : `## ${conversation.platform.name}`;
    parts.push(`${label} (#${turn.index})`);
    parts.push("");
    parts.push(turn.markdown);
    parts.push("");
    parts.push("---");
    parts.push("");
  }

  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function exportJSON(conversation, options = {}) {
  const turns = filterTurns(conversation, options.selectedIds).map((t) => ({
    id: t.id,
    index: t.index,
    role: t.role,
    summary: t.summary,
    markdown: t.markdown,
  }));
  return JSON.stringify(
    {
      schema: "threadvault.export.v1",
      title: conversation.title,
      platform: conversation.platform,
      url: conversation.url,
      exportedAt: conversation.exportedAt,
      turnCount: turns.length,
      turns,
    },
    null,
    2
  );
}

export function exportNotebookLMPack(conversation, options = {}) {
  const turns = filterTurns(conversation, options.selectedIds);
  const lines = [
    `SOURCE TITLE: ${conversation.title}`,
    `PLATFORM: ${conversation.platform.name}`,
    `CAPTURED AT: ${conversation.exportedAt}`,
    conversation.url ? `REFERENCE URL: ${conversation.url}` : "",
    "",
    "================================================================",
    "",
  ].filter((x) => x !== null);

  for (const turn of turns) {
    const speaker = turn.role === "user" ? "QUESTION" : "ANSWER";
    lines.push(`[${speaker} ${turn.index}]`);
    lines.push(turn.markdown);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBasicMarkdownToHtml(md) {
  const blocks = [];
  const codeBlocks = [];
  let text = String(md || "").replace(/```([a-z0-9_+#.-]*)\n([\s\S]*?)```/gi, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(
      `<pre class="tv-code"><div class="tv-code-lang">${escapeHtml(lang || "code")}</div><code>${escapeHtml(code.replace(/\n$/, ""))}</code></pre>`
    );
    return `\n@@CODE_${idx}@@\n`;
  });

  const chunks = text.split(/\n{2,}/);
  for (const rawChunk of chunks) {
    const chunk = rawChunk.trim();
    if (!chunk) continue;
    const codeMatch = chunk.match(/^@@CODE_(\d+)@@$/);
    if (codeMatch) {
      blocks.push(codeBlocks[Number(codeMatch[1])]);
      continue;
    }
    const hMatch = chunk.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const lvl = Math.min(6, hMatch[1].length + 1);
      blocks.push(`<h${lvl}>${inlineMd(hMatch[2])}</h${lvl}>`);
      continue;
    }
    if (chunk === "---") {
      blocks.push("<hr/>");
      continue;
    }
    if (chunk.split("\n").every((l) => /^-\s+/.test(l.trim()))) {
      const items = chunk
        .split("\n")
        .map((l) => `<li>${inlineMd(l.trim().replace(/^-\s+/, ""))}</li>`)
        .join("");
      blocks.push(`<ul>${items}</ul>`);
      continue;
    }
    if (chunk.split("\n").every((l) => /^>\s?/.test(l.trim()))) {
      const body = chunk
        .split("\n")
        .map((l) => inlineMd(l.trim().replace(/^>\s?/, "")))
        .join("<br/>");
      blocks.push(`<blockquote>${body}</blockquote>`);
      continue;
    }
    blocks.push(`<p>${inlineMd(chunk).replace(/\n/g, "<br/>")}</p>`);
  }
  return blocks.join("\n");
}

function inlineMd(s) {
  let out = escapeHtml(s);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return out;
}

const PRINT_THEMES = {
  light: { bg: "#ffffff", surface: "#f8fafc", ink: "#0f172a", mute: "#475569", accent: "#0f766e", border: "#e2e8f0" },
  paper: { bg: "#fbf8f1", surface: "#f3ede0", ink: "#1f1d1a", mute: "#5c564c", accent: "#9a3412", border: "#e3d9c6" },
  mono: { bg: "#ffffff", surface: "#f4f4f5", ink: "#111111", mute: "#52525b", accent: "#18181b", border: "#d4d4d8" },
};

export function exportPrintHtml(conversation, options = {}) {
  const turns = filterTurns(conversation, options.selectedIds);
  const theme = PRINT_THEMES[options.theme] || PRINT_THEMES.light;
  const tocItems = turns
    .filter((t) => t.role === "user")
    .map((t) => `<li><a href="#${t.id}">${escapeHtml(t.summary)}</a></li>`)
    .join("");

  const turnHtml = turns
    .map(
      (t) => `
    <section class="tv-turn tv-role-${t.role}" id="${t.id}">
      <div class="tv-turn-head">
        <span class="tv-badge">${t.role === "user" ? "Prompt" : escapeHtml(conversation.platform.name)}</span>
        <span class="tv-idx">#${t.index}</span>
      </div>
      <div class="tv-turn-body">${renderBasicMarkdownToHtml(t.markdown)}</div>
    </section>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(conversation.title)} — ThreadVault Export</title>
<style>
  :root { --bg:${theme.bg}; --surface:${theme.surface}; --ink:${theme.ink}; --mute:${theme.mute}; --accent:${theme.accent}; --border:${theme.border}; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.68 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  .wrap { max-width: 820px; margin: 0 auto; padding: 36px 24px 72px; }
  header { border-bottom: 2px solid var(--border); padding-bottom: 18px; margin-bottom: 24px; }
  header h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.25; }
  .meta { color: var(--mute); font-size: 13px; display: flex; flex-wrap: wrap; gap: 14px; }
  .print-bar { margin-top: 14px; }
  .print-btn { background: var(--accent); color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer; }
  .toc { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px 18px; margin-bottom: 24px; }
  .toc h2 { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: var(--mute); }
  .toc ol { margin: 0; padding-left: 18px; font-size: 13.5px; }
  .toc a { color: var(--ink); text-decoration: none; }
  .tv-turn { border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; margin-bottom: 16px; break-inside: avoid-page; }
  .tv-role-user { background: var(--surface); }
  .tv-turn-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .tv-badge { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--accent); }
  .tv-idx { font-size: 12px; color: var(--mute); }
  .tv-turn-body p { margin: 0 0 10px; }
  .tv-turn-body p:last-child { margin-bottom: 0; }
  .tv-turn-body code { background: rgba(15,23,42,.06); padding: 1px 5px; border-radius: 4px; font-family: ui-monospace,SFMono-Regular,Consolas,monospace; font-size: 13px; }
  pre.tv-code { background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 12px 14px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; font-size: 13px; line-height: 1.5; }
  pre.tv-code code { background: none; color: inherit; padding: 0; }
  .tv-code-lang { font-size: 11px; text-transform: uppercase; color: #94a3b8; margin-bottom: 6px; font-family: ui-monospace,monospace; }
  blockquote { margin: 10px 0; padding: 6px 14px; border-left: 3px solid var(--accent); color: var(--mute); }
  @media print {
    .print-bar { display: none; }
    .wrap { padding: 0; max-width: 100%; }
    pre.tv-code { background: #f1f5f9 !important; color: #0f172a !important; border: 1px solid #cbd5e1; }
  }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>${escapeHtml(conversation.title)}</h1>
      <div class="meta">
        <span>Platform: ${escapeHtml(conversation.platform.name)}</span>
        <span>Turns: ${turns.length}</span>
        <span>Exported: ${escapeHtml(conversation.exportedAt.slice(0, 16).replace("T", " "))} UTC</span>
      </div>
      <div class="print-bar"><button class="print-btn" onclick="window.print()">Save / Print as Vector PDF</button></div>
    </header>
    ${options.includeToc !== false && tocItems ? `<nav class="toc"><h2>Thread Outline</h2><ol>${tocItems}</ol></nav>` : ""}
    ${turnHtml}
  </div>
</body>
</html>`;
}
