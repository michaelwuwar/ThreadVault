import { THREADVAULT_CONFIG } from "./config.js";
import { extractConversation } from "./core/adapters.js";
import {
  exportJSON,
  exportMarkdown,
  exportNotebookLMPack,
  exportPrintHtml,
  slugifyFilename,
} from "./core/exporters.js";

(function initThreadVault() {
  if (window.__THREADVAULT_MOUNTED__) return;
  window.__THREADVAULT_MOUNTED__ = true;

  const state = {
    open: false,
    pro: false,
    query: "",
    theme: "light",
    selectedIds: new Set(),
    conversation: null,
    status: "",
  };

  function downloadFile(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function openPrintPreview(html) {
    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      const slug = slugifyFilename(state.conversation?.title);
      downloadFile(`${slug}-print.html`, html, "text/html;charset=utf-8");
    }
  }

  function refreshLicense() {
    if (!chrome?.runtime?.sendMessage) return;
    chrome.runtime.sendMessage({ type: "TV_GET_LICENSE" }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) return;
      state.pro = Boolean(res.active);
      render();
    });
  }

  function refreshConversation() {
    state.conversation = extractConversation(document, location.href);
    // Keep only still-existing selected IDs
    const valid = new Set(state.conversation.turns.map((t) => t.id));
    for (const id of Array.from(state.selectedIds)) {
      if (!valid.has(id)) state.selectedIds.delete(id);
    }
    render();
  }

  function flashStatus(msg) {
    state.status = msg;
    render();
    setTimeout(() => {
      if (state.status === msg) {
        state.status = "";
        render();
      }
    }, 3200);
  }

  function runExport(kind, overrides = {}) {
    refreshConversation();
    const conv = state.conversation;
    if (!conv || !conv.turns.length) {
      flashStatus("No messages detected yet on this page.");
      return { ok: false, error: "No messages found" };
    }

    const proRequired = kind !== "markdown";
    if (proRequired && !state.pro) {
      flashStatus(`Pro feature (${THREADVAULT_CONFIG.priceDisplay}). Activate license or upgrade.`);
      return { ok: false, proRequired: true };
    }

    const selected = state.pro && state.selectedIds.size > 0 ? Array.from(state.selectedIds) : null;
    const slug = slugifyFilename(conv.title);

    if (kind === "markdown") {
      const md = exportMarkdown(conv, { selectedIds: selected, includeFrontmatter: false });
      downloadFile(`${slug}.md`, md, "text/markdown;charset=utf-8");
      flashStatus(`Exported ${selected ? selected.length : conv.turns.length} turns to Markdown.`);
      return { ok: true };
    }

    if (kind === "obsidian") {
      const md = exportMarkdown(conv, {
        selectedIds: selected,
        includeFrontmatter: true,
        tags: overrides.tags || ["ai-chat", conv.platform.id],
        folder: overrides.folder || "",
      });
      downloadFile(`${slug}-obsidian.md`, md, "text/markdown;charset=utf-8");
      flashStatus("Exported Obsidian Markdown with YAML frontmatter.");
      return { ok: true };
    }

    if (kind === "pdf") {
      const html = exportPrintHtml(conv, {
        selectedIds: selected,
        theme: overrides.theme || state.theme,
        includeToc: true,
      });
      openPrintPreview(html);
      flashStatus("Opened clean vector print/PDF view.");
      return { ok: true };
    }

    if (kind === "json") {
      const json = exportJSON(conv, { selectedIds: selected });
      downloadFile(`${slug}.json`, json, "application/json;charset=utf-8");
      flashStatus("Exported structured JSON archive.");
      return { ok: true };
    }

    if (kind === "notebooklm") {
      const txt = exportNotebookLMPack(conv, { selectedIds: selected });
      downloadFile(`${slug}-notebooklm.txt`, txt, "text/plain;charset=utf-8");
      flashStatus("Exported NotebookLM clean source pack.");
      return { ok: true };
    }

    return { ok: false, error: "Unknown export format" };
  }

  // Mount Shadow DOM host so page styles never collide
  const host = document.createElement("div");
  host.id = "threadvault-host";
  host.style.cssText = "position:fixed;top:0;right:0;z-index:2147483640;pointer-events:none;";
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .tv-fab {
      pointer-events: auto;
      position: fixed; right: 16px; bottom: 88px;
      display: flex; align-items: center; gap: 7px;
      background: #0f172a; color: #f8fafc; border: 1px solid rgba(255,255,255,.14);
      border-radius: 999px; padding: 8px 13px; cursor: pointer;
      box-shadow: 0 8px 24px rgba(15,23,42,.28); font-size: 12.5px; font-weight: 600;
      transition: transform .15s ease, background .15s ease;
    }
    .tv-fab:hover { background: #0f766e; transform: translateY(-1px); }
    .tv-dot { width: 8px; height: 8px; border-radius: 50%; background: #2dd4bf; }
    .tv-drawer {
      pointer-events: auto;
      position: fixed; top: 14px; right: 14px; bottom: 14px; width: 336px;
      background: #0f172a; color: #e2e8f0; border: 1px solid rgba(148,163,184,.22);
      border-radius: 14px; box-shadow: 0 18px 48px rgba(0,0,0,.45);
      display: flex; flex-direction: column; overflow: hidden;
    }
    .tv-head {
      padding: 13px 14px; border-bottom: 1px solid rgba(148,163,184,.16);
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .tv-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; color: #fff; }
    .tv-pill { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: rgba(45,212,191,.16); color: #5eead4; font-weight: 700; }
    .tv-pill.pro { background: rgba(250,204,21,.18); color: #fde047; }
    .tv-icon-btn {
      background: transparent; color: #94a3b8; border: 1px solid rgba(148,163,184,.22);
      border-radius: 7px; padding: 4px 8px; cursor: pointer; font-size: 12px;
    }
    .tv-icon-btn:hover { color: #fff; border-color: #5eead4; }
    .tv-search { padding: 10px 12px; border-bottom: 1px solid rgba(148,163,184,.12); display: flex; flex-direction: column; gap: 8px; }
    .tv-search input {
      width: 100%; box-sizing: border-box; background: #1e293b; color: #f8fafc;
      border: 1px solid rgba(148,163,184,.24); border-radius: 8px; padding: 7px 10px; font-size: 12.5px;
      outline: none;
    }
    .tv-search input:focus { border-color: #2dd4bf; }
    .tv-sel-row { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #94a3b8; }
    .tv-sel-row button { background: none; border: 0; color: #5eead4; cursor: pointer; font-size: 11.5px; padding: 0 4px; }
    .tv-list { flex: 1; overflow-y: auto; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
    .tv-item {
      display: flex; align-items: flex-start; gap: 7px; padding: 8px 9px;
      border-radius: 9px; background: rgba(30,41,59,.68); border: 1px solid transparent;
      cursor: pointer; transition: border-color .12s ease;
    }
    .tv-item:hover { border-color: rgba(45,212,191,.4); }
    .tv-item input { margin-top: 2px; accent-color: #14b8a6; cursor: pointer; }
    .tv-item-body { flex: 1; min-width: 0; }
    .tv-item-meta { display: flex; align-items: center; justify-content: space-between; font-size: 10.5px; color: #94a3b8; margin-bottom: 2px; }
    .tv-role-u { color: #5eead4; font-weight: 700; }
    .tv-role-a { color: #cbd5e1; font-weight: 600; }
    .tv-item-text { font-size: 12px; line-height: 1.4; color: #e2e8f0; word-break: break-word; }
    .tv-copy { background: none; border: 0; color: #94a3b8; font-size: 11px; cursor: pointer; padding: 1px 4px; }
    .tv-copy:hover { color: #fff; }
    .tv-foot { padding: 11px 12px; border-top: 1px solid rgba(148,163,184,.16); background: #0b1220; display: flex; flex-direction: column; gap: 8px; }
    .tv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .tv-btn {
      background: #1e293b; color: #f8fafc; border: 1px solid rgba(148,163,184,.22);
      border-radius: 8px; padding: 7px 9px; font-size: 12px; font-weight: 600; cursor: pointer;
      display: flex; align-items: center; justify-content: center; gap: 5px;
    }
    .tv-btn.primary { background: #0f766e; border-color: #14b8a6; grid-column: span 2; }
    .tv-btn.primary:hover { background: #115e59; }
    .tv-btn:hover { border-color: #5eead4; }
    .tv-lock { font-size: 10px; color: #fde047; }
    .tv-status { font-size: 11.5px; color: #5eead4; min-height: 15px; text-align: center; }
    .tv-upgrade { font-size: 11.5px; color: #cbd5e1; text-align: center; }
    .tv-upgrade a { color: #fde047; text-decoration: none; font-weight: 700; }
  `;
  shadow.appendChild(style);

  const root = document.createElement("div");
  shadow.appendChild(root);
  document.documentElement.appendChild(host);

  function render() {
    const conv = state.conversation;
    const total = conv?.turns?.length || 0;

    if (!state.open) {
      root.innerHTML = `
        <button class="tv-fab" id="tv-open-btn" title="Open ThreadVault Outline & Exporter">
          <span class="tv-dot"></span>
          <span>ThreadVault</span>
          <span style="opacity:.75">${total}</span>
        </button>`;
      root.querySelector("#tv-open-btn").onclick = () => {
        state.open = true;
        refreshConversation();
      };
      return;
    }

    const q = state.query.trim().toLowerCase();
    const turns = (conv?.turns || []).filter(
      (t) => !q || t.summary.toLowerCase().includes(q) || t.markdown.toLowerCase().includes(q)
    );

    const listHtml = turns.length
      ? turns
          .map(
            (t) => `
          <div class="tv-item" data-id="${t.id}">
            <input type="checkbox" data-check="${t.id}" ${state.selectedIds.has(t.id) ? "checked" : ""} title="Select turn for Pro selective export" />
            <div class="tv-item-body">
              <div class="tv-item-meta">
                <span class="${t.role === "user" ? "tv-role-u" : "tv-role-a"}">${t.role === "user" ? "Prompt" : conv.platform.name} #${t.index}</span>
                <button class="tv-copy" data-copy="${t.id}">Copy</button>
              </div>
              <div class="tv-item-text">${t.summary.replace(/</g, "&lt;")}</div>
            </div>
          </div>`
          )
          .join("")
      : `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:12.5px">No turns matched. Click Refresh after messages load.</div>`;

    const lockTag = state.pro ? "" : '<span class="tv-lock">PRO</span>';

    root.innerHTML = `
      <aside class="tv-drawer">
        <div class="tv-head">
          <div class="tv-brand">
            <span>ThreadVault</span>
            <span class="tv-pill ${state.pro ? "pro" : ""}">${state.pro ? "PRO" : conv?.platform?.name || "LOCAL"}</span>
          </div>
          <div style="display:flex;gap:5px">
            <button class="tv-icon-btn" id="tv-refresh" title="Rescan thread">↻</button>
            <button class="tv-icon-btn" id="tv-close" title="Close">✕</button>
          </div>
        </div>
        <div class="tv-search">
          <input id="tv-q" type="text" placeholder="Filter prompts & replies..." value="${state.query.replace(/"/g, "&quot;")}" />
          <div class="tv-sel-row">
            <span>${total} turns · ${state.selectedIds.size} selected</span>
            <div>
              <button id="tv-sel-prompts">Prompts</button>
              <button id="tv-sel-all">All</button>
              <button id="tv-sel-clear">Clear</button>
            </div>
          </div>
        </div>
        <div class="tv-list">${listHtml}</div>
        <div class="tv-foot">
          <div class="tv-grid">
            <button class="tv-btn primary" data-exp="markdown">Export Clean Markdown (.md)</button>
            <button class="tv-btn" data-exp="obsidian">Obsidian YAML ${lockTag}</button>
            <button class="tv-btn" data-exp="pdf">Clean PDF ${lockTag}</button>
            <button class="tv-btn" data-exp="json">JSON ${lockTag}</button>
            <button class="tv-btn" data-exp="notebooklm">NotebookLM ${lockTag}</button>
          </div>
          ${state.status ? `<div class="tv-status">${state.status}</div>` : ""}
          ${
            !state.pro
              ? `<div class="tv-upgrade">100% local · <a href="${THREADVAULT_CONFIG.checkoutUrl}" target="_blank" rel="noopener">Unlock Lifetime Pro (${THREADVAULT_CONFIG.priceDisplay})</a></div>`
              : `<div class="tv-upgrade" style="color:#5eead4">Lifetime Pro active · 100% local processing</div>`
          }
        </div>
      </aside>`;

    root.querySelector("#tv-close").onclick = () => {
      state.open = false;
      render();
    };
    root.querySelector("#tv-refresh").onclick = () => refreshConversation();

    const qInput = root.querySelector("#tv-q");
    qInput.oninput = (e) => {
      state.query = e.target.value;
      render();
      const again = root.querySelector("#tv-q");
      if (again) {
        again.focus();
        again.setSelectionRange(state.query.length, state.query.length);
      }
    };

    root.querySelector("#tv-sel-all").onclick = () => {
      for (const t of conv?.turns || []) state.selectedIds.add(t.id);
      render();
    };
    root.querySelector("#tv-sel-prompts").onclick = () => {
      state.selectedIds.clear();
      for (const t of conv?.turns || []) if (t.role === "user") state.selectedIds.add(t.id);
      render();
    };
    root.querySelector("#tv-sel-clear").onclick = () => {
      state.selectedIds.clear();
      render();
    };

    root.querySelectorAll("[data-check]").forEach((cb) => {
      cb.onclick = (e) => {
        e.stopPropagation();
        const id = cb.getAttribute("data-check");
        if (cb.checked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
        render();
      };
    });

    root.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-copy");
        const turn = conv?.turns?.find((t) => t.id === id);
        if (turn && navigator.clipboard) {
          navigator.clipboard.writeText(turn.markdown).then(() => flashStatus(`Copied turn #${turn.index} Markdown.`));
        }
      };
    });

    root.querySelectorAll(".tv-item").forEach((el) => {
      el.onclick = () => {
        const id = el.getAttribute("data-id");
        const turn = conv?.turns?.find((t) => t.id === id);
        if (turn?.element?.scrollIntoView) {
          turn.element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      };
    });

    root.querySelectorAll("[data-exp]").forEach((btn) => {
      btn.onclick = () => runExport(btn.getAttribute("data-exp"));
    });
  }

  // Listen for commands from popup.js
  if (chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg?.type) return false;
      if (msg.type === "TV_PING") {
        refreshConversation();
        sendResponse({
          ok: true,
          platform: state.conversation?.platform,
          title: state.conversation?.title,
          turnCount: state.conversation?.turns?.length || 0,
          selectedCount: state.selectedIds.size,
        });
        return true;
      }
      if (msg.type === "TV_EXPORT") {
        sendResponse(runExport(msg.kind, msg.options || {}));
        return true;
      }
      if (msg.type === "TV_TOGGLE_DRAWER") {
        state.open = !state.open;
        refreshConversation();
        sendResponse({ ok: true, open: state.open });
        return true;
      }
      if (msg.type === "TV_LICENSE_UPDATED") {
        refreshLicense();
        sendResponse({ ok: true });
        return true;
      }
      return false;
    });
  }

  refreshLicense();
  setTimeout(refreshConversation, 900);
  // Rescan lightly on SPA route changes
  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      state.selectedIds.clear();
      setTimeout(refreshConversation, 800);
    }
  }, 1500);
})();
