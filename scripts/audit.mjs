#!/usr/bin/env node
// Show what xAI Grok Build will pick up in a project: rules (AGENTS.md, CLAUDE.md, rules dirs),
// skills and commands, MCP servers, hooks and plugins, including what comes over from
// Claude Code, Cursor and Codex. Flags files Grok will NOT read. Read-only.
// Usage: node audit.mjs [project-dir] [--home <dir>] [--json]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { RULE_FILENAMES, FOREIGN_RULE_FILES, walk, exists, isDir, readJson, readToml, gitRoot, gitIgnored, findSecret, Report, parseArgs } from './lib/common.mjs';
import { lintSkill } from './check_skill.mjs';

const args = parseArgs(process.argv.slice(2));
if (args.help) { console.log('Usage: node audit.mjs [project-dir] [--home <dir>] [--json]'); process.exit(0); }
const project = path.resolve(args._[0] || '.');
const home = path.resolve(args.home || os.homedir());
if (!isDir(project)) { console.error(`Not a folder: ${project}`); process.exit(2); }
const root = gitRoot(project) || project;
const rel = p => (p.startsWith(home + path.sep) ? '~/' + path.relative(home, p) : path.relative(project, p) || '.');
const r = new Report(`Grok Build audit: ${project}`);
const inv = { rules: [], skills: [], commands: [], mcp: [], hooks: [], plugins: [], compatOff: [] };

// ---- compat switches in ~/.grok/config.toml (they turn whole sources off)
const userCfg = readToml(path.join(home, '.grok', 'config.toml')) || {};
const compat = userCfg.compat || {};
const on = (vendor, cell) => !(compat[vendor] && compat[vendor][cell] === false);
for (const v of ['claude', 'cursor', 'codex']) for (const [cell, val] of Object.entries(compat[v] || {})) if (val === false) inv.compatOff.push(`${v}.${cell}`);

// ---- rules
const ruleDirs = [['.grok/rules', true], ['.claude/rules', on('claude', 'rules')], ['.cursor/rules', on('cursor', 'rules')]];
for (const f of walk(project, { maxDepth: 6 })) {
  const base = path.basename(f), relp = path.relative(project, f), dirRel = path.dirname(relp);
  const inRulesDir = ruleDirs.find(([d]) => dirRel === d || dirRel.endsWith(path.sep + d) || dirRel.endsWith('/' + d));
  let kind = null, active = true, why = '';
  if (RULE_FILENAMES.includes(base) && !relp.includes('/rules/')) {
    kind = 'rules file';
    if (/^(Claude|CLAUDE)(\.local)?\.md$/.test(base) && dirRel.split(path.sep).includes('.claude') && !on('claude', 'agents')) { active = false; why = 'compat.claude.agents = false'; }
  } else if (inRulesDir && base.endsWith('.md')) {
    kind = 'rules dir'; if (!inRulesDir[1]) { active = false; why = 'compat off'; }
  } else continue;
  if (active && root && gitIgnored(root, path.relative(root, f))) { active = false; why = 'gitignored; the docs say discovery skips these, confirm with grok inspect'; }
  inv.rules.push({ file: relp, kind, active, why, tokens: Math.ceil(fs.statSync(f).size / 4) });
}
for (const f of FOREIGN_RULE_FILES) {
  if (exists(path.join(project, f))) r.warn(f, 'Grok Build does not read this file', 'copy what you need into AGENTS.md or a file in .grok/rules/');
}
for (const [d, label] of [[path.join(home, '.grok', 'rules'), 'home rules'], [path.join(home, '.claude', 'rules'), 'home rules (claude)'], [path.join(home, '.claude', 'CLAUDE.md'), 'home CLAUDE.md']]) {
  if (exists(d)) inv.rules.push({ file: rel(d), kind: label, active: label.includes('claude') ? on('claude', label.includes('rules') ? 'rules' : 'agents') : true, why: '' });
}
if (!inv.rules.some(x => x.active && x.kind === 'rules file')) r.warn('rules', 'no AGENTS.md or CLAUDE.md found; Grok starts with no project instructions', 'add AGENTS.md at the repo root with build, test and style rules');
const totalRuleTokens = inv.rules.filter(x => x.active && x.tokens).reduce((a, b) => a + b.tokens, 0);
if (totalRuleTokens > 8000) r.warn('rules', `active rule files add about ${totalRuleTokens} tokens to every session`, 'trim them; Grok loads rule files in full with no cap');

