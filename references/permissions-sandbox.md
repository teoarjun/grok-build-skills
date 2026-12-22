# Permissions and sandbox

Permissions decide what the model may ask for. The sandbox decides what a process can do after a command is approved. Use both.

## Modes

| Mode | Runs without asking | Use for |
|---|---|---|
| `default` (ask) | read-only tools and read-only shell commands | daily work |
| `acceptEdits` | file edits too | local coding, review diffs later |
| `auto` | what a safety check allows; the rest is blocked or asked | fewer prompts in the TUI |
| `dontAsk` | only pre-approved tools | strict CI allowlists |
| `bypassPermissions` (always-approve, `--yolo`) | almost everything; deny rules and hooks still apply | trusted automation |

Set it with Shift+Tab or Ctrl+O, `/auto`, `/always-approve`, `--permission-mode <mode>`, or `[ui] permission_mode`. In `grok -p`, auto mode fails a blocked call instead of asking, so headless jobs need always-approve plus deny rules, or `dontAsk` plus allow rules.

Admins lock always-approve off with `[ui] disable_bypass_permissions_mode = true` in `requirements.toml`.

## Rules

```toml
[permission]
deny  = ["Read(**/.env*)", "Edit(**/.env*)", "Bash(rm -rf *)", "MCPTool(prod__delete_*)"]
ask   = ["Bash(git push*)"]
allow = ["Bash(git *)", "Bash(npm test*)"]
```

- Order is by severity, not position: any deny wins, then ask, then allow.
- Tool names: `Bash`, `Read`, `Edit` (and `Write`), `Grep` (and `Glob`), `MCPTool`, `WebFetch`, `WebSearch`, or `*`.
- Paths: `*` and `?` stop at `/`, `**` crosses it. A bare name like `.env` matches only that exact path; write `**/.env` for any depth.
- `Read`/`Edit` deny rules also apply to shell commands that touch the path, including `bash -c '...'`.
- `Bash(...)` matches as a prefix or a whole-command glob, case-sensitive. `Bash(git)` also matches `gitleaks`; write `Bash(git *)`. Chains are split on `&&`, `||`, `;`, `|`: a deny on any part blocks the whole command, and an allow needs every part allowed.
- Allow rules are not a closed list. To deny everything else, use `dontAsk` or a PreToolUse hook.
- MCP: `MCPTool(server__tool)` with globs; Claude's `mcp__server__tool` spelling also works.
- Rules from `~/.grok/config.toml`, every `.grok/config.toml` from repo root down, and `.claude/settings.json` merge. They are read when a session starts.
- `rm`, `chmod`, `chown`, `kill`, `git push` and a few others always prompt in ask mode, even if remembered.

## Sandbox profiles

| Profile | Reads | Writes | Child network |
|---|---|---|---|
| `off` (default) | anything | anything | yes |
| `workspace` | anything | project, `~/.grok`, temp | yes |
| `read-only` | anything | `~/.grok`, temp | blocked on Linux |
| `strict` | project, system paths, `~/.grok` | project, `~/.grok/sessions`, temp | blocked on Linux |
| `devbox` | anything | most of the disk | yes (throwaway VMs only) |

Use `grok --sandbox workspace` or `[sandbox] profile`. Network blocking only applies on Linux, and only to child processes; Grok's own web and API calls still work. Custom profiles in `~/.grok/sandbox.toml` can add a kernel-enforced `deny` list such as `**/*.pem`.

Under `workspace`, `read-only` and `strict`, Grok write-protects its own config, hooks and trust files, so `/model` or a trust prompt only lasts for that session. Run `grok --trust` before starting the sandbox to save trust.

Source: [Permissions and safety](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/22-permissions-and-safety.md), [Sandbox](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md).
