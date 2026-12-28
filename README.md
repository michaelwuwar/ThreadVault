# ThreadVault — Local AI Chat Outline & Clean Exporter

Floating thread outline and 100% local Markdown, Obsidian YAML, clean vector PDF, JSON & NotebookLM exporter for **ChatGPT, Claude, Gemini, DeepSeek, Perplexity & NotebookLM**.

- **Website & Live Demo**: https://michaelwuwar.github.io/ThreadVault/
- **Privacy**: 100% local in-browser processing. No `<all_urls>` permission. No telemetry.
- **Monetization**: Core outline + Markdown export free forever; Lifetime Pro ($14.99 one-time) via Gumroad / Creem License Key.

## Build & Test

```bash
node --test tests/threadvault.test.mjs
python tools/build.py
```

Outputs:
- `dist/unpacked/` — Load directly via `chrome://extensions` → Load unpacked
- `dist/threadvault-chrome-v1.0.0.zip` — Ready to upload to Chrome Web Store
- `dist/promo/` — Chrome Web Store 1280×800 hero & 440×280 tile graphics
- `LAUNCH_PLAYBOOK.md` — Exact 10-minute Gumroad / Creem / Chrome Web Store / Reddit launch steps
