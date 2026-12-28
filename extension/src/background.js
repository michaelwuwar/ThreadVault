import { THREADVAULT_CONFIG } from "./config.js";
import { STORAGE_KEY, isLicenseActive, verifyLicenseKey } from "./core/license.js";

async function getStoredLicense() {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  const record = res[STORAGE_KEY] || null;
  return {
    active: isLicenseActive(record),
    record,
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === "TV_GET_LICENSE") {
    getStoredLicense()
      .then((info) => sendResponse({ ok: true, ...info, config: THREADVAULT_CONFIG }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === "TV_VERIFY_LICENSE") {
    verifyLicenseKey(msg.key)
      .then(async (result) => {
        if (result.valid) {
          await chrome.storage.local.set({ [STORAGE_KEY]: result });
        }
        sendResponse({ ok: true, result });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === "TV_CLEAR_LICENSE") {
    chrome.storage.local
      .remove(STORAGE_KEY)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});
