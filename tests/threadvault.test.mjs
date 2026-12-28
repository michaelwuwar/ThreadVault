import test from "node:test";
import assert from "node:assert/strict";

import { htmlElementToMarkdown } from "../extension/src/core/markdown.js";
import { detectPlatform, extractConversation } from "../extension/src/core/adapters.js";
import {
  buildFrontmatter,
  exportJSON,
  exportMarkdown,
  exportNotebookLMPack,
  exportPrintHtml,
  slugifyFilename,
} from "../extension/src/core/exporters.js";
import { isLicenseActive, verifyWithCreem, verifyWithGumroad } from "../extension/src/core/license.js";

// Lightweight mock DOM for pure Node 24 testing without external dependencies
function textNode(value) {
  return { nodeType: 3, nodeValue: value };
}

function el(tagName, attrs = {}, children = []) {
  const node = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    className: attrs.class || "",
    _attrs: { ...attrs },
    childNodes: [],
    children: [],
    parentNode: null,
    classList: {
      contains: (c) => String(attrs.class || "").split(/\s+/).includes(c),
    },
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null;
    },
    get textContent() {
      return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join("");
    },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matchesSimple(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const parts = sel.split(",").map((s) => s.trim()).filter(Boolean);
      const hits = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (parts.some((p) => matchesSimple(c, p))) hits.push(c);
          walk(c);
        }
      };
      walk(this);
      return hits;
    },
  };

  for (const child of children) {
    const c = typeof child === "string" ? textNode(child) : child;
    c.parentNode = node;
    node.childNodes.push(c);
    if (c.nodeType === 1) node.children.push(c);
  }
  return node;
}

function matchesSimple(node, sel) {
  if (!node || node.nodeType !== 1) return false;
  if (sel.includes(" ")) {
    const tokens = sel.trim().split(/\s+/);
    const last = tokens[tokens.length - 1];
    if (!matchesSimple(node, last)) return false;
    let cur = node.parentNode;
    for (let i = tokens.length - 2; i >= 0; i--) {
      while (cur && !matchesSimple(cur, tokens[i])) cur = cur.parentNode;
      if (!cur) return false;
      cur = cur.parentNode;
    }
    return true;
  }
  const attrMatch = sel.match(/^([a-z0-9_-]*)\[([^\]=]+)(?:=["']?([^"'\]]+)["']?)?\]$/i);
  if (attrMatch) {
    const [, tag, attr, val] = attrMatch;
    if (tag && node.tagName !== tag.toUpperCase()) return false;
    const actual = node.getAttribute(attr);
    if (actual === null) return false;
    return val === undefined ? true : actual === val;
  }
  if (sel.startsWith(".")) {
    return node.classList.contains(sel.slice(1));
  }
  return node.tagName === sel.toUpperCase();
}

test("detectPlatform identifies all 6 supported AI hosts", () => {
  assert.equal(detectPlatform("https://chatgpt.com/c/123").id, "chatgpt");
  assert.equal(detectPlatform("https://claude.ai/chat/abc").id, "claude");
  assert.equal(detectPlatform("https://gemini.google.com/app").id, "gemini");
  assert.equal(detectPlatform("https://chat.deepseek.com/a/chat").id, "deepseek");
  assert.equal(detectPlatform("https://www.perplexity.ai/search/1").id, "perplexity");
  assert.equal(detectPlatform("https://notebooklm.google.com/notebook/1").id, "notebooklm");
});

