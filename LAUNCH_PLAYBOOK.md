# ThreadVault 10-Minute Launch Playbook (Route A — Overseas USD Auto-Monetization)

All engineering, testing, packaging, Chrome Web Store promo images, and the live compliance website (`Privacy`, `Terms`, `Refund`, `Pricing`) are ready. Complete these 3 account steps to start collecting USD automatically:

---

## Step 1: Create Your Payment Product (5 minutes — Zero Overseas Company Needed)

### Option 1A — Fastest (Uses Your Existing PayPal): Gumroad
1. Log in to [Gumroad](https://gumroad.com/) and connect your PayPal payout account.
2. Click **New Product** → Digital product → Name: `ThreadVault Lifetime Pro` → Price: **`$14.99`** (one-time).
3. In the **Content** tab, toggle ON **"Generate a unique license key per sale"**.
4. Copy the **Product ID** shown under License Key settings and your checkout URL (e.g., `https://michaelwuwar.gumroad.com/l/threadvault-pro`).
5. Paste both into `extension/src/config.js` (`checkoutUrl` and `gumroad.productId`) and update the Buy button link in `site/index.html`, then run `python tools/build.py`.

### Option 1B — Lower Fee & Direct China Bank/Alipay Payout: Creem (`creem.io`)
1. Register on [creem.io](https://www.creem.io/) using your Chinese passport.
2. Submit your live storefront URL (`https://michaelwuwar.github.io/ThreadVault/`) — it already includes the required `Pricing`, `Privacy Policy`, `Terms of Service`, and `14-Day Refund Policy` pages.
3. Create a `$14.99` one-time product with License Keys enabled, paste the `productId` and `checkoutUrl` into `extension/src/config.js`, and re-run `python tools/build.py`.

---

## Step 2: Upload to Chrome Web Store (5 minutes — Built-in Organic Search Traffic)

1. Open [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) ($5 one-time registration fee if new).
2. Upload **`dist/threadvault-chrome-v1.0.0.zip`**.
3. Upload Promo Art from **`dist/promo/`**:
   - Screenshot 1: `cws-hero-1280x800.png`
   - Small Promo Tile: `cws-tile-440x280.png`
4. Copy-paste these **ASO-optimized Store Listing fields**:
   - **Title**: `ThreadVault — AI Chat Outline & Clean Exporter (Markdown, Obsidian, PDF)`
   - **Summary (132 chars max)**: `Floating outline & 100% local Markdown, Obsidian YAML, clean PDF, JSON & NotebookLM exporter for ChatGPT, Claude, Gemini & DeepSeek.`
   - **Category**: Productivity
   - **Privacy Policy URL**: `https://michaelwuwar.github.io/ThreadVault/privacy.html`
5. Copy-paste these **Privacy & Permission Justifications** (passes CWS review fast):
   - **Single Purpose**: `Provide a local thread outline drawer and local conversation export (Markdown, HTML/PDF, JSON, NotebookLM text) on supported AI chat web applications.`
   - **`storage`**: `Stores the user's locally cached license verification state and UI export preferences.`
   - **`activeTab`**: `Detects the active AI chat tab when the user clicks the extension popup to trigger a local export.`
   - **Host permissions**: `Strictly scoped to the 6 supported AI chat sites (ChatGPT, Claude, Gemini, DeepSeek, Perplexity, NotebookLM) for local DOM parsing, plus Gumroad/Creem license APIs only when the user clicks Activate License.`
   - **Data Usage**: Check **"I do not collect or transmit user data."**

---

## Step 3: Free Cold-Start Traffic Posts (First 10–50 Paying Users)

Post on `r/SideProject`, `r/chrome_extensions`, `r/ObsidianMD`, and X / Product Hunt:

> **Title**: I got tired of $9/mo AI chat exporter subscriptions and broken Print-to-PDF code cutoffs, so I built a 100% local exporter with a $14.99 lifetime option
>
> **Body**:
> Every time I had an 80-turn debugging thread in Claude or ChatGPT, two things drove me crazy:
> 1. Scrolling forever to find an earlier prompt;
> 2. Exporting to PDF clipped wide code blocks or required sending my private chats to someone's cloud server for $9/month.
>
> So I built **ThreadVault** — runs 100% locally in your browser with zero `<all_urls>` permissions:
> - **Free forever**: Floating thread outline + instant search + full Clean Markdown (`.md`) export with fenced code languages, tables, and KaTeX math intact across ChatGPT, Claude, Gemini, DeepSeek, Perplexity, and NotebookLM.
> - **Optional $14.99 one-time Lifetime Pro**: Selective turn picking (skip retries), Obsidian/Notion YAML frontmatter, clean vector PDF view (3 themes, zero code clipping), JSON, and NotebookLM source packs.
>
> Live demo & details: https://michaelwuwar.github.io/ThreadVault/
> Feedback welcome — especially if any site DOM layout needs tweaking!
