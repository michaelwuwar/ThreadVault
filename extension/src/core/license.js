/**
 * Zero-backend Pro Lifetime license verifier supporting Gumroad API v2
 * (instant PayPal payouts) and Creem MoR license validation.
 */
import { THREADVAULT_CONFIG } from "../config.js";

const STORAGE_KEY = "threadvault_license_v1";

export function normalizeKey(key) {
  return String(key || "").trim().toUpperCase();
}

export function isLicenseActive(record, nowMs = Date.now()) {
  if (!record || !record.valid || !record.key) return false;
  if (record.refunded || record.chargebacked) return false;
  const graceMs = (THREADVAULT_CONFIG.offlineGraceDays || 30) * 86400 * 1000;
  const checkedAt = Number(record.verifiedAt || 0);
  if (!checkedAt) return false;
  return nowMs - checkedAt <= graceMs;
}

export async function verifyWithGumroad(licenseKey, fetchImpl = fetch, cfg = THREADVAULT_CONFIG.gumroad) {
  const key = normalizeKey(licenseKey);
  if (!key || key.length < 8) {
    return { valid: false, error: "Please enter a valid license key." };
  }
  if (!cfg.productId || cfg.productId.startsWith("REPLACE_")) {
    return {
      valid: false,
      error: "Gumroad product ID is not configured yet in src/config.js.",
    };
  }

  const body = new URLSearchParams({
    product_id: cfg.productId,
    license_key: key,
    increment_uses_count: "true",
  });

  const res = await fetchImpl(cfg.verifyEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      valid: false,
      error: data.message || "License key was not recognized.",
    };
  }

  const purchase = data.purchase || {};
  if (purchase.refunded || purchase.chargebacked) {
    return { valid: false, error: "This license was refunded or revoked." };
  }

  return {
    valid: true,
    provider: "gumroad",
    key,
    email: purchase.email || "",
    uses: Number(data.uses || 1),
    verifiedAt: Date.now(),
    refunded: Boolean(purchase.refunded),
    chargebacked: Boolean(purchase.chargebacked),
  };
}

export async function verifyWithCreem(licenseKey, fetchImpl = fetch, cfg = THREADVAULT_CONFIG.creem) {
  const key = normalizeKey(licenseKey);
  if (!key || key.length < 8) {
    return { valid: false, error: "Please enter a valid license key." };
  }
  if (!cfg.productId || cfg.productId.startsWith("REPLACE_")) {
    return {
      valid: false,
      error: "Creem product ID is not configured yet in src/config.js.",
    };
  }

  const res = await fetchImpl(cfg.validateEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, product_id: cfg.productId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status !== "active") {
    return { valid: false, error: data.message || "Creem license is not active." };
  }
  return {
    valid: true,
    provider: "creem",
    key,
    email: data.customer_email || "",
    verifiedAt: Date.now(),
    refunded: false,
    chargebacked: false,
  };
}

export async function verifyLicenseKey(licenseKey, fetchImpl = fetch, config = THREADVAULT_CONFIG) {
  const provider = config.licenseProvider || "both";
  if (provider === "gumroad") {
    return verifyWithGumroad(licenseKey, fetchImpl, config.gumroad);
  }
  if (provider === "creem") {
    return verifyWithCreem(licenseKey, fetchImpl, config.creem);
  }
  // Try configured providers in order
  const gRes = await verifyWithGumroad(licenseKey, fetchImpl, config.gumroad);
  if (gRes.valid) return gRes;
  if (config.creem?.productId && !config.creem.productId.startsWith("REPLACE_")) {
    const cRes = await verifyWithCreem(licenseKey, fetchImpl, config.creem);
    if (cRes.valid) return cRes;
  }
  return gRes;
}

export { STORAGE_KEY };
