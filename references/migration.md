# Moving to Grok Build from Claude Code, Cursor or Codex

Most of your setup works without changes. Grok Build reads the other tools' files on purpose.

## Picked up automatically

| What | From |
|---|---|
| Rules | `AGENTS.md`, `AGENT.md`, `Agents.md`, `CLAUDE.md`, `Claude.md`, `CLAUDE.local.md` in each folder from the repo root to where you start; `.claude/CLAUDE.md`; `*.md` in `.grok/rules/`, `.claude/rules/`, `.cursor/rules/`; home `~/.grok/rules/`, `~/.claude/` |
| Skills and commands | `.grok/skills`, `.agents/skills`, `.claude/skills`, `.cursor/skills` (project and home); flat `*.md` in `commands/` become slash commands |
| MCP servers | `~/.claude.json`, project `.mcp.json`, `.cursor/mcp.json`, plus `[mcp_servers.*]` in `~/.grok/config.toml` |
| Hooks | `.claude/settings.json` (and `settings.local.json`), `.cursor/hooks.json`, `.grok/hooks/*.json`. Claude tool names in matchers map over (`Bash` → `run_terminal_command`, `Read` → `read_file`, `Edit`/`Write` → `search_replace`, `Task` → `spawn_subagent`) |
| Permission rules | `permissions` in `.claude/settings.json` (allow, ask, deny, `defaultMode`) |

Not read: `GEMINI.md`, `.windsurfrules`, `.cursorrules`, `.github/copilot-instructions.md`, custom names such as `AGENTS.local.md`, and rules files that `.gitignore` ignores (the docs say discovery skips them; confirm a personal `CLAUDE.local.md` with `grok inspect`).

## Steps

1. Install: `curl -fsSL https://x.ai/cli/install.sh | bash` (Windows PowerShell: `irm https://x.ai/cli/install.ps1 | iex`), then `grok --version`.
2. Sign in: `grok login` (browser), or `export XAI_API_KEY=...` for CI. A signed-in session wins over the key; `grok logout` to fall back to it.
3. Run `node scripts/audit.mjs <repo>` to see what will load, what is skipped and why.
4. In the repo, start `grok` and run `/import-claude`. It shows a checkbox preview of your `~/.claude` permissions, env vars, MCP servers and hooks, and writes the ones you tick into your `.grok` config. You can run it again later.
5. Continue an old session: `/resume-claude`, `/resume-codex` or `/resume-cursor`.
6. Confirm with `grok inspect` (or `grok inspect --json`). It lists every rules file, skill and MCP server with its source.
7. Trust the folder only after reading its hooks and MCP config: `grok --trust` or `/hooks-trust`. Project hooks, MCP servers, LSP servers, rules and skills all wait for trust.

## Turning a vendor off

```toml
# ~/.grok/config.toml
[compat.cursor]
skills = false   # also: agents, rules, mcps, hooks
[compat.claude]
hooks = false    # also: agents, rules, mcps, skills
```
Env vars do the same, for example `GROK_CLAUDE_SKILLS_ENABLED=false`. Codex has `[compat.codex] skills` and `hooks`.

## Differences that bite

- A project `.grok/config.toml` holds only MCP servers, plugins and permission rules. Model, UI, telemetry and sandbox settings belong in `~/.grok/config.toml`.
- Rule files load in full with no size cap, from every folder between the repo root and your start folder. Long files cost tokens on every turn.
- Skill folders load even if gitignored (`.claude/**` is often ignored). Use `[skills] ignore` or `disabled` to hide one.
- A skill named like a built-in command (for example `plan`, `memory`, `goal`) runs only as `/user:name`, `/repo:name` or `/local:name`.
- Plan mode: `/plan` or Shift+Tab. Shift+Tab cycles Normal → Plan → Always-approve.
- `/btw` asks a side question without stopping the task; `/rewind` goes back in the chat but does not undo file changes.

Source: [Coming from another tool](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/tutorial/01-coming-from-another-tool.md), [Project rules](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/12-project-rules.md), [Skills](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/08-skills.md), [Configuration](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md).
