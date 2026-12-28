#!/usr/bin/env python3
"""Build, validate and package ThreadVault Chrome Extension (MV3) + Store Promo Art."""
from pathlib import Path
import hashlib
import json
import re
import shutil
import zipfile
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
EXT_SRC = ROOT / "extension"
DIST = ROOT / "dist"
BUILD_DIR = DIST / "unpacked"
PROMO_DIR = DIST / "promo"
ZIP_PATH = DIST / "threadvault-chrome-v1.0.0.zip"


def strip_esm(code: str) -> str:
    # Strip top-level ES import lines and export keywords for classic MV3 scripts
    lines = []
    skip_multiline_import = False
    for line in code.splitlines():
        s = line.strip()
        if skip_multiline_import:
            if "from " in s and s.endswith(";"):
                skip_multiline_import = False
            continue
        if s.startswith("import "):
            if not (s.endswith(";") and " from " in s):
                skip_multiline_import = True
            continue
        if re.match(r"^export\s+\{[^}]*\};?$", s):
            continue
        line = re.sub(r"^export\s+(async\s+function|function|const|let|var|class)\b", r"\1", line)
        lines.append(line)
    return "\n".join(lines)


def bundle_files(paths):
    parts = ["/* Auto-bundled by tools/build.py — zero external runtime deps */\n(function() {\n'use strict';\n"]
    for p in paths:
        parts.append(f"\n// --- {p.relative_to(ROOT).as_posix()} ---\n")
        parts.append(strip_esm(p.read_text(encoding="utf-8")))
        parts.append("\n")
    parts.append("\n})();\n")
    return "".join(parts)


def make_icon(size: int, out_path: Path):
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(s * 0.22)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=r, fill="#0b1220")
    pad = int(s * 0.08)
    d.rounded_rectangle([pad, pad, s - pad - 1, s - pad - 1], radius=int(r * 0.8), fill="#0f766e")
    # Stylized 'T' + 3 outline bars
    d.rectangle([int(s * 0.23), int(s * 0.30), int(s * 0.77), int(s * 0.39)], fill="#ffffff")
    d.rectangle([int(s * 0.44), int(s * 0.39), int(s * 0.54), int(s * 0.74)], fill="#ffffff")
    for idx, w in enumerate((0.18, 0.13, 0.18)):
        y0 = int(s * (0.49 + idx * 0.095))
        y1 = y0 + max(2, int(s * 0.055))
        x0 = int(s * 0.60)
        x1 = x0 + int(s * w)
        d.rounded_rectangle([x0, y0, x1, y1], radius=max(1, int(s * 0.025)), fill="#ccfbf1")
    out = img.resize((size, size), Image.Resampling.LANCZOS)
    out.save(out_path, "PNG")


