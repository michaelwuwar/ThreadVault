/**
 * Platform-specific DOM adapters for extracting structured conversation turns
 * from ChatGPT, Claude, Gemini, DeepSeek, Perplexity, and NotebookLM.
 * Each adapter uses resilient multi-selector fallbacks so minor host UI tweaks
 * never silently drop messages.
 */
import { cleanMarkdown, htmlElementToMarkdown } from "./markdown.js";

export function detectPlatform(url) {
  const u = String(url || "").toLowerCase();
  if (u.includes("chatgpt.com") || u.includes("chat.openai.com")) {
    return { id: "chatgpt", name: "ChatGPT" };
  }
  if (u.includes("claude.ai")) {
    return { id: "claude", name: "Claude" };
  }
  if (u.includes("gemini.google.com")) {
    return { id: "gemini", name: "Gemini" };
  }
  if (u.includes("chat.deepseek.com")) {
    return { id: "deepseek", name: "DeepSeek" };
  }
  if (u.includes("perplexity.ai")) {
    return { id: "perplexity", name: "Perplexity" };
  }
  if (u.includes("notebooklm.google.com")) {
    return { id: "notebooklm", name: "NotebookLM" };
  }
  return { id: "generic", name: "AI Chat" };
}

function summarize(text, maxLen = 76) {
  const flat = String(text || "")
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/[#>*`[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!flat) return "(empty turn)";
  return flat.length > maxLen ? flat.slice(0, maxLen - 1).trimEnd() + "…" : flat;
}

function extractChatGPT(doc) {
  const nodes = Array.from(doc.querySelectorAll("[data-message-author-role]"));
  if (!nodes.length) return [];
  return nodes
    .map((node, index) => {
      const rawRole = (node.getAttribute("data-message-author-role") || "").toLowerCase();
      const role = rawRole === "user" ? "user" : "assistant";
      const contentEl = node.querySelector(".markdown, .whitespace-pre-wrap") || node;
      const markdown = htmlElementToMarkdown(contentEl);
      return { index, role, markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

function extractClaude(doc) {
  const selectors = [
    '[data-testid="user-message"], [data-testid="chat-message-content"], .font-claude-message, .font-claude-response',
    '[data-is-streaming], [class*="Message_message"]',
  ];
  let nodes = [];
  for (const sel of selectors) {
    nodes = Array.from(doc.querySelectorAll(sel));
    if (nodes.length) break;
  }
  return nodes
    .map((node, index) => {
      const testid = (node.getAttribute?.("data-testid") || "").toLowerCase();
      const cls = typeof node.className === "string" ? node.className.toLowerCase() : "";
      const isUser =
        testid.includes("user") ||
        cls.includes("user-message") ||
        Boolean(node.closest?.('[data-testid="user-message"]'));
      const markdown = htmlElementToMarkdown(node);
      return { index, role: isUser ? "user" : "assistant", markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

function extractGemini(doc) {
  const nodes = Array.from(
    doc.querySelectorAll("user-query, model-response, .user-query-container, .model-response-text")
  );
  return nodes
    .map((node, index) => {
      const tag = node.tagName.toLowerCase();
      const cls = typeof node.className === "string" ? node.className.toLowerCase() : "";
      const isUser = tag === "user-query" || cls.includes("user-query");
      const contentEl =
        node.querySelector?.(".query-text, .markdown, message-content") || node;
      const markdown = htmlElementToMarkdown(contentEl);
      return { index, role: isUser ? "user" : "assistant", markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

function extractDeepSeek(doc) {
  const nodes = Array.from(
    doc.querySelectorAll(".ds-message, [data-role='user'], [data-role='assistant'], .fbb737a4, .ds-markdown")
  );
  return nodes
    .map((node, index) => {
      const cls = typeof node.className === "string" ? node.className.toLowerCase() : "";
      const roleAttr = (node.getAttribute?.("data-role") || "").toLowerCase();
      const isAssistant =
        roleAttr === "assistant" ||
        cls.includes("ds-markdown") ||
        Boolean(node.querySelector?.(".ds-markdown"));
      const contentEl = node.querySelector?.(".ds-markdown") || node;
      const markdown = htmlElementToMarkdown(contentEl);
      return { index, role: isAssistant ? "assistant" : "user", markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

function extractPerplexity(doc) {
  const nodes = Array.from(
    doc.querySelectorAll("h1.group, [class*='query-text'], .prose, [data-testid='answer']")
  );
  return nodes
    .map((node, index) => {
      const isUser = node.tagName === "H1" || (node.className || "").includes("query");
      const markdown = htmlElementToMarkdown(node);
      return { index, role: isUser ? "user" : "assistant", markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

function extractNotebookLM(doc) {
  const nodes = Array.from(
    doc.querySelectorAll(
      ".chat-message-pair .from-user-container, .chat-message-pair .to-user-container, [class*='chat-message'], .note-content"
    )
  );
  return nodes
    .map((node, index) => {
      const cls = typeof node.className === "string" ? node.className.toLowerCase() : "";
      const isUser = cls.includes("from-user") || cls.includes("user-message");
      const markdown = htmlElementToMarkdown(node);
      return { index, role: isUser ? "user" : "assistant", markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

function extractGeneric(doc) {
  const nodes = Array.from(doc.querySelectorAll("article, [role='article'], .message, .chat-turn"));
  return nodes
    .map((node, index) => {
      const cls = (typeof node.className === "string" ? node.className : "").toLowerCase();
      const role = cls.includes("user") || index % 2 === 0 ? "user" : "assistant";
      const markdown = htmlElementToMarkdown(node);
      return { index, role, markdown, element: node };
    })
    .filter((t) => t.markdown.length > 0);
}

export function extractConversation(doc, url = "") {
  const platform = detectPlatform(url || doc?.location?.href || "");
  const extractors = {
    chatgpt: extractChatGPT,
    claude: extractClaude,
    gemini: extractGemini,
    deepseek: extractDeepSeek,
    perplexity: extractPerplexity,
    notebooklm: extractNotebookLM,
    generic: extractGeneric,
  };

  let rawTurns = (extractors[platform.id] || extractGeneric)(doc);
  if (!rawTurns.length && platform.id !== "generic") {
    rawTurns = extractGeneric(doc);
  }

  // Deduplicate exact overlapping nodes and assign stable sequential IDs
  const seen = new Set();
  const turns = [];
  for (const t of rawTurns) {
    const key = `${t.role}:${t.markdown.slice(0, 120)}:${t.markdown.length}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const id = `turn-${turns.length + 1}`;
    turns.push({
      id,
      index: turns.length + 1,
      role: t.role,
      markdown: cleanMarkdown(t.markdown),
      summary: summarize(t.markdown),
      element: t.element || null,
    });
  }

  const rawTitle = (doc?.title || "")
    .replace(/\s*[-–|·]\s*(ChatGPT|Claude|Gemini|DeepSeek|Perplexity|NotebookLM).*$/i, "")
    .trim();
  const firstUser = turns.find((t) => t.role === "user");
  const title = rawTitle && rawTitle.toLowerCase() !== platform.name.toLowerCase()
    ? rawTitle
    : firstUser
      ? summarize(firstUser.markdown, 64)
      : `${platform.name} Conversation`;

  return {
    platform,
    title,
    url: url || doc?.location?.href || "",
    exportedAt: new Date().toISOString(),
    turns,
  };
}
