# Hooks, plugins and MCP servers

## Hooks

JSON files with a `hooks` map: `~/.grok/hooks/*.json` (always trusted), `<repo>/.grok/hooks/*.json` (needs folder trust), Claude's `settings.json`, Cursor's `hooks.json`, or `[[hooks.<Event>]]` tables in config.

| Event | Can block? |
|---|---|
| `PreToolUse` | yes (allow, deny, ask, defer, rewrite input) |
| `UserPromptSubmit` | yes |
| `Stop`, `SubagentStop` | yes (keep the agent going) |
| `PostToolUse` | no, but can feed back or replace the output the model sees |
| `SessionStart`, `SessionEnd`, `PostToolUseFailure`, `PermissionDenied`, `StopFailure`, `StopCancelled`, `Notification`, `SubagentStart`, `PreCompact`, `PostCompact` | no |

- The event arrives as JSON on stdin (`toolName`, `toolInput`, `cwd`, `permissionMode` ...). A PreToolUse hook prints `{"decision":"deny","reason":"..."}` to stdout to block.
- Failures fail open: a crash or timeout does not block the tool. Only an explicit deny blocks.
- Default timeout is 5 seconds (600 for Stop, SubagentStop and PostToolUse gates).
- Matchers are regexes on the tool name. Claude names map: `Bash` → `run_terminal_command`, `Read` → `read_file`, `Edit|Write|MultiEdit` → `search_replace`, `Grep` → `grep`, `Glob` → `list_dir`, `Task` → `spawn_subagent`.
- `command` is a path relative to the JSON file, or an inline shell command.
- Project hooks run only after `grok --trust` / `/hooks-trust`. Read every `SessionStart` hook first.
- Example: `assets/hooks/block-secret-reads.json` + `.sh`.

## Plugins

A plugin folder can hold `skills/`, `commands/`, `agents/`, `hooks/hooks.json`, `.mcp.json` and `.lsp.json`; `plugin.json` is optional. Locations: `.grok/plugins/` (project, needs trust), `~/.grok/plugins/`, `[plugins] paths`; `.claude/plugins/` also works. Plugins ship files, not runtimes: a script's interpreter must already be installed. Teams share plugins through a marketplace repo (`/marketplace`, `grok plugin list`).

## MCP servers

```toml
# ~/.grok/config.toml (or a project .grok/config.toml, loaded after trust)
[mcp_servers.github]
command = "npx"
args = ["-y", "@modelcontextprotocol/server-github"]
startup_timeout_sec = 60     # npx/uvx downloads can exceed the 30 s default
```
- Also read from `~/.claude.json`, `.mcp.json` and `.cursor/mcp.json`.
- Keep tokens in your shell environment, not in `env = { ... }` inside a committed file.
- Large MCP results are cut at 20,000 bytes inline; raise with `[mcp] max_output_bytes`.
- `/mcps` shows server status; `disabled_mcp_servers` / `disabled_mcp_tools` turn things off.
- Permission rules: `MCPTool(github__*)`.

Source: [Hooks](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md), [Plugins](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md), [MCP servers](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md).
