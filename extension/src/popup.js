import { THREADVAULT_CONFIG } from "./config.js";

const pageMeta = document.getElementById("page-meta");
const planBadge = document.getElementById("plan-badge");
const statusEl = document.getElementById("status");
const licenseMsg = document.getElementById("license-msg");
const licenseInput = document.getElementById("license-input");
const upgradeLink = document.getElementById("upgrade-link");
const themeSel = document.getElementById("pdf-theme");
const tagsInput = document.getElementById("obs-tags");

upgradeLink.href = THREADVAULT_CONFIG.checkoutUrl;

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function sendTabMessage(tabId, msg) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, msg, (res) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: "Open a ChatGPT, Claude, Gemini, DeepSeek, Perplexity or NotebookLM tab." });
      } else {
        resolve(res || { ok: false, error: "No response" });
      }
    });
  });
}

function loadLicenseState() {
  chrome.runtime.sendMessage({ type: "TV_GET_LICENSE" }, (res) => {
    if (!res?.ok) return;
    if (res.active) {
      planBadge.textContent = "PRO";
      planBadge.classList.add("pro");
      document.body.classList.add("pro-active");
      licenseMsg.textContent = `Active (${res.record.provider}) · ${res.record.email || "Licensed"}`;
      licenseMsg.style.color = "#5eead4";
    } else {
      planBadge.textContent = "FREE";
      planBadge.classList.remove("pro");
      document.body.classList.remove("pro-active");
    }
  });
}

async function initTabInfo() {
  const tab = await getActiveTab();
  if (!tab?.id) {
    pageMeta.textContent = "No active tab";
    return;
  }
  const res = await sendTabMessage(tab.id, { type: "TV_PING" });
  if (res.ok) {
    pageMeta.textContent = `${res.platform?.name || "AI Chat"} · ${res.turnCount} turns detected`;
  } else {
    pageMeta.textContent = "Open a supported AI chat tab";
  }
}

document.querySelectorAll("[data-export]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const tab = await getActiveTab();
    if (!tab?.id) return;
    const kind = btn.getAttribute("data-export");
    const tags = tagsInput.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await sendTabMessage(tab.id, {
      type: "TV_EXPORT",
      kind,
      options: { theme: themeSel.value, tags },
    });
    if (res.ok) {
      statusEl.textContent = `Exported (${kind}) locally.`;
    } else if (res.proRequired) {
      statusEl.textContent = "Unlock Lifetime Pro ($14.99) below to use this export.";
    } else {
      statusEl.textContent = res.error || "Could not export from this tab.";
    }
  });
});

document.getElementById("toggle-drawer").addEventListener("click", async () => {
  const tab = await getActiveTab();
  if (!tab?.id) return;
  const res = await sendTabMessage(tab.id, { type: "TV_TOGGLE_DRAWER" });
  statusEl.textContent = res.ok ? "Toggled floating outline drawer." : res.error;
});

document.getElementById("activate-btn").addEventListener("click", () => {
  const key = licenseInput.value.trim();
  if (!key) {
    licenseMsg.textContent = "Enter your license key first.";
    return;
  }
  licenseMsg.textContent = "Verifying license key...";
  chrome.runtime.sendMessage({ type: "TV_VERIFY_LICENSE", key }, async (res) => {
    if (res?.ok && res.result?.valid) {
      licenseInput.value = "";
      loadLicenseState();
      const tab = await getActiveTab();
      if (tab?.id) sendTabMessage(tab.id, { type: "TV_LICENSE_UPDATED" });
    } else {
      licenseMsg.textContent = res?.result?.error || res?.error || "Verification failed.";
      licenseMsg.style.color = "#fca5a5";
    }
  });
});

loadLicenseState();
initTabInfo();
