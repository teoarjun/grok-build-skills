---
name: grok-build
description: Set up, migrate to, secure and automate xAI Grok Build, the grok CLI coding agent. Use when the user wants to install Grok Build, move from Claude Code, Cursor or Codex (AGENTS.md, CLAUDE.md, skills, MCP servers, hooks, /import-claude), see what Grok Build loads in a repo, write or fix a Grok Build skill (SKILL.md), lock down privacy and secrets (/privacy, telemetry, trace upload, sandbox, permission deny rules, .env), set permission modes, or run grok -p headless in scripts and CI.
license: MIT
metadata:
  author: Arjun Teotia
  version: 0.1.0
  short-description: Migrate to, secure and automate Grok Build
---

# Grok Build

Help the user get Grok Build working well and safely. Check facts with the scripts and with `grok inspect` instead of guessing; Grok Build changes fast.

The scripts need Node 18+ and no packages. Run them from this skill folder (paths below are relative to it). They only read, except `harden.mjs --write` and `new_skill.mjs`.

## Pick the job

| The user wants to | Do |
|---|---|
| Install or sign in | Steps 1-2 of [references/migration.md](references/migration.md) |
| Move from Claude Code, Cursor or Codex | "Migrate" below |
| Know what Grok loads in a repo | `node scripts/audit.mjs <repo>` |
| Make the repo safe before Grok touches it | "Secure" below |
| Write or fix a skill | "Skills" below |
| Run Grok in a script or CI | "Headless" below |
| Fix something odd | [references/pitfalls.md](references/pitfalls.md) |

## Migrate

1. `node scripts/audit.mjs <repo>`. It lists rules files, skills, slash commands, MCP servers, hooks and plugins Grok Build will load, with their source, and flags files Grok will not read (GEMINI.md, .cursorrules, copilot instructions).
2. Fix every ERROR it prints, and the WARNs that matter to the user.
3. Tell the user to run `/import-claude` inside Grok Build to copy `~/.claude` permissions, env vars, MCP servers and hooks (it shows a preview first), and `/resume-claude`, `/resume-codex` or `/resume-cursor` to continue an old session.
4. Have them confirm with `grok inspect`. If it disagrees with the audit, trust `grok inspect`.
5. Explain the differences that bite (project `.grok/config.toml` only holds MCP, plugins and permissions; rules load in full; skill name clashes). Details: [references/migration.md](references/migration.md).

## Secure

1. `node scripts/security_check.mjs <repo>`. It finds secret files the agent could read, secrets written into agent config, risky permission modes, unlimited `grok -p` runs, project hooks that run after trust, and the telemetry, trace-upload, shell-environment and sandbox settings in `~/.grok/config.toml`.
2. `node scripts/harden.mjs <repo>` prints deny rules for the secrets it found and a safer `~/.grok/config.toml` block. Show both to the user. Write the project file only with their yes: `node scripts/harden.mjs <repo> --write`. Never edit files in their home folder; let them paste the block.
3. Remind them that coding-data sharing is the `/privacy` setting in the app, separate from telemetry and trace upload.
4. Re-run `security_check.mjs` until it has no ERROR.
Background and every switch: [references/privacy-security.md](references/privacy-security.md). Rule syntax and sandbox profiles: [references/permissions-sandbox.md](references/permissions-sandbox.md).

## Skills

1. New skill: `node scripts/new_skill.mjs --name <kebab-name> --description "<what>. Use when <triggers>." --scope project --dir <repo>` (add `--scripts`, `--references`, `--hint`, `--manual` as needed; `--scope agents` puts it in `.agents/skills` for Codex too). Then fill in the TODO steps.
2. Check any skill, new or old: `node scripts/check_skill.mjs <skill-dir> [...]`. It checks name and description rules, kebab-case keys, built-in command clashes, the 25,000-token body cap, broken file links, personal paths and secrets.
3. Rules and locations: [references/skills.md](references/skills.md).

## Headless

Use [references/headless-ci.md](references/headless-ci.md). Every unattended run gets `--max-turns`, a `--tools` allowlist or `--deny` rules, a sandbox profile, and `XAI_API_KEY` from a secret store. For GitHub Actions copy `assets/ci/grok-review.yml`. `node scripts/harden.mjs <repo> --ci` prints a safe command line.

## Hooks, plugins, MCP

[references/hooks-plugins-mcp.md](references/hooks-plugins-mcp.md). Example guard hook: `assets/hooks/block-secret-reads.json` and `.sh`.

## Rules for you

1. Never print, copy or commit a secret, even one found by a script. Say which file holds it.
2. Ask before writing outside the repo, trusting a folder, turning on always-approve, or running `grok` with `--yolo`.
3. Do not invent config keys. Use only keys in the references; if the user needs something else, send them to `grok inspect` and the official docs in [references/sources.md](references/sources.md).
4. Say clearly what you could not check (for example a setting only visible in `/privacy`).

## Output checklist

- [ ] Audit or check output shown, with ERRORs fixed or explained
- [ ] Every change listed with its file
- [ ] Steps the user must do themselves (`/privacy`, `/import-claude`, `grok --trust`, pasting the home config) named
- [ ] `grok inspect` suggested as the final check
