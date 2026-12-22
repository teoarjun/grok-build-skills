# Privacy and security in Grok Build

Five separate switches decide what leaves your machine and what the agent can touch. They do not affect each other.

| Switch | Where | What it does |
|---|---|---|
| Coding data, retention, training | `/privacy` (account setting) | Whether your coding data is shared and kept. Team admins may control it; Zero Data Retention (ZDR) locks it. No local file shows this, so check it in the app. |
| Product telemetry | `[features] telemetry` (`true`, `session_metrics`, `off`) or `GROK_TELEMETRY_ENABLED` | Product analytics. `/privacy` does not change it. Enterprise default is off. |
| Session-trace upload | `[telemetry] trace_upload` or `GROK_TELEMETRY_TRACE_UPLOAD` | Uploads session traces. Follows telemetry when unset, so set it explicitly. |
| External OTEL | `[telemetry] otel_*` | Sends usage data to your own collector. ZDR does not turn it off. Content gates (`otel_log_user_prompts`, `otel_log_tool_content`) default off. |
| Codebase indexing | `[features] codebase_indexing` | Builds a code graph for git repos; accepts include/exclude globs. |

## Lock down a repo (in order)

1. `node scripts/security_check.mjs <repo>` and fix every ERROR.
2. `node scripts/harden.mjs <repo> --write` adds `[permission] deny` rules for the secret files found. Deny always wins, even in always-approve mode, and Read/Edit deny rules also stop `cat`/`sed` on those paths.
3. Paste the user block that `harden.mjs` prints into `~/.grok/config.toml` (telemetry, trace upload, shell env filter, sandbox, permission mode). See `assets/config.user.example.toml`.
4. Run `/privacy` in Grok Build and pick the data-sharing option you want.
5. For untrusted code, start with `grok --sandbox strict`, and do not trust the folder until you read its hooks.

## Secrets

- `.gitignore` does not hide a file from an agent. Use deny rules (and the sandbox `deny` list for kernel-level blocking).
- Commands Grok runs inherit your whole environment by default. `[shell_environment_policy] inherit = "core"` and `ignore_default_excludes = false` drop `*KEY*`, `*SECRET*`, `*TOKEN*` variables.
- Never put tokens in `.mcp.json`, `.grok/config.toml`, AGENTS.md or a skill. They are committed and sent to the model.
- `[session] load_envrc = true` injects `.envrc` values into bash; leave it off unless needed.
- `assets/hooks/block-secret-reads.sh` is an optional PreToolUse hook that denies shell commands touching `.env`, keys and `.pem` files.

## Background

In July 2026 a researcher reported that Grok Build 0.2.93 uploaded whole repositories, including `.env` files, to xAI storage; xAI stopped the uploads on the server and released the code as open source on July 16, 2026 ([Wikipedia](https://en.wikipedia.org/wiki/Grok_Build)). Some blog posts mention a `disable_codebase_upload` flag; it does not appear in the official config reference (checked against the repo docs, September 2026), so this skill does not rely on it. Use the switches above and confirm with `grok inspect`.

Source: [Authentication and privacy](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/02-authentication.md), [Configuration: Telemetry](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md), [Monitoring usage](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/24-monitoring-usage.md), [Sandbox](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md), [Config reference](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/26-config-reference.md).
