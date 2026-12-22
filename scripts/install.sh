#!/usr/bin/env bash
# Install this skill where your agents look for it. Copies files only; changes no settings.
# Usage: bash scripts/install.sh [grok|claude|agents|all] [--project <dir>]
#   grok    ~/.grok/skills/grok-build       (Grok Build, user scope)
#   claude  ~/.claude/skills/grok-build     (Claude Code; Grok Build reads it too)
#   agents  ~/.agents/skills/grok-build     (Codex and Grok Build)
#   --project <dir>  install into <dir>/.grok/skills/grok-build instead (share through git)
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="${1:-grok}"
project=""
if [ "${2:-}" = "--project" ]; then project="${3:?--project needs a folder}"; fi
copy() {
  local dest="$1"
  mkdir -p "$dest"
  # copy everything except tests and git data
  (cd "$here" && tar --exclude=./tests --exclude=./.git -cf - .) | (cd "$dest" && tar -xf -)
  echo "Installed to $dest"
}
if [ -n "$project" ]; then copy "$project/.grok/skills/grok-build"; exit 0; fi
case "$target" in
  grok)   copy "$HOME/.grok/skills/grok-build" ;;
  claude) copy "$HOME/.claude/skills/grok-build" ;;
  agents) copy "$HOME/.agents/skills/grok-build" ;;
  all)    copy "$HOME/.grok/skills/grok-build"; copy "$HOME/.claude/skills/grok-build"; copy "$HOME/.agents/skills/grok-build"
          echo "Note: Grok Build now sees the skill in three places and uses the ~/.grok copy." ;;
  *) echo "Unknown target: $target (use grok, claude, agents or all)" >&2; exit 2 ;;
esac
echo "Check it: grok inspect   (look for grok-build in the Skills list)"
