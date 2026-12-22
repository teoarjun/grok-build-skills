#!/usr/bin/env node
// Create a new Agent Skill that works in Grok Build, Claude Code and Codex.
// Usage: node new_skill.mjs --name deploy-check --description "Check ... Use when ..."
//          [--scope project|user|agents] [--dir <project-dir>] [--out <exact-folder>]
//          [--when "trigger phrases"] [--hint "arg hint"] [--manual] [--scripts] [--references]
//   --scope project → <dir>/.grok/skills/<name>   (default; shared through git)
//   --scope agents  → <dir>/.agents/skills/<name> (read by Grok Build and Codex)
//   --scope user    → ~/.grok/skills/<name>
//   --manual        only runs when you type /<name> (disable-model-invocation: true)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { BUILTIN_COMMANDS, parseArgs } from './lib/common.mjs';

const a = parseArgs(process.argv.slice(2), ['manual', 'scripts', 'references', 'force']);
const usage = 'Usage: node new_skill.mjs --name <kebab-name> --description "<what>. Use when <triggers>." [--scope project|agents|user] [--dir <project>] [--out <folder>] [--when "..."] [--hint "..."] [--manual] [--scripts] [--references]';
if (a.help) { console.log(usage); process.exit(0); }
const name = String(a.name || '').trim();
if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(name)) { console.error(`--name must be lowercase letters, digits and hyphens (1-64 chars). Got "${name}".\n${usage}`); process.exit(2); }
const desc = String(a.description || '').trim();
if (desc.length < 20) { console.error('--description is required (20+ chars): say what the skill does and when to use it.'); process.exit(2); }
if (desc.length > 1024) { console.error('--description must be 1024 chars or fewer.'); process.exit(2); }
if (BUILTIN_COMMANDS.has(name)) console.warn(`WARN: /${name} is a Grok Build built-in; the skill will run as /user:${name} or /repo:${name}.`);

const base = path.resolve(a.dir || '.');
const scope = a.scope || 'project';
const out = a.out ? path.resolve(a.out)
  : scope === 'user' ? path.join(os.homedir(), '.grok', 'skills', name)
  : scope === 'agents' ? path.join(base, '.agents', 'skills', name)
  : path.join(base, '.grok', 'skills', name);
if (fs.existsSync(path.join(out, 'SKILL.md')) && !a.force) { console.error(`${out}/SKILL.md already exists (use --force to overwrite).`); process.exit(1); }

const yamlStr = s => /[:#\[\]{}&*!|>'"%@`]/.test(s) || s.trim() !== s ? JSON.stringify(s) : s;
const fm = ['---', `name: ${name}`, `description: ${yamlStr(desc)}`];
if (a.when) fm.push(`when-to-use: ${yamlStr(String(a.when))}`);
if (a.hint) fm.push(`argument-hint: ${yamlStr(String(a.hint))}`);
if (a.manual) fm.push('disable-model-invocation: true');
fm.push('license: MIT', '---');
const title = name.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const body = `
# ${title}

${desc}

## Steps

1. Read what the user asked for${a.hint ? ' (the text after the slash command is the argument)' : ''}.
2. TODO: the first concrete step. Name the tool or command to run.
3. TODO: check the result before you report it.
4. Report what changed and anything the user still has to do.
${a.scripts ? '\n## Scripts\n\nRun `scripts/run.sh` from this skill folder. It prints what it found; read the output before acting.\n' : ''}${a.references ? '\n## More detail\n\nRead [references/details.md](references/details.md) only when the steps above are not enough.\n' : ''}
## Rules

- Ask before anything that deletes data, pushes, deploys or spends money.
- Never print or store secrets.
`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'SKILL.md'), fm.join('\n') + '\n' + body);
if (a.scripts) {
  fs.mkdirSync(path.join(out, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(out, 'scripts', 'run.sh'), '#!/usr/bin/env bash\nset -euo pipefail\necho "TODO: replace with the real check"\n', { mode: 0o755 });
}
if (a.references) {
  fs.mkdirSync(path.join(out, 'references'), { recursive: true });
  fs.writeFileSync(path.join(out, 'references', 'details.md'), `# ${title}: details\n\nTODO\n`);
}
console.log(`Created ${out}/SKILL.md`);
console.log(`Next: fill in the TODO steps, then run: node ${path.relative(process.cwd(), path.join(path.dirname(new URL(import.meta.url).pathname), 'check_skill.mjs'))} ${path.relative(process.cwd(), out) || '.'}`);
console.log(`In Grok Build: the skill shows up in the / menu within seconds; run /${name} or check with grok inspect.`);
