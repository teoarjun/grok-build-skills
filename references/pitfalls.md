# Common problems

| Symptom | Cause | Fix |
|---|---|---|
| Skill never runs on its own | vague `description` | Say what it does and the phrases that should trigger it; add `when-to-use` |
| `/myskill` opens a built-in command | name clashes with a built-in | Use `/user:myskill` or rename the skill |
| Skill text cut off | body over 25,000 tokens | Move detail to `references/` |
| Same skill twice, wrong one runs | copies in `.claude/skills` and `~/.grok/skills` | Higher scope wins; delete one, or `[skills] disabled` |
| Project hooks or MCP servers do nothing | folder not trusted | `grok --trust` after reviewing them |
| Hook "failed" but tool still ran | hooks fail open | Return `{"decision":"deny"}` explicitly; check the timeout |
| `.env` still readable | `.gitignore` is not a permission | `[permission] deny = ["Read(**/.env*)"]` |
| `Bash(git)` allowed `gitleaks` | prefix match | `Bash(git *)` |
| Settings in `.grok/config.toml` ignored | project file only reads MCP, plugins, permissions | Move them to `~/.grok/config.toml` |
| `/model` change lost | sandbox write-protects `~/.grok/config.toml` | Edit the file outside the sandboxed session |
| API key ignored | signed-in session wins | `grok logout` |
| `grok -p` fails with "Auto mode blocked this action" | auto mode cannot ask in headless runs | always-approve with deny rules, or `dontAsk` with allow rules |
| npx MCP server times out | first download is slow | `startup_timeout_sec = 60` or `GROK_MCP_STARTUP_TIMEOUT_SECS` |
| Network still works under `--sandbox strict` on macOS | child-network blocking is Linux only | Use Linux, or block hosts another way |
| Telemetry off but traces still uploaded | `trace_upload` set separately earlier | Set `[telemetry] trace_upload = false` explicitly |

When in doubt: `grok inspect` shows what is loaded and which config file each setting came from; `/doctor` checks a session.

Source: the [user guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/README.md).
