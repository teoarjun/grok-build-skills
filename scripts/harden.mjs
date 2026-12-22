#!/usr/bin/env node
// Write safer Grok Build settings for a project:
//  - project .grok/config.toml: [permission] deny rules for the secret files in this repo
//    (plus common ones), and deny rules for destructive shell commands
//  - prints a ~/.grok/config.toml block (telemetry, trace upload, shell env, sandbox) for you
//    to paste; it never edits files in your home folder.
// Usage: node harden.mjs [project-dir] [--write] [--ci]
//   default   print only
//   --write   create .grok/config.toml, or append the [permission] block when the file has none,
//             or write .grok/config.toml.suggested when a [permission] table already exists
//   --ci      also print a headless command line with limits
import fs from 'node:fs';
import path from 'node:path';
import { walk, readText, isDir, secretFileRule, parseArgs } from './lib/common.mjs';

const args = parseArgs(process.argv.slice(2), ['write', 'ci']);
if (args.help) { console.log('Usage: node harden.mjs [project-dir] [--write] [--ci]'); process.exit(0); }
const project = path.resolve(args._[0] || '.');
if (!isDir(project)) { console.error(`Not a folder: ${project}`); process.exit(2); }

const always = ['**/.env*', '**/*.pem', '**/*.key', '**/id_*', '**/.netrc'];
const found = new Set();
for (const f of walk(project, { maxDepth: 7 })) { const g = secretFileRule(f); if (g) found.add(g); }
const globs = [...new Set([...always, ...found])];
const keepReadable = ['**/.env.example', '**/.env.sample'];

const deny = [];
for (const g of globs) deny.push(`"Read(${g})"`, `"Edit(${g})"`);
deny.push('"Bash(rm -rf *)"', '"Bash(git push --force*)"', '"Bash(git push -f*)"', '"Bash(curl * | sh*)"', '"Bash(curl * | bash*)"');

const block = `# Added by grok-build skill (harden.mjs). Deny always wins over allow and always-approve.
# Read/Edit deny rules also cover shell commands such as cat or sed on these paths.
[permission]
deny = [
${deny.map(d => '  ' + d + ',').join('\n')}
]
`;
const note = `# Note: "${keepReadable.join('", "')}" also match **/.env*. If the agent must read an example file,\n# rename it (for example env.example) or narrow the rule to "**/.env" and "**/.env.local".\n`;

const userBlock = `# Paste into ~/.grok/config.toml (merge with tables you already have)
[features]
telemetry = "off"            # product analytics; "/privacy" is a separate account setting

[telemetry]
trace_upload = false         # keep session traces on this machine

[shell_environment_policy]
inherit = "core"             # PATH, HOME and a few basics only
ignore_default_excludes = false   # also drop *KEY*, *SECRET*, *TOKEN* variables

[sandbox]
profile = "workspace"        # writes limited to the project, ~/.grok and temp dirs

[ui]
permission_mode = "ask"      # or "auto"; keep "always-approve" for CI with deny rules
`;

const target = path.join(project, '.grok', 'config.toml');
console.log('## Project file: .grok/config.toml\n');
console.log(block + note);
if (args.write) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const existing = readText(target);
  if (existing == null) { fs.writeFileSync(target, block); console.log(`Wrote ${path.relative(project, target)}`); }
  else if (!/^\s*\[permission\]/m.test(existing)) { fs.appendFileSync(target, (existing.endsWith('\n') ? '\n' : '\n\n') + block); console.log(`Appended [permission] to ${path.relative(project, target)}`); }
  else { fs.writeFileSync(target + '.suggested', block); console.log(`${path.relative(project, target)} already has [permission]; wrote .grok/config.toml.suggested to merge by hand`); }
}
console.log('\n## Your user file: ~/.grok/config.toml (not changed by this script)\n');
console.log(userBlock);
if (args.ci) {
  console.log('## Headless / CI\n');
  console.log(`XAI_API_KEY comes from your CI secret store, never from a file in the repo.\n
grok -p "Review the diff on this branch and list bugs" \\
  --tools "read_file,grep,list_dir" \\
  --max-turns 30 \\
  --sandbox read-only \\
  --output-format json
`);
}
console.log('Then: run grok inspect, and check the result with: node scripts/security_check.mjs ' + (path.relative(process.cwd(), project) || '.'));
