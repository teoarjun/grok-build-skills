# Grok Build Skills

**Migrate to, secure and automate [xAI Grok Build](https://github.com/xai-org/grok-build), the `grok` CLI coding agent.** An open Agent Skill (SKILL.md) that works in Grok Build, Claude Code and OpenAI Codex.

Moving from Claude Code, Cursor or Codex? Want to know what Grok Build will read in your repo, keep it away from your `.env` files, or run `grok -p` safely in CI? Install this skill and ask your agent.

```text
"Move my Claude Code setup to Grok Build."
"Lock down this repo before Grok Build works on it."
"Make a Grok Build skill that writes our release notes."
"Run Grok headless in GitHub Actions to review pull requests."
```

## What you get

| Script | What it does |
|---|---|
| `scripts/audit.mjs` | Lists everything Grok Build loads in a repo: AGENTS.md / CLAUDE.md rules, skills, slash commands, MCP servers, hooks, plugins, and where each comes from. Flags files Grok ignores (GEMINI.md, .cursorrules, Copilot instructions), duplicate skills and the copy that wins. |
| `scripts/security_check.mjs` | Finds secret files the agent can read (`.env`, keys, `.pem`), secrets written into `.mcp.json` or config, committed secrets, always-approve without limits, `grok -p` runs without `--max-turns`, project hooks that run after trust, and your telemetry, trace-upload, sandbox and shell-environment settings. |
| `scripts/harden.mjs` | Writes `[permission] deny` rules for the secrets it finds into `.grok/config.toml`, and prints a safer `~/.grok/config.toml` block for you to paste. |
| `scripts/check_skill.mjs` | Lints any SKILL.md for Grok Build and checks it stays portable to Claude Code and Codex: name rules, description, kebab-case keys, built-in command clashes (`/plan`, `/memory`...), the 25,000-token body cap, broken links, secrets. |
| `scripts/new_skill.mjs` | Creates a new skill in `.grok/skills`, `.agents/skills` or `~/.grok/skills` with valid frontmatter. |
| `scripts/install.sh` | Copies this skill into `~/.grok/skills`, `~/.claude/skills` or `~/.agents/skills`. |

Plus 8 short guides in `references/` (migration, skills, privacy, permissions and sandbox, headless and CI, hooks/plugins/MCP, common problems, sources), a GitHub Actions review workflow, a secret-blocking hook and example config files.

No dependencies: Node 18+ and git. Scripts only read your files, except `harden.mjs --write` and `new_skill.mjs`. Nothing is sent anywhere.

## Install

```bash
git clone https://github.com/teoarjun/grok-build-skills
cd grok-build-skills
bash scripts/install.sh grok      # ~/.grok/skills/grok-build
# or: claude (~/.claude/skills), agents (~/.agents/skills, Codex), all
```

Grok Build also reads `~/.claude/skills`, so one install in `claude` covers both. Check with `grok inspect`.

## Use the scripts directly

```bash
node scripts/audit.mjs ~/code/my-app                 # what Grok Build will load
node scripts/security_check.mjs ~/code/my-app        # what it can see and send
node scripts/harden.mjs ~/code/my-app --write        # add deny rules for secrets
node scripts/check_skill.mjs ~/.claude/skills/*      # lint your skills
```

Add `--json` to `audit.mjs`, `security_check.mjs` or `check_skill.mjs` for machine-readable output. Exit code 1 means at least one ERROR, so they work as CI checks.

## Example: security check

```text
ERROR .env: secret-looking file is committed to git; anyone with the repo, and any agent, can read it
WARN  id_rsa: Grok Build can read this file (Read tools and shell commands like cat)
      fix: add to [permission] deny in .grok/config.toml: "Read(**/id_*)", "Edit(**/id_*)"
ERROR .mcp.json: contains what looks like a GitHub token (ghp_AAAA…)
WARN  [telemetry] trace_upload: not set; session-trace upload follows the telemetry setting
INFO  /privacy: coding-data sharing, retention and training is an account setting that no file shows
```

## FAQ

**Does Grok Build read CLAUDE.md, Claude skills and .mcp.json?** Yes. It reads AGENTS.md, CLAUDE.md, `.claude/rules`, `.claude/skills`, `.mcp.json`, `~/.claude.json` and hooks in `.claude/settings.json`. `/import-claude` copies your `~/.claude` permissions and env. `audit.mjs` shows exactly what loads.

**Is Grok Build safe on a private repo?** It can be, with set-up. Use deny rules for secret files (`.gitignore` does not stop an agent), a sandbox profile, a shell-environment filter, and check `/privacy`, `[features] telemetry` and `[telemetry] trace_upload`. In July 2026 an older version was reported to upload whole repos, including `.env` files; xAI stopped the uploads on the server. `security_check.mjs` checks the settings you control.

**How do I turn off Grok Build telemetry?** `[features] telemetry = "off"` and `[telemetry] trace_upload = false` in `~/.grok/config.toml`. Coding-data sharing is a separate account setting under `/privacy`.

**Why does my /plan skill open plan mode?** `/plan` is built in. Your skill runs as `/user:plan` or `/repo:plan`; rename it for a bare command.

**Grok Build vs Claude Code skills: are they the same format?** Mostly. Both use SKILL.md with `name` and `description`. Grok adds optional `when-to-use`, `argument-hint`, `effort` and others, and caps the inlined body at 25,000 tokens. `check_skill.mjs` keeps a skill working in both.

**Can I run Grok Build in CI?** Yes: `grok -p` with `XAI_API_KEY`, `--max-turns`, a `--tools` allowlist or `--deny` rules, and a sandbox. See `assets/ci/grok-review.yml`.

## Tests

```bash
bash tests/run.sh      # 78 checks, builds throwaway repos in a temp folder
```

## Sources

Every rule comes from the official Grok Build user guide in [xai-org/grok-build](https://github.com/xai-org/grok-build) (docs as of September 29, 2026). See `references/sources.md`. Grok Build changes fast: when this skill and `grok inspect` disagree, trust `grok inspect` and open an issue.

Not affiliated with xAI or SpaceXAI. Grok is a trademark of its owner.

## License

MIT © Arjun Teotia
