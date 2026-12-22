# Sources and what was checked

Every rule in this skill comes from the official Grok Build user guide in the open-source repo [xai-org/grok-build](https://github.com/xai-org/grok-build), read at commit 2bdd1d6 (September 29, 2026).

| Topic | Page |
|---|---|
| Coming from Claude, Cursor or Codex | [tutorial/01-coming-from-another-tool.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/tutorial/01-coming-from-another-tool.md) |
| Install and sign in | [01-getting-started.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/01-getting-started.md), [02-authentication.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/02-authentication.md) |
| Built-in slash commands | [04-slash-commands.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/04-slash-commands.md) |
| Configuration and telemetry | [05-configuration.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md), [26-config-reference.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/26-config-reference.md) |
| MCP servers | [07-mcp-servers.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md) |
| Skills | [08-skills.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/08-skills.md) |
| Plugins | [09-plugins.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md) |
| Hooks | [10-hooks.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md) |
| Project rules | [12-project-rules.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/12-project-rules.md) |
| Headless mode | [14-headless-mode.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md) |
| Sandbox | [18-sandbox.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md) |
| Plan mode | [19-plan-mode.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/19-plan-mode.md) |
| Permissions | [22-permissions-and-safety.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/22-permissions-and-safety.md) |
| Monitoring | [24-monitoring-usage.md](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/24-monitoring-usage.md) |

Not checked in a real Grok Build install: the exact output of `grok inspect`, the install path of the CLI on CI runners (`assets/ci/grok-review.yml` assumes `~/.grok/bin`), and whether newer releases renamed any key. Grok Build changes fast; when a script and `grok inspect` disagree, trust `grok inspect` and open an issue.