test("htmlElementToMarkdown preserves code language, tables, KaTeX math and strips copy buttons", () => {
  const root = el("div", {}, [
    el("h2", {}, ["Summary"]),
    el("p", {}, [
      "Compute ",
      el("span", { class: "katex" }, [
        el("annotation", { encoding: "application/x-tex" }, ["E = mc^2"]),
      ]),
      " with ",
      el("strong", {}, ["precision"]),
      ".",
    ]),
    el("pre", {}, [
      el("button", { class: "copy-button" }, ["Copy code"]),
      el("code", { class: "language-python" }, ["def add(a, b):\n    return a + b\n"]),
    ]),
    el("table", {}, [
      el("tr", {}, [el("th", {}, ["Tool"]), el("th", {}, ["Price"])]),
      el("tr", {}, [el("td", {}, ["ThreadVault"]), el("td", {}, ["$14.99"])]),
    ]),
  ]);

  const md = htmlElementToMarkdown(root);
  assert.match(md, /## Summary/);
  assert.match(md, /\$E = mc\^2\$/);
  assert.match(md, /\*\*precision\*\*/);
  assert.match(md, /```python\ndef add\(a, b\):\n    return a \+ b\n```/);
  assert.doesNotMatch(md, /Copy code/);
  assert.match(md, /\| Tool \| Price \|\n\| --- \| --- \|\n\| ThreadVault \| \$14\.99 \|/);
});

test("extractConversation extracts ChatGPT turns and deduplicates cleanly", () => {
  const doc = el("body", {}, [
    el("div", { "data-message-author-role": "user" }, [
      el("div", { class: "whitespace-pre-wrap" }, ["Explain Manifest V3 permissions."]),
    ]),
    el("div", { "data-message-author-role": "assistant" }, [
      el("div", { class: "markdown" }, [
        el("p", {}, ["Keep host permissions narrow for user trust."]),
      ]),
    ]),
  ]);
  doc.title = "MV3 Guide - ChatGPT";
  doc.location = { href: "https://chatgpt.com/c/mv3-guide" };

  const conv = extractConversation(doc, doc.location.href);
  assert.equal(conv.platform.id, "chatgpt");
  assert.equal(conv.title, "MV3 Guide");
  assert.equal(conv.turns.length, 2);
  assert.equal(conv.turns[0].role, "user");
  assert.equal(conv.turns[1].role, "assistant");
});

test("exporters produce valid Markdown, Obsidian YAML, Print HTML, JSON and NotebookLM pack", () => {
  const conv = {
    platform: { id: "claude", name: "Claude" },
    title: "SQL Indexing: Deep Dive",
    url: "https://claude.ai/chat/sql-1",
    exportedAt: "2026-12-28T03:00:00.000Z",
    turns: [
      { id: "turn-1", index: 1, role: "user", summary: "How do B-trees work?", markdown: "How do B-trees work?" },
      { id: "turn-2", index: 2, role: "assistant", summary: "Balanced pages...", markdown: "```sql\nCREATE INDEX idx_u ON users(email);\n```" },
      { id: "turn-3", index: 3, role: "user", summary: "Thanks!", markdown: "Thanks!" },
    ],
  };

  assert.equal(slugifyFilename(conv.title), "sql-indexing-deep-dive");

  const fm = buildFrontmatter(conv, conv.turns.slice(0, 2), { tags: ["sql", "#db"] });
  assert.match(fm, /^---\ntitle: "SQL Indexing: Deep Dive"/);
  assert.match(fm, /turns: 2/);
  assert.match(fm, /  - db/);

  // Selective turn export skips turn-3
  const obs = exportMarkdown(conv, { selectedIds: ["turn-1", "turn-2"], includeFrontmatter: true });
  assert.match(obs, /CREATE INDEX idx_u/);
  assert.doesNotMatch(obs, /Thanks!/);

  const html = exportPrintHtml(conv, { selectedIds: ["turn-1", "turn-2"], theme: "paper" });
  assert.match(html, /Save \/ Print as Vector PDF/);
  assert.match(html, /#fbf8f1/);
  assert.match(html, /CREATE INDEX idx_u/);

  const parsed = JSON.parse(exportJSON(conv, { selectedIds: ["turn-2"] }));
  assert.equal(parsed.schema, "threadvault.export.v1");
  assert.equal(parsed.turnCount, 1);

  const nlm = exportNotebookLMPack(conv);
  assert.match(nlm, /SOURCE TITLE: SQL Indexing: Deep Dive/);
  assert.match(nlm, /\[QUESTION 1\]/);
  assert.match(nlm, /\[ANSWER 2\]/);
});

test("license verifier validates Gumroad, Creem, refund flags and 30-day offline grace", async () => {
  const okGumroad = await verifyWithGumroad(
    "TVPRO-1234-5678",
    async () => ({
      ok: true,
      json: async () => ({
        success: true,
        uses: 1,
        purchase: { email: "buyer@example.com", refunded: false, chargebacked: false },
      }),
    }),
    { productId: "prod_live_123", verifyEndpoint: "https://api.gumroad.com/v2/licenses/verify" }
  );
  assert.equal(okGumroad.valid, true);
  assert.equal(okGumroad.provider, "gumroad");
  assert.equal(isLicenseActive(okGumroad), true);

  // Expired beyond 30-day offline grace
  assert.equal(isLicenseActive({ ...okGumroad, verifiedAt: Date.now() - 40 * 86400 * 1000 }), false);

  // Refunded license is rejected
  const refunded = await verifyWithGumroad(
    "TVPRO-REFUND",
    async () => ({
      ok: true,
      json: async () => ({
        success: true,
        purchase: { email: "buyer@example.com", refunded: true },
      }),
    }),
    { productId: "prod_live_123", verifyEndpoint: "https://api.gumroad.com/v2/licenses/verify" }
  );
  assert.equal(refunded.valid, false);

  // Creem adapter
  const okCreem = await verifyWithCreem(
    "CREEM-KEY-9999",
    async () => ({
      ok: true,
      json: async () => ({ status: "active", customer_email: "dev@example.com" }),
    }),
    { productId: "creem_live_1", validateEndpoint: "https://api.creem.io/v1/licenses/validate" }
  );
  assert.equal(okCreem.valid, true);
  assert.equal(okCreem.provider, "creem");
});
