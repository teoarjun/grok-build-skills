# Headless mode, scripts and CI

`grok -p "<prompt>"` (also `--prompt-file`, `--prompt-json`) runs one task with no UI and prints the result.

## Flags that matter

| Flag | Use |
|---|---|
| `--output-format plain|json|streaming-json|streaming-messages-json` | `json` gives one object with `text`, `stopReason`, `sessionId`, `num_turns`, `usage`, `total_cost_usd` |
| `--max-turns N` | stop a run that loops (headless only) |
| `--tools "read_file,grep,list_dir"` | allowlist of tools (headless only) |
| `--disallowed-tools "run_terminal_cmd,web_fetch"` | remove tools; `Agent` removes subagents |
| `--allow 'Bash(npm*)'` / `--deny 'Bash(sudo*)'` | permission rules for this run |
| `--always-approve` (`--yolo`) or `--permission-mode <mode>` | needed for edits and commands without a person; pair with deny rules |
| `--sandbox <profile>` | `read-only` for reviews, `workspace` for fixes |
| `--resume <id>` | continue a session; take the id from `.sessionId` in json output |

`streaming-messages-json` follows the Claude Messages stream format, so tools written for Claude Code's stream usually work unchanged.

## Auth in CI

Set `XAI_API_KEY` (from console.x.ai) as a CI secret. Never commit it. On a machine that is also signed in with `grok login`, the session token wins over the key.

## Recipes

Read-only review:
```bash
grok -p "Review the diff on this branch. List bugs with file and line." \
  --tools "read_file,grep,list_dir" --sandbox read-only --max-turns 30 --output-format json | jq -r .text
```

Fix with hard limits:
```bash
grok -p "Make the failing test in tests/api pass. Do not change the test." \
  --always-approve --deny 'Bash(rm -rf *)' --deny 'Bash(git push*)' --sandbox workspace --max-turns 40
```

GitHub Actions: `assets/ci/grok-review.yml` installs Grok Build, reviews a pull request read-only and writes the result to the job summary.

## Exit and cost checks

Read `stopReason` and `num_turns` from the json. A run that hit `--max-turns` ended early; treat it as a failure in CI. `total_cost_usd` lets you cap spend per job.

Source: [Headless mode](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md), [Authentication](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/02-authentication.md), [Permissions and safety](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/22-permissions-and-safety.md).
