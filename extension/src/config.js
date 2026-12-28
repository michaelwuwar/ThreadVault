/**
 * ThreadVault single-point monetization & storefront configuration.
 *
 * After creating your product on Gumroad (fastest, direct PayPal payout)
 * or Creem (3.9% + $0.40 MoR), paste the product ID / checkout URL below
 * and re-run `python tools/build.py`.
 */
export const THREADVAULT_CONFIG = {
  appName: "ThreadVault",
  version: "1.0.0",
  priceDisplay: "$14.99 one-time",
  websiteUrl: "https://michaelwuwar.github.io/ThreadVault/",
  supportEmail: "warlinestudio@gmail.com",

  // Primary checkout link opened when a free user clicks "Upgrade to Pro"
  checkoutUrl: "https://michaelwuwar.github.io/ThreadVault/#pricing",

  // License verification provider: "gumroad" | "creem" | "both"
  licenseProvider: "both",

  gumroad: {
    // Replace with your Gumroad product ID from Dashboard -> Product -> Content -> License key
    productId: "REPLACE_WITH_GUMROAD_PRODUCT_ID",
    productPermalink: "threadvault-pro",
    verifyEndpoint: "https://api.gumroad.com/v2/licenses/verify",
  },

  creem: {
    // Optional: if selling via Creem.io, add your public validation proxy or Creem product ID
    productId: "REPLACE_WITH_CREEM_PRODUCT_ID",
    validateEndpoint: "https://api.creem.io/v1/licenses/validate",
  },

  // Days to trust a verified license offline before refreshing
  offlineGraceDays: 30,
};
