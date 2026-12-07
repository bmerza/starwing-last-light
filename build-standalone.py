#!/usr/bin/env python3
"""Bundle the ES modules into a classic script so index.html works from file://.

Run from the project root:
    python3 build-standalone.py

The modular sources remain the source of truth. This script only generates
build/game.bundle.js, which index.html loads directly.
"""

from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / "build"
BUILD.mkdir(exist_ok=True)


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def strip_imports(code: str) -> str:
    # Handles single-line and multi-line static imports.
    return re.sub(
        r'^\s*import\s+[\s\S]*?from\s+["\'][^"\']+["\']\s*;?\s*$',
        "",
        code,
        flags=re.MULTILINE,
    )


def strip_exports(code: str) -> str:
    return re.sub(r"^export\s+", "", code, flags=re.MULTILINE)


def exported_names(code: str) -> list[str]:
    return re.findall(
        r"^export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)",
        code,
        flags=re.MULTILINE,
    )


def module_iife(global_name: str, code: str) -> str:
    names = exported_names(code)
    body = strip_exports(strip_imports(code)).strip()
    returned = ", ".join(names)
    return (
        f"const {global_name} = (function () {{\n"
        f'"use strict";\n'
        f"{body}\n"
        f"return {{ {returned} }};\n"
        f"}})();\n"
    )


# ---------------------------------------------------------------------------
# Three.js: strip the single final export statement and return its namespace.
# ---------------------------------------------------------------------------
three_source = read("vendor/three.module.js")
three_match = re.search(r"export\s*\{([\s\S]*?)\};?\s*$", three_source)
if not three_match:
    raise SystemExit("Could not find the Three.js export block.")

three_names = [name.strip() for name in three_match.group(1).split(",") if name.strip()]
three_body = three_source[: three_match.start()].rstrip()
three_iife = (
    "const THREE = (function () {\n"
    '"use strict";\n'
    f"{three_body}\n"
    f"return {{ {', '.join(three_names)} }};\n"
    "})();\n"
)

# ---------------------------------------------------------------------------
# Game modules. Each module gets its own IIFE so top-level names cannot clash.
# ---------------------------------------------------------------------------
data_iife = module_iife("DATA", read("src/data.js"))
audio_iife = module_iife("AUDIO", read("src/audio.js"))
factories_iife = module_iife("FACTORIES", read("src/factories.js"))

data_names = exported_names(read("src/data.js"))
audio_names = exported_names(read("src/audio.js"))
factory_names = exported_names(read("src/factories.js"))

game_source = strip_imports(read("src/game.js")).strip()

bundle = f"""/* STARWING // LAST LIGHT — generated standalone bundle.
 * Source: src/*.js + vendor/three.module.js
 * Regenerate with: python3 build-standalone.py
 */
(function () {{
"use strict";

{three_iife}
{data_iife}
{audio_iife}
{factories_iife}

const {{ {', '.join(data_names)} }} = DATA;
const {{ {', '.join(audio_names)} }} = AUDIO;
const {{ {', '.join(factory_names)} }} = FACTORIES;

{game_source}
}})();
"""

out = BUILD / "game.bundle.js"
out.write_text(bundle, encoding="utf-8")
print(f"Wrote {out.relative_to(ROOT)} ({out.stat().st_size:,} bytes)")