// ---- skills and commands
const skillRoots = [
  // [dir, scope, priority (lower wins), enabled]
  [path.join(project, '.grok/skills'), 'local', 1, true],
  [path.join(project, '.agents/skills'), 'local', 1, true],
  [path.join(project, '.claude/skills'), 'project (claude)', 2, on('claude', 'skills')],
  [path.join(project, '.cursor/skills'), 'project (cursor)', 2, on('cursor', 'skills')],
  ...(root !== project ? [[path.join(root, '.grok/skills'), 'repo', 3, true], [path.join(root, '.agents/skills'), 'repo', 3, true]] : []),
  [path.join(home, '.grok/skills'), 'user', 4, true],
  [path.join(home, '.agents/skills'), 'user', 4, true],
  [path.join(home, '.claude/skills'), 'user (claude)', 5, on('claude', 'skills')],
  [path.join(home, '.cursor/skills'), 'user (cursor)', 5, on('cursor', 'skills')],
];
const cmdRoots = [['.grok/commands', true], ['.claude/commands', on('claude', 'skills')], ['.agents/commands', true]];
const byName = new Map();
const skillReport = new Report('skills');
for (const [dir, scope, prio, enabled] of skillRoots) {
  if (!isDir(dir)) continue;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const sdir = path.join(dir, e.name);
    if (!e.isDirectory() || !exists(path.join(sdir, 'SKILL.md'))) continue;
    const before = skillReport.items.length;
    const name = lintSkill(sdir, skillReport) || e.name;
    const issues = skillReport.items.slice(before).filter(i => i.level === 'ERROR' || i.level === 'WARN');
    const entry = { name, scope, path: rel(sdir), prio, enabled, errors: issues.filter(i => i.level === 'ERROR').length, warnings: issues.filter(i => i.level === 'WARN').length };
    inv.skills.push(entry);
    if (enabled) { const list = byName.get(name) || []; list.push(entry); byName.set(name, list); }
  }
}
for (const [d, enabled] of cmdRoots) for (const base of new Set([project, root, home])) {
  const dir = path.join(base, d);
  if (!isDir(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.md')) inv.commands.push({ command: '/' + f.replace(/\.md$/, ''), path: rel(path.join(dir, f)), enabled });
}
for (const [name, list] of byName) if (list.length > 1) {
  list.sort((a, b) => a.prio - b.prio);
  r.info(`skill ${name}`, `found ${list.length} times; Grok uses ${list[0].path} (${list[0].scope}) and hides the rest`);
}
for (const i of skillReport.items) if (i.level === 'ERROR' || i.level === 'WARN') r.add(i.level, i.where, i.msg, i.fix);

// ---- MCP servers
const addMcp = (name, source, cfg, needsTrust) => {
  inv.mcp.push({ name, source, needsTrust });
  const s = findSecret(JSON.stringify(cfg || {}));
  if (s) r.error(`${source} → ${name}`, `has a ${s.label} written in the config`, 'move it to an environment variable and reference it from the shell, not the file');
};
const mcpJson = (file, key, needsTrust) => { const j = readJson(file); if (j && j[key]) for (const [n, c] of Object.entries(j[key])) addMcp(n, rel(file), c, needsTrust); };
if (on('claude', 'mcps')) { mcpJson(path.join(project, '.mcp.json'), 'mcpServers', true); mcpJson(path.join(home, '.claude.json'), 'mcpServers', false); }
if (on('cursor', 'mcps')) { mcpJson(path.join(project, '.cursor/mcp.json'), 'mcpServers', true); mcpJson(path.join(home, '.cursor/mcp.json'), 'mcpServers', false); }
for (const [file, trust] of [[path.join(project, '.grok/config.toml'), true], [path.join(home, '.grok/config.toml'), false]]) {
  const t = readToml(file); if (t && t.mcp_servers) for (const [n, c] of Object.entries(t.mcp_servers)) addMcp(n, rel(file), c, trust);
}
const mcpNames = new Map();
for (const m of inv.mcp) mcpNames.set(m.name, [...(mcpNames.get(m.name) || []), m.source]);
for (const [n, srcs] of mcpNames) if (srcs.length > 1) r.info(`mcp ${n}`, `defined in ${srcs.join(', ')}; check which one wins with grok inspect`);

// ---- hooks
const hookJson = (file, trust) => {
  const j = readJson(file); if (!j || !j.hooks) return;
  for (const [event, list] of Object.entries(j.hooks)) {
    inv.hooks.push({ event, source: rel(file), count: Array.isArray(list) ? list.length : 1, needsTrust: trust });
    if (trust && event === 'SessionStart') r.warn(rel(file), 'project hook runs on SessionStart; it executes as soon as you trust the folder', 'read it before running /hooks-trust or --trust');
  }
};
if (on('claude', 'hooks')) for (const f of ['.claude/settings.json', '.claude/settings.local.json']) { hookJson(path.join(project, f), true); hookJson(path.join(home, f), false); }
if (on('cursor', 'hooks')) { hookJson(path.join(project, '.cursor/hooks.json'), true); hookJson(path.join(home, '.cursor/hooks.json'), false); }
for (const [d, trust] of [[path.join(project, '.grok/hooks'), true], [path.join(home, '.grok/hooks'), false]]) {
  if (isDir(d)) for (const f of fs.readdirSync(d)) if (f.endsWith('.json')) hookJson(path.join(d, f), trust);
}

// ---- plugins
for (const [d, scope] of [[path.join(project, '.grok/plugins'), 'project'], [path.join(project, '.claude/plugins'), 'project (claude)'], [path.join(home, '.grok/plugins'), 'user']]) {
  if (isDir(d)) for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) inv.plugins.push({ name: e.name, scope, path: rel(path.join(d, e.name)) });
}

// ---- Claude settings that /import-claude moves over
const cs = readJson(path.join(home, '.claude/settings.json'));
if (cs && (cs.permissions || cs.env)) r.info('~/.claude/settings.json', 'has permissions or env; run /import-claude in Grok Build to copy them into ~/.grok/config.toml');
for (const c of inv.compatOff) r.info('~/.grok/config.toml', `compat.${c} is off, so that source is not loaded`);
if (inv.mcp.some(m => m.needsTrust) || inv.hooks.some(h => h.needsTrust)) r.info('trust', 'project MCP servers, hooks and skills load only after you trust the folder (grok --trust or /hooks-trust)');

// ---- print
if (args.json) {
  console.log(JSON.stringify({ project, inventory: inv, findings: r.items, errors: r.count('ERROR'), warnings: r.count('WARN') }, null, 2));
} else {
  const table = (title, head, rows) => {
    console.log(`\n## ${title} (${rows.length})`);
    if (!rows.length) { console.log('none'); return; }
    console.log('| ' + head.join(' | ') + ' |\n|' + head.map(() => '---').join('|') + '|');
    for (const row of rows) console.log('| ' + row.join(' | ') + ' |');
  };
  console.log(`# What Grok Build picks up in ${project}`);
  table('Rules', ['file', 'kind', 'loaded', '~tokens'], inv.rules.map(x => [x.file, x.kind, x.active ? 'yes' : `no (${x.why})`, x.tokens ?? '']));
  table('Skills', ['name', 'scope', 'path', 'loaded', 'errors/warnings'], inv.skills.map(x => [x.name, x.scope, x.path, x.enabled ? 'yes' : 'no (compat off)', `${x.errors}/${x.warnings}`]));
  table('Slash commands from commands/ folders', ['command', 'path', 'loaded'], inv.commands.map(x => [x.command, x.path, x.enabled ? 'yes' : 'no']));
  table('MCP servers', ['name', 'source', 'needs folder trust'], inv.mcp.map(x => [x.name, x.source, x.needsTrust ? 'yes' : 'no']));
  table('Hooks', ['event', 'source', 'count', 'needs folder trust'], inv.hooks.map(x => [x.event, x.source, x.count, x.needsTrust ? 'yes' : 'no']));
  table('Plugins', ['name', 'scope', 'path'], inv.plugins.map(x => [x.name, x.scope, x.path]));
  console.log('');
  r.print({ quiet: true });
  console.log('\nConfirm on a machine with Grok Build installed: grok inspect   (or grok inspect --json)');
}
process.exitCode = r.count('ERROR') ? 1 : 0;
