#!/usr/bin/env node
// Privacy and security check before you point xAI Grok Build at a repo.
// Looks for secret files the agent could read, secrets written into agent config,
// risky permission settings, unreviewed project hooks, and the telemetry / trace-upload
// settings in ~/.grok/config.toml. Read-only. Exit 1 when there is an ERROR.
// Usage: node security_check.mjs [project-dir] [--home <dir>] [--json] [--quiet]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { walk, readText, readToml, readJson, isDir, exists, gitRoot, gitTracked, gitIgnored, findSecret, secretFileRule, Report, parseArgs } from './lib/common.mjs';

const args = parseArgs(process.argv.slice(2));
if (args.help) { console.log('Usage: node security_check.mjs [project-dir] [--home <dir>] [--json] [--quiet]'); process.exit(0); }
const project = path.resolve(args._[0] || '.');
const home = path.resolve(args.home || os.homedir());
if (!isDir(project)) { console.error(`Not a folder: ${project}`); process.exit(2); }
const root = gitRoot(project);
const r = new Report(`Grok Build security check: ${project}`);
const relp = p => path.relative(project, p) || '.';

// ---- collect deny rules from every place Grok reads them
const denyRules = [];
const addDeny = (list, src) => { for (const d of list || []) denyRules.push({ rule: String(d), src }); };
const userCfgPath = path.join(home, '.grok', 'config.toml');
const userCfg = readToml(userCfgPath) || {};
const projCfgPath = path.join(project, '.grok', 'config.toml');
const projCfg = readToml(projCfgPath) || {};
for (const [cfg, src] of [[userCfg, '~/.grok/config.toml'], [projCfg, '.grok/config.toml']]) {
  addDeny(cfg.permission?.deny, src);
  for (const rule of cfg.permission?.rules || []) if (rule.action === 'deny' && rule.tool) addDeny([`${rule.tool}(${rule.pattern ?? '*'})`], src);
}
for (const f of ['.claude/settings.json', '.claude/settings.local.json']) {
  addDeny(readJson(path.join(project, f))?.permissions?.deny, f);
  addDeny(readJson(path.join(home, f))?.permissions?.deny, '~/' + f);
}
// glob → regex (Grok: * and ? do not cross /, ** does; {a,b} alternatives)
const globRe = g => new RegExp('^' + g.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^}]+)\}/g, (_, a) => '(' + a.split(',').join('|') + ')').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '(.*/)?') + '$');
function denied(fileRel, tool) {
  const abs = path.join(project, fileRel);
  return denyRules.some(({ rule }) => {
    const m = rule.match(/^(\w+)\((.*)\)$/);
    if (!m) return rule === '*' || rule.toLowerCase() === tool.toLowerCase();
    if (m[1].toLowerCase() !== tool.toLowerCase()) return false;
    const pat = m[2];
    if (pat === '*' || pat === '**') return true;
    try { return globRe(pat).test(fileRel) || globRe(pat).test(abs); } catch { return false; }
  });
}

// ---- 1. secret files the agent could read
const secretFiles = [];
for (const f of walk(project, { maxDepth: 7 })) {
  const glob = secretFileRule(f);
  if (!glob) continue;
  const p = relp(f);
  secretFiles.push(p);
  const tracked = root ? gitTracked(root, path.relative(root, f)) : false;
  if (tracked) r.error(p, 'secret-looking file is committed to git; anyone with the repo, and any agent, can read it', 'rotate the secret, git rm --cached the file and add it to .gitignore');
  const ignored = root ? gitIgnored(root, path.relative(root, f)) : false;
  if (!denied(p, 'Read')) {
    r.warn(p, `Grok Build can read this file (Read tools and shell commands like cat)${ignored ? '; .gitignore does not stop an agent' : ''}`, `add to [permission] deny in .grok/config.toml: "Read(${glob})", "Edit(${glob})"  (node scripts/harden.mjs writes this for you)`);
  } else r.ok(p, 'covered by a Read deny rule');
}
if (!secretFiles.length) r.ok('project', 'no secret-looking files found');

// ---- 2. secrets written into agent config files
const cfgFiles = ['.grok/config.toml', '.mcp.json', '.cursor/mcp.json', '.claude/settings.json', '.claude/settings.local.json', 'AGENTS.md', 'CLAUDE.md'];
for (const f of cfgFiles) {
  const t = readText(path.join(project, f)); if (!t) continue;
  const s = findSecret(t);
  if (s) r.error(f, `contains what looks like a ${s.label} (${s.sample})`, 'move it into an environment variable; config and rule files get committed and sent to the model');
}
for (const dir of ['.grok/skills', '.claude/skills', '.agents/skills', '.grok/hooks']) {
  const d = path.join(project, dir); if (!isDir(d)) continue;
  for (const f of walk(d, { maxDepth: 4 })) { const t = readText(f); const s = t && findSecret(t); if (s) r.error(relp(f), `contains what looks like a ${s.label}`, 'remove it and rotate the key'); }
}
const uc = readText(userCfgPath); const us = uc && findSecret(uc);
if (us) r.warn('~/.grok/config.toml', `contains what looks like a ${us.label}`, 'prefer XAI_API_KEY or MCP env from your shell or a secret manager');