def load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in candidates:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def make_promos():
    PROMO_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Chrome Web Store 1280x800 Hero Screenshot
    W, H = 1280, 800
    im = Image.new("RGB", (W, H), "#0b1220")
    d = ImageDraw.Draw(im)
    # Subtle accent bar
    d.rectangle([0, 0, W, 10], fill="#14b8a6")
    # Left copy column
    d.rounded_rectangle([64, 72, 276, 110], radius=19, fill="#112a36", outline="#14b8a6", width=2)
    d.text((88, 81), "100% LOCAL · ZERO CLOUD", fill="#5eead4", font=load_font(15, True))
    d.text((64, 136), "ThreadVault", fill="#ffffff", font=load_font(62, True))
    d.text((64, 214), "AI Chat Outline & Clean Exporter", fill="#94a3b8", font=load_font(28, False))

    bullets = [
        "Works on ChatGPT, Claude, Gemini, DeepSeek, Perplexity & NotebookLM",
        "Floating Thread Outline with instant jump-to-prompt & search",
        "Clean Markdown (.md) with fenced code, tables & LaTeX math",
        "Obsidian YAML frontmatter, Vector PDF (zero code cutoffs) & JSON",
        "No subscriptions — Free forever core, $14.99 Lifetime Pro",
    ]
    y = 292
    for b in bullets:
        d.ellipse([66, y + 7, 78, y + 19], fill="#2dd4bf")
        d.text((92, y), b, fill="#e2e8f0", font=load_font(20, False))
        y += 50

    # Right mock browser + ThreadVault drawer card
    d.rounded_rectangle([770, 72, 1216, 728], radius=20, fill="#111b2e", outline="#334155", width=2)
    d.rounded_rectangle([770, 72, 1216, 126], radius=20, fill="#0f172a")
    d.text((796, 88), "ThreadVault  ·  Claude  ·  12 turns", fill="#ffffff", font=load_font(18, True))
    d.rounded_rectangle([1142, 84, 1196, 112], radius=14, fill="#3f330d")
    d.text((1154, 90), "PRO", fill="#fde047", font=load_font(14, True))

    items = [
        ("Prompt #1", "Design a zero-backend Gumroad license gate...", True),
        ("Claude #2", "Use MV3 service worker + chrome.storage cache...", True),
        ("Prompt #3", "Export clean Obsidian YAML + fenced SQL...", True),
        ("Claude #4", "Here is the deterministic YAML formatter...", False),
        ("Prompt #5", "Fix horizontal code clipping on print PDF", True),
    ]
    iy = 148
    for role, txt, checked in items:
        d.rounded_rectangle([792, iy, 1194, iy + 78], radius=12, fill="#1e293b", outline="#14b8a6" if checked else "#334155", width=2 if checked else 1)
        d.rounded_rectangle([808, iy + 16, 828, iy + 36], radius=5, fill="#0f766e" if checked else "#0b1220", outline="#2dd4bf", width=2)
        if checked:
            d.text((813, iy + 15), "v", fill="#ffffff", font=load_font(15, True))
        d.text((842, iy + 14), role, fill="#5eead4" if role.startswith("Prompt") else "#cbd5e1", font=load_font(14, True))
        d.text((842, iy + 40), txt, fill="#e2e8f0", font=load_font(15, False))
        iy += 90

    d.rounded_rectangle([792, 608, 1194, 654], radius=10, fill="#0f766e")
    d.text((868, 620), "Export Clean Markdown (.md)", fill="#ffffff", font=load_font(18, True))
    d.rounded_rectangle([792, 666, 988, 706], radius=10, fill="#1e293b", outline="#475569")
    d.text((826, 676), "Obsidian YAML", fill="#f8fafc", font=load_font(16, True))
    d.rounded_rectangle([998, 666, 1194, 706], radius=10, fill="#1e293b", outline="#475569")
    d.text((1044, 676), "Vector PDF", fill="#f8fafc", font=load_font(16, True))

    im.save(PROMO_DIR / "cws-hero-1280x800.png", "PNG")

    # 2. Chrome Web Store 440x280 Small Promo Tile
    tile = Image.new("RGB", (440, 280), "#0b1220")
    dt = ImageDraw.Draw(tile)
    dt.rectangle([0, 0, 440, 8], fill="#14b8a6")
    dt.rounded_rectangle([28, 32, 88, 92], radius=14, fill="#0f766e")
    dt.text((40, 44), "TV", fill="#ffffff", font=load_font(28, True))
    dt.text((104, 34), "ThreadVault", fill="#ffffff", font=load_font(30, True))
    dt.text((104, 70), "Local AI Chat Outline & Exporter", fill="#5eead4", font=load_font(15, True))
    dt.text((28, 122), "ChatGPT · Claude · Gemini · DeepSeek", fill="#cbd5e1", font=load_font(17, False))
    dt.text((28, 152), "Markdown · Obsidian · Vector PDF · JSON", fill="#94a3b8", font=load_font(16, False))
    dt.rounded_rectangle([28, 200, 214, 244], radius=10, fill="#0f766e")
    dt.text((46, 212), "100% Local Privacy", fill="#ffffff", font=load_font(16, True))
    dt.rounded_rectangle([226, 200, 412, 244], radius=10, fill="#1e293b", outline="#fde047")
    dt.text((248, 212), "$14.99 Lifetime Pro", fill="#fde047", font=load_font(16, True))
    tile.save(PROMO_DIR / "cws-tile-440x280.png", "PNG")


def main():
    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    icons_dir = BUILD_DIR / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)

    # Icons (both in extension/icons and dist/unpacked/icons)
    for sz in (16, 32, 48, 128):
        make_icon(sz, EXT_SRC / "icons" / f"icon{sz}.png")
        shutil.copy2(EXT_SRC / "icons" / f"icon{sz}.png", icons_dir / f"icon{sz}.png")

    # Manifest & static popup files
    shutil.copy2(EXT_SRC / "manifest.json", BUILD_DIR / "manifest.json")
    shutil.copy2(EXT_SRC / "src" / "popup.html", BUILD_DIR / "popup.html")
    shutil.copy2(EXT_SRC / "src" / "popup.css", BUILD_DIR / "popup.css")

    # Bundles
    src = EXT_SRC / "src"
    (BUILD_DIR / "background.js").write_text(
        bundle_files([src / "config.js", src / "core" / "license.js", src / "background.js"]),
        encoding="utf-8",
    )
    (BUILD_DIR / "content.bundle.js").write_text(
        bundle_files([
            src / "config.js",
            src / "core" / "markdown.js",
            src / "core" / "adapters.js",
            src / "core" / "exporters.js",
            src / "content.js",
        ]),
        encoding="utf-8",
    )
    (BUILD_DIR / "popup.bundle.js").write_text(
        bundle_files([src / "config.js", src / "popup.js"]),
        encoding="utf-8",
    )

    # Validate manifest references
    manifest = json.loads((BUILD_DIR / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["manifest_version"] == 3
    for rel in [
        manifest["background"]["service_worker"],
        manifest["action"]["default_popup"],
        *manifest["icons"].values(),
        *manifest["content_scripts"][0]["js"],
    ]:
        assert (BUILD_DIR / rel).is_file(), f"Missing referenced file: {rel}"

    # Package ZIP
    if ZIP_PATH.exists():
        ZIP_PATH.unlink()
    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for f in sorted(BUILD_DIR.rglob("*")):
            if f.is_file():
                zf.write(f, f.relative_to(BUILD_DIR).as_posix())

    digest = hashlib.sha256(ZIP_PATH.read_bytes()).hexdigest()
    (DIST / (ZIP_PATH.name + ".sha256")).write_text(f"{digest}  {ZIP_PATH.name}\n", encoding="utf-8")

    make_promos()
    print(f"BUILT {ZIP_PATH} ({ZIP_PATH.stat().st_size} bytes)")
    print(f"SHA256 {digest}")
    print(f"PROMOS {PROMO_DIR}")


if __name__ == "__main__":
    main()
