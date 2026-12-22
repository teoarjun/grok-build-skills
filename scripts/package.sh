#!/usr/bin/env bash
# Run the self-tests, then zip this skill for sharing or upload.
# Usage: bash scripts/package.sh [out-dir]     → <out-dir>/grok-build-skill.zip
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out="${1:-$here/..}"
mkdir -p "$out"; out="$(cd "$out" && pwd)"
bash "$here/tests/run.sh" >/dev/null || { echo "Self-tests failed; run: bash tests/run.sh" >&2; exit 1; }
zip_path="$out/grok-build-skill.zip"
rm -f "$zip_path"
(cd "$here/.." && zip -qr "$zip_path" "$(basename "$here")" -x '*/.git/*' '*/node_modules/*' '*.DS_Store')
echo "Wrote $zip_path ($(du -k "$zip_path" | cut -f1) KB, $(unzip -l "$zip_path" | tail -1 | awk '{print $2}') files)"
