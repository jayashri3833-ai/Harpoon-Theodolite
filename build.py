"""Zero-dependency production bundler for Harpoon Theodolite."""

from __future__ import annotations

import re
import shutil
from pathlib import Path

IMPORT_RE = re.compile(
    r"^\s*import\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)?(?:\s*,\s*\{[^}]*\})?\s+from\s+['\"]([^'\"]+)['\"];?\s*$",
    re.MULTILINE | re.DOTALL,
)
EXPORT_DECL_RE = re.compile(
    r"^export\s+(?=(?:class|function|const|let|var|async\s+function)\b)",
    re.MULTILINE,
)


def collect_modules_in_order(entry: Path) -> list[Path]:
    """Topologically orders ES modules reachable from entry."""
    visited: set[Path] = set()
    ordered: list[Path] = []

    def visit(mod_path: Path) -> None:
        resolved = mod_path.resolve()
        if resolved in visited:
            return
        visited.add(resolved)
        src = resolved.read_text(encoding="utf-8")
        for match in IMPORT_RE.finditer(src):
            rel = match.group(1)
            dep = (resolved.parent / rel).resolve()
            if not dep.exists():
                raise FileNotFoundError(f"Missing module import '{rel}' in {resolved}")
            visit(dep)
        ordered.append(resolved)

    visit(entry)
    return ordered


def strip_module_syntax(source: str) -> str:
    """Removes ES import/export wrappers while preserving declarations intact."""
    cleaned = IMPORT_RE.sub("", source)
    cleaned = EXPORT_DECL_RE.sub("", cleaned)
    return cleaned.strip()


def compact_css(css_text: str) -> str:
    """Strips CSS comments and collapses redundant whitespace safely."""
    no_comments = re.sub(r"/\*[\s\S]*?\*/", "", css_text)
    lines = [line.strip() for line in no_comments.splitlines() if line.strip()]
    return "\n".join(lines)


def build() -> None:
    root = Path(__file__).resolve().parent
    dist_dir = root / "dist"
    if dist_dir.exists():
        shutil.rmtree(dist_dir)
    (dist_dir / "assets").mkdir(parents=True, exist_ok=True)

    entry = root / "src" / "main.js"
    modules = collect_modules_in_order(entry)

    bundle_parts = ["(() => {", "'use strict';"]
    for mod in modules:
        rel_name = mod.relative_to(root).as_posix()
        body = strip_module_syntax(mod.read_text(encoding="utf-8"))
        bundle_parts.append(f"// --- {rel_name} ---")
        bundle_parts.append(body)
    bundle_parts.append("})();")

    js_bundle = "\n".join(bundle_parts) + "\n"
    js_out = dist_dir / "assets" / "app.bundle.js"
    js_out.write_text(js_bundle, encoding="utf-8")

    css_src = root / "src" / "styles" / "main.css"
    css_out = dist_dir / "assets" / "main.min.css"
    css_out.write_text(compact_css(css_src.read_text(encoding="utf-8")) + "\n", encoding="utf-8")

    assets_src = root / "assets"
    if assets_src.exists():
        for item in assets_src.rglob("*"):
            if item.is_file():
                rel = item.relative_to(assets_src)
                dest = dist_dir / "assets" / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(item, dest)

    index_src = (root / "index.html").read_text(encoding="utf-8")
    prod_html = index_src.replace(
        '<link rel="stylesheet" href="./src/styles/main.css" />',
        '<link rel="stylesheet" href="./assets/main.min.css" />',
    ).replace(
        '<script type="module" src="./src/main.js"></script>',
        '<script defer src="./assets/app.bundle.js"></script>',
    )
    (dist_dir / "index.html").write_text(prod_html, encoding="utf-8")

    print(
        f"Built {len(modules)} modules -> dist/ "
        f"(JS: {js_out.stat().st_size:,} bytes, CSS: {css_out.stat().st_size:,} bytes)"
    )


if __name__ == "__main__":
    build()
