#!/bin/sh
# PreToolUse hook for Grok Build: denies shell commands that touch secret files.
# Permission deny rules already cover the Read/Edit tools; this is a second guard for Bash.
# Grok sends the event as JSON on stdin ({"toolInput": {"command": "..."}}) and reads a
# decision from stdout. Hook failures fail open, so keep this script simple.
# Install: copy this file and block-secret-reads.json into ~/.grok/hooks/ and chmod +x it.
input=$(cat)
cmd=$(printf '%s' "$input" | tr '\n' ' ' | sed -n 's/.*"command"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
# Example files are fine to read; remove them before looking for real secrets.
cmd=$(printf '%s' "$cmd" | sed 's/\.env\.example//g; s/\.env\.sample//g')
case "$cmd" in
  *".env"*|*"id_rsa"*|*"id_ed25519"*|*".pem"*|*"credentials.json"*|*".netrc"*)
    echo '{"decision":"deny","reason":"This command touches a secret file. Ask the user for only the value you need."}'
    exit 0 ;;
esac
echo '{"decision":"defer"}'
exit 0
