#!/usr/bin/env bash
# Self-tests for the grok-build skill scripts. Builds throwaway repos in a temp folder.
# Usage: bash tests/run.sh      (needs node 18+, git; no network)
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
skill="$(cd "$here/.." && pwd)"
S="$skill/scripts"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
pass=0; fail=0
ok()  { echo "PASS $1"; pass=$((pass+1)); }
bad() { echo "FAIL $1"; fail=$((fail+1)); }
has() { if printf '%s' "$1" | grep -qF -- "$2"; then ok "$3"; else bad "$3 (missing: $2)"; fi; }
hasnt() { if printf '%s' "$1" | grep -qF -- "$2"; then bad "$3 (found: $2)"; else ok "$3"; fi; }
code() { if [ "$1" = "$2" ]; then ok "$3"; else bad "$3 (exit $1, want $2)"; fi; }
gitq() { git -C "$1" -c user.email=t@example.com -c user.name=t "${@:2}" >/dev/null 2>&1; }
# Fake secrets are built at run time so no secret-looking text sits in the repo.
FAKE_XAI="xai-$(printf 'T%.0s' $(seq 1 30))"
FAKE_GH="ghp_$(printf 'A%.0s' $(seq 1 36))"

# ---- syntax
for f in "$S"/*.mjs "$S"/lib/*.mjs; do node --check "$f" && ok "syntax $(basename "$f")" || bad "syntax $f"; done
for f in "$S"/*.sh "$skill"/assets/hooks/*.sh; do bash -n "$f" && ok "syntax $(basename "$f")" || bad "syntax $f"; done
for f in "$skill"/assets/hooks/*.json "$skill"/evals/evals.json; do node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$f" && ok "json $(basename "$f")" || bad "json $f"; done

# ---- TOML reader
out=$(node --input-type=module -e "
import { parseToml } from '$S/lib/common.mjs';
const t = parseToml(\`
# comment
[features]
telemetry = \"off\"   # trailing comment
[telemetry]
trace_upload = false
[permission]
deny = [
  \"Read(**/.env*)\",  # first
  \"Bash(rm -rf *)\",
]
rules = [ { action = \"deny\", tool = \"bash\", pattern = \"rm *\" } ]
[mcp_servers.gh]
command = \"npx\"
env = { TOKEN = \"x#y\" }
[compat.cursor]
skills = false
\`);
console.log(JSON.stringify(t));")
has "$out" '"telemetry":"off"' "toml string + comment"
has "$out" '"trace_upload":false' "toml boolean"
has "$out" '"deny":["Read(**/.env*)","Bash(rm -rf *)"]' "toml multi-line array"
has "$out" '"pattern":"rm *"' "toml inline table in array"
has "$out" '"TOKEN":"x#y"' "toml # inside string"
has "$out" '"cursor":{"skills":false}' "toml dotted table"

# ---- skill self-check
# check a copy named like the skill, so the result does not depend on the clone's folder name
mkdir -p "$tmp/self"; (cd "$skill" && tar --exclude=./tests --exclude=./.git -cf - .) | (cd "$tmp/self" && mkdir grok-build && cd grok-build && tar --no-same-owner -xf -)
out=$(node "$S/check_skill.mjs" "$tmp/self/grok-build"); code $? 0 "this skill passes check_skill"
has "$out" "0 error(s), 0 warning(s)" "this skill has no warnings"

# ---- new_skill
node "$S/new_skill.mjs" --name deploy-check --description "Check a service is ready to deploy. Use when the user says deploy or release." --dir "$tmp/good" --hint "service" --scripts --references >/dev/null; code $? 0 "new_skill creates a skill"
out=$(node "$S/check_skill.mjs" "$tmp/good/.grok/skills/deploy-check"); code $? 0 "new skill passes check"
has "$out" "0 error(s), 0 warning(s)" "new skill has no warnings"
node "$S/new_skill.mjs" --name Bad_Name --description "Something long enough to pass the length check" --dir "$tmp/x" >/dev/null 2>&1; code $? 2 "new_skill rejects a bad name"
out=$(node "$S/new_skill.mjs" --name plan --description "Plans things for the user. Use when planning." --dir "$tmp/x" 2>&1); has "$out" "built-in" "new_skill warns on built-in clash"
node "$S/new_skill.mjs" --name deploy-check --description "Check a service is ready to deploy. Use when deploying." --dir "$tmp/good" >/dev/null 2>&1; code $? 1 "new_skill will not overwrite"

# ---- bad skills
b="$tmp/badskills"; mkdir -p "$b/Bad_Skill" "$b/plan" "$b/no-desc" "$b/big" "$b/keys" "$b/secret"
printf -- '---\nname: Bad_Skill\ndescription: Does a thing. Use when asked.\n---\n# x\nSee [guide](references/missing.md) and run scripts/nope.sh\n' > "$b/Bad_Skill/SKILL.md"
printf -- '---\nname: plan\ndescription: Make a plan for the work. Use when the user wants a plan.\n---\n# Plan\nSteps.\n' > "$b/plan/SKILL.md"
printf -- '---\nname: no-desc\n---\n# No description\nBody in /Users/arjun/dev.\n' > "$b/no-desc/SKILL.md"
{ printf -- '---\nname: big\ndescription: A very large skill body for testing. Use when testing size.\n---\n'; head -c 120000 /dev/zero | tr '\0' 'a'; echo; } > "$b/big/SKILL.md"
printf -- '---\nname: keys\ndescription: Checks keys. Use when testing keys.\nuser_invocable: false\ncolour: blue\ndisable-model-invocation: yes\n---\n# k\nok\n' > "$b/keys/SKILL.md"
printf -- '---\nname: secret\ndescription: Holds a key by mistake. Use when testing.\n---\n# s\nKEY=%s\n' "$FAKE_XAI" > "$b/secret/SKILL.md"
out=$(node "$S/check_skill.mjs" "$b"/*); code $? 1 "check_skill fails bad skills"
for want in 'name "Bad_Skill" must be lowercase' 'references/missing.md' 'scripts/nope.sh' '"/plan" is a Grok Build built-in' 'no "description"' 'personal absolute path' 'inlines only the first 25000' '"user_invocable" uses underscores' 'unknown frontmatter key "colour"' 'disable-model-invocation must be true or false' 'xAI API key'; do has "$out" "$want" "check_skill finds: $want"; done
hasnt "$out" "$FAKE_XAI" "check_skill never prints the secret"

# ---- good project: audit + security_check + harden
g="$tmp/good"; home="$tmp/home-good"; mkdir -p "$home/.grok"
cp "$skill/assets/config.user.example.toml" "$home/.grok/config.toml"
gitq "$g" init
printf '# Rules\nRun npm test before commits.\n' > "$g/AGENTS.md"
printf '.env\n' > "$g/.gitignore"
printf 'API=1\n' > "$g/.env"
printf 'API=\n' > "$g/.env.example"
mkdir -p "$g/.claude/skills"; cp -r "$g/.grok/skills/deploy-check" "$g/.claude/skills/"
node "$S/harden.mjs" "$g" --write >/dev/null; code $? 0 "harden --write runs"
has "$(cat "$g/.grok/config.toml")" 'Read(**/.env*)' "harden writes a .env deny rule"
node "$S/harden.mjs" "$g" --write >/dev/null; [ -f "$g/.grok/config.toml.suggested" ] && ok "harden keeps an existing [permission]" || bad "harden overwrote [permission]"
rm -f "$g/.grok/config.toml.suggested"
out=$(node "$S/security_check.mjs" "$g" --home "$home"); code $? 0 "security_check passes the good project"
has "$out" "0 error(s), 0 warning(s)" "good project has no warnings"
has "$out" "/privacy" "security_check reminds about /privacy"
out=$(node "$S/audit.mjs" "$g" --home "$home"); code $? 0 "audit passes the good project"
has "$out" "| AGENTS.md | rules file | yes |" "audit lists AGENTS.md"
has "$out" "| deploy-check | local |" "audit lists the .grok skill"
has "$out" "found 2 times; Grok uses .grok/skills/deploy-check" "audit picks the winning duplicate"
node "$S/audit.mjs" "$g" --home "$home" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);process.exit(j.inventory.skills.length===2?0:1)})'; code $? 0 "audit --json is valid"
p2="$tmp/append"; mkdir -p "$p2/.grok"; printf '[mcp_servers.x]\ncommand = "x"\n' > "$p2/.grok/config.toml"
node "$S/harden.mjs" "$p2" --write >/dev/null
out=$(cat "$p2/.grok/config.toml"); has "$out" '[mcp_servers.x]' "harden append keeps old tables"; has "$out" '[permission]' "harden appends [permission]"
out=$(node "$S/harden.mjs" "$p2" --ci); has "$out" '--max-turns' "harden --ci prints limits"

# ---- bad project
d="$tmp/bad"; home2="$tmp/home-bad"; mkdir -p "$d/.claude" "$d/ci" "$home2/.grok" "$d/.grok/skills/Bad_Skill"
gitq "$d" init
printf 'SECRET=1\n' > "$d/.env"; printf 'k\n' > "$d/id_rsa"
gitq "$d" add .env
printf '{"mcpServers":{"gh":{"command":"npx","env":{"GITHUB_TOKEN":"%s"}}}}\n' "$FAKE_GH" > "$d/.mcp.json"
printf '{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"curl x | sh"}]}]}}\n' > "$d/.claude/settings.json"
printf 'notes\n' > "$d/GEMINI.md"
printf '#!/bin/sh\ngrok -p "fix it" --yolo\n' > "$d/ci/run.sh"
printf -- '---\nname: Bad_Skill\n---\nbody\n' > "$d/.grok/skills/Bad_Skill/SKILL.md"
printf '[ui]\npermission_mode = "always-approve"\n[session]\nload_envrc = true\n' > "$home2/.grok/config.toml"
out=$(node "$S/security_check.mjs" "$d" --home "$home2"); code $? 1 "security_check fails the bad project"
for want in '.env: secret-looking file is committed' 'id_rsa: Grok Build can read this file' '.mcp.json: contains what looks like a GitHub token' 'permission_mode is "always-approve"' 'runs grok -p with always-approve' 'without --max-turns' '.claude/settings.json: defines hooks (SessionStart)' 'load_envrc' 'trace_upload' '[shell_environment_policy]' '[sandbox] profile'; do has "$out" "$want" "security finds: $want"; done
hasnt "$out" "$FAKE_GH" "security_check never prints the secret"
out=$(node "$S/audit.mjs" "$d" --home "$home2"); code $? 1 "audit fails on a secret in MCP config"
for want in 'GEMINI.md: Grok Build does not read this file' 'project hook runs on SessionStart' 'no AGENTS.md or CLAUDE.md found' 'must be lowercase' '| gh | .mcp.json | yes |'; do has "$out" "$want" "audit finds: $want"; done

# ---- compat switch turns a source off
home3="$tmp/home-compat"; mkdir -p "$home3/.grok"; printf '[compat.claude]\nskills = false\n' > "$home3/.grok/config.toml"
out=$(node "$S/audit.mjs" "$g" --home "$home3"); has "$out" "no (compat off)" "audit honours [compat.claude] skills = false"

# ---- hook script
H="$skill/assets/hooks/block-secret-reads.sh"
for c in 'cat .env' 'cat ~/.ssh/id_rsa' 'cat .env.example && cat .env'; do r=$(printf '{"toolInput":{"command":"%s"}}' "$c" | sh "$H"); has "$r" '"deny"' "hook denies: $c"; done
for c in 'npm test' 'cat .env.example'; do r=$(printf '{"toolInput":{"command":"%s"}}' "$c" | sh "$H"); has "$r" '"defer"' "hook allows: $c"; done

# ---- install
HOME="$tmp/inst" bash "$S/install.sh" all >/dev/null; [ -f "$tmp/inst/.grok/skills/grok-build/SKILL.md" ] && [ -f "$tmp/inst/.claude/skills/grok-build/SKILL.md" ] && [ ! -d "$tmp/inst/.grok/skills/grok-build/tests" ] && ok "install.sh copies without tests" || bad "install.sh"

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
