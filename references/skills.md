# Writing skills for Grok Build

A skill is a folder with a `SKILL.md`: YAML frontmatter, then markdown instructions. The same folder works in Claude Code and Codex if you stick to the shared fields.

## Where Grok looks (higher wins on a name clash)

| Location | Scope |
|---|---|
| `./.grok/skills/`, `./.grok/commands/` | where you started (highest) |
| `./.claude/skills/`, `./.cursor/skills/` | project, high |
| `<repo_root>/.grok/skills/` | repo, medium |
| `~/.grok/skills/`, `~/.claude/skills/`, `~/.cursor/skills/` | user, lowest |
| `.agents/skills/` at each level | scanned next to `.grok/` |
| `[skills] paths = [...]` in `~/.grok/config.toml` | extra folders |

Bundled skills live in `~/.grok/bundled/skills/`; a local skill with the same name overrides them. Plugin skills never override a native skill; they stay reachable as `/plugin:name`.

## Frontmatter

| Field | Notes |
|---|---|
| `name` | lowercase, digits, hyphens, up to 64. Defaults to the folder name. Keep it equal to the folder name. |
| `description` | What it does and when to use it. Grok matches prompts against this (and `when-to-use`) to run the skill on its own. Keep under 1024 chars for Claude Code. |
| `when-to-use` | Grok only. Trigger phrases kept apart from the description. Other agents ignore it. |
| `allowed-tools` | List or comma/space string. |
| `argument-hint` | Shown in the slash menu, for example `branch name`. |
| `user-invocable` | `false` hides it from the slash menu. |
| `disable-model-invocation` | `true` means only `/name` runs it. |
| `model`, `effort` | Per-skill overrides. |
| `license`, `compatibility`, `metadata` | Descriptive. `metadata.author` and `metadata.short-description` show in the UI. |

Keys are kebab-case. `user_invocable` (underscore) is not read.

## Size

Grok inlines at most the first 25,000 tokens of the body. Keep `SKILL.md` short, put long material in `references/` and tell the agent which file to read and when.

## Make one

```bash
node scripts/new_skill.mjs --name deploy-check \
  --description "Check a service is ready to deploy. Use when the user says deploy, release or ship." \
  --scope project --dir . --hint "service name" --scripts
node scripts/check_skill.mjs .grok/skills/deploy-check
```
Inside Grok Build, `/create-skill` does the same interactively. New skills appear in the `/` menu within seconds; no restart.

## Portability checklist

1. `name` matches the folder and the kebab-case rule.
2. `description` says what and when, under 1024 chars, no angle brackets.
3. Paths in the body are relative to the skill folder.
4. Scripts call tools that exist on the user's machine; say what they need in `compatibility`.
5. No secrets anywhere in the folder.
6. Put shared skills in `.agents/skills/` if the team also uses Codex; Grok reads it too.

Source: [Skills](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/08-skills.md), [Plugins](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md).