// ---- 3. permission mode and limits
const mode = userCfg.ui?.permission_mode;
const anyDeny = denyRules.length > 0;
if (mode === 'always-approve' || mode === 'bypassPermissions') {
  r[anyDeny ? 'warn' : 'error']('~/.grok/config.toml', `permission_mode is "${mode}": tools run without asking${anyDeny ? '' : ', and there are no deny rules'}`, 'use "ask" or "auto" for daily work; keep always-approve for CI with deny rules');
}
if (userCfg.ui?.yolo === true) r.warn('~/.grok/config.toml', '[ui] yolo = true turns on always-approve');
// scripts and CI that run grok unattended
for (const f of walk(project, { maxDepth: 5 })) {
  if (!/\.(sh|bash|ya?ml|mjs|js|ts|py|toml|mk)$|Makefile$/.test(f)) continue;
  const t = readText(f); if (!t || t.length > 500_000 || !/\bgrok\b/.test(t)) continue;
  for (const line of t.replace(/\\\r?\n/g, ' ').split('\n')) {
    if (!/\bgrok\b[^\n]*\s(-p|--single|--prompt-file|--prompt-json)\b/.test(line)) continue;
    const auto = /--yolo|--always-approve|bypassPermissions/.test(line);
    if (auto && !/--deny|--disallowed-tools|--tools\b/.test(line)) r.warn(relp(f), 'runs grok -p with always-approve and no --deny / --tools limit', 'add --deny "Bash(rm -rf *)" or a --tools allowlist, plus --max-turns');
    if (!/--max-turns/.test(line)) r.info(relp(f), 'grok -p without --max-turns; a stuck run keeps spending', 'add --max-turns 30 (or what the job needs)');
    break;
  }
}

// ---- 4. project hooks and MCP servers that run code once the folder is trusted
for (const f of ['.claude/settings.json', '.claude/settings.local.json', '.cursor/hooks.json']) {
  const j = readJson(path.join(project, f));
  if (j?.hooks && Object.keys(j.hooks).length) r.warn(f, `defines hooks (${Object.keys(j.hooks).join(', ')}); Grok Build runs them after you trust the folder`, 'read each command before grok --trust or /hooks-trust');
}
if (isDir(path.join(project, '.grok/hooks'))) r.warn('.grok/hooks', 'project hooks run shell commands after the folder is trusted', 'review them before trusting');
for (const f of ['.mcp.json', '.cursor/mcp.json']) {
  const j = readJson(path.join(project, f));
  if (j?.mcpServers) r.info(f, `project MCP servers start after folder trust: ${Object.keys(j.mcpServers).join(', ')}`);
}
if (session(userCfg).load_envrc === true) r.warn('~/.grok/config.toml', '[session] load_envrc = true injects .envrc variables into bash', 'turn it off unless you need it');
function session(c) { return c.session || {}; }

// ---- 5. data leaving the machine
const feat = userCfg.features || {}, tel = userCfg.telemetry || {};
if (!exists(userCfgPath)) r.info('~/.grok/config.toml', 'not found; all privacy settings are at their defaults');
if (feat.telemetry === undefined) r.info('[features] telemetry', 'not set; product telemetry follows the default', 'set telemetry = "off" (or false) in [features] if you do not want product analytics');
else r.ok('[features] telemetry', `set to ${JSON.stringify(feat.telemetry)}`);
if (tel.trace_upload === undefined) r.warn('[telemetry] trace_upload', 'not set; session-trace upload follows the telemetry setting', 'set [telemetry] trace_upload = false to keep session traces on your machine');
else if (tel.trace_upload === true) r.warn('[telemetry] trace_upload', 'true: session traces are uploaded');
else r.ok('[telemetry] trace_upload', 'false');
if (feat.codebase_indexing) r.info('[features] codebase_indexing', `on (${JSON.stringify(feat.codebase_indexing)}); pass include/exclude globs if only some repos should be indexed`);
if (tel.otel_log_tool_content === true || tel.otel_log_user_prompts === true) r.warn('[telemetry] otel_*', 'external OTEL is set to log prompt or tool content to your collector', 'keep content gates off unless your security team needs them');

// ---- 6. sandbox and shell environment
const sb = userCfg.sandbox?.profile;
if (!sb || sb === 'off') r.info('[sandbox] profile', 'off: approved shell commands can read and write anywhere your user can', 'run grok --sandbox workspace (daily work) or --sandbox strict (untrusted code)');
else r.ok('[sandbox] profile', sb);
const sep = userCfg.shell_environment_policy;
if (!sep) r.warn('[shell_environment_policy]', 'not set; commands Grok runs inherit every environment variable, including tokens', 'set inherit = "core" and ignore_default_excludes = false');
else if (sep.ignore_default_excludes !== false && sep.inherit !== 'core' && sep.inherit !== 'none' && !sep.include_only) r.warn('[shell_environment_policy]', 'set, but *KEY* / *SECRET* / *TOKEN* variables are still passed to commands', 'set ignore_default_excludes = false');
else r.ok('[shell_environment_policy]', 'filters secret environment variables');

r.info('/privacy', 'coding-data sharing, retention and training is an account setting that no file shows; open it with /privacy inside Grok Build (team admins control it, ZDR locks it)');
r.print({ json: args.json, quiet: args.quiet });
process.exitCode = r.count('ERROR') ? 1 : 0;
