// Shared helpers for the grok-build skill scripts. No dependencies (Node 18+).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

// Built-in Grok Build slash commands (docs/user-guide/04-slash-commands.md, Sep 2026).
// A skill with one of these names still works, but only as /user:name, /repo:name etc.
export const BUILTIN_COMMANDS = new Set(('new resume dashboard compact context session-info fork rewind copy export quit home delete rename model effort context-window always-approve multiline history compact-mode vim-mode edit-prompt minimal plan view-plan memory flush dream remember hooks plugins marketplace skills imagine imagine-video loop goal deep-research workflow workflows theme feedback btw mcps doctor release-notes docs tutorial import-claude config-agents personas login logout usage privacy settings timestamps help create-skill hooks-trust').split(/\s+/));

// Frontmatter keys Grok Build documents (08-skills.md) plus keys Claude Code / Codex use.
export const GROK_KEYS = new Set(['name', 'description', 'when-to-use', 'allowed-tools', 'argument-hint', 'user-invocable', 'disable-model-invocation', 'model', 'effort', 'license', 'compatibility', 'metadata']);
export const OTHER_KNOWN_KEYS = new Set(['version', 'context', 'agent', 'hooks', 'paths', 'shell']);

export const RULE_FILENAMES = ['Agents.md', 'Claude.md', 'CLAUDE.md', 'CLAUDE.local.md', 'AGENT.md', 'AGENTS.md'];
// Instruction files other tools use that Grok Build does NOT read.
export const FOREIGN_RULE_FILES = ['GEMINI.md', '.windsurfrules', '.cursorrules', '.github/copilot-instructions.md', 'AGENTS.local.md', '.clinerules', 'CONVENTIONS.md'];

export const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'out', '.next', 'target', 'vendor', '.venv', 'venv', '__pycache__', '.gradle', 'Pods']);

export function exists(p) { try { fs.accessSync(p); return true; } catch { return false; } }
export function isDir(p) { try { return fs.statSync(p).isDirectory(); } catch { return false; } }
export function readText(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } }
export function expandHome(p) { return p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p; }

/** Walk a tree, yielding file paths. Skips heavy dirs. maxDepth counts directory levels. */
export function* walk(root, { maxDepth = 8, includeDirs = false } = {}) {
  const stack = [[root, 0]];
  while (stack.length) {
    const [dir, depth] = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        if (includeDirs) yield full;
        if (depth < maxDepth) stack.push([full, depth + 1]);
      } else if (e.isFile() || e.isSymbolicLink()) {
        yield full;
      }
    }
  }
}

export function gitRoot(dir) {
  try { return execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; }
}
export function gitTracked(root, rel) {
  try { execFileSync('git', ['-C', root, 'ls-files', '--error-unmatch', '--', rel], { stdio: 'ignore' }); return true; } catch { return false; }
}
export function gitIgnored(root, rel) {
  try { execFileSync('git', ['-C', root, 'check-ignore', '-q', '--', rel], { stdio: 'ignore' }); return true; } catch { return false; }
}

// ---------- Minimal TOML reader (enough for Grok config files) ----------
function stripComment(line) {
  let inS = false, inD = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && !inS && line[i - 1] !== '\\') inD = !inD;
    else if (c === "'" && !inD) inS = !inS;
    else if (c === '#' && !inS && !inD) return line.slice(0, i);
  }
  return line;
}
function parseValue(raw) {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (v.startsWith('"""') || v.startsWith("'''")) return v.slice(3, -3);
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1).replace(/\\"/g, '"');
  if (v.startsWith('[')) {
    const inner = v.slice(1, v.lastIndexOf(']'));
    const items = [];
    let cur = '', depth = 0, q = null;
    for (const c of inner) {
      if (q) { cur += c; if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (c === '{' || c === '[') depth++;
      if (c === '}' || c === ']') depth--;
      if (c === ',' && depth === 0) { if (cur.trim()) items.push(parseValue(cur)); cur = ''; continue; }
      cur += c;
    }
    if (cur.trim()) items.push(parseValue(cur));
    return items;
  }
  if (v.startsWith('{')) {
    const obj = {};
    const inner = v.slice(1, v.lastIndexOf('}'));
    let cur = '', depth = 0, q = null; const parts = [];
    for (const c of inner) {
      if (q) { cur += c; if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (c === '{' || c === '[') depth++;
      if (c === '}' || c === ']') depth--;
      if (c === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
      cur += c;
    }
    if (cur.trim()) parts.push(cur);
    for (const p of parts) { const i = p.indexOf('='); if (i > 0) obj[p.slice(0, i).trim().replace(/^["']|["']$/g, '')] = parseValue(p.slice(i + 1)); }
    return obj;
  }
  return v;
}
function setPath(obj, keys, value) {
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) { o[keys[i]] ??= {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = value;
}
function splitKey(k) { return k.split('.').map(s => s.trim().replace(/^["']|["']$/g, '')); }

/** Parse TOML text into a plain object. Arrays of tables are collected as arrays. */
export function parseToml(text) {
  const out = {};
  let table = out;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = stripComment(lines[i]).trim();
    if (!line) continue;
    let m;
    if ((m = line.match(/^\[\[(.+)\]\]$/))) {
      const keys = splitKey(m[1]);
      let o = out;
      for (let j = 0; j < keys.length - 1; j++) { o[keys[j]] ??= {}; o = o[keys[j]]; }
      const last = keys[keys.length - 1];
      o[last] = Array.isArray(o[last]) ? o[last] : [];
      table = {}; o[last].push(table);
      continue;
    }
    if ((m = line.match(/^\[(.+)\]$/))) {
      table = out;
      for (const k of splitKey(m[1])) { table[k] ??= {}; table = table[k]; }
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    // multi-line arrays / inline tables / strings
    const open = (s) => (s.match(/\[/g) || []).length - (s.match(/\]/g) || []).length + (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;
    if ((val.startsWith('[') || val.startsWith('{')) && open(val) > 0) {
      while (open(val) > 0 && i + 1 < lines.length) val += ' ' + stripComment(lines[++i]).trim();
    } else if ((val.startsWith('"""') || val.startsWith("'''")) && !(val.length > 3 && val.endsWith(val.slice(0, 3)))) {
      const q = val.slice(0, 3);
      while (i + 1 < lines.length) { val += '\n' + lines[++i]; if (lines[i].includes(q)) break; }
    }
    setPath(table, splitKey(key), parseValue(val));
  }
  return out;
}
export function readToml(p) { const t = readText(p); if (t == null) return null; try { return parseToml(t); } catch { return { __error: true }; } }
export function readJson(p) { const t = readText(p); if (t == null) return null; try { return JSON.parse(t); } catch { return { __error: true }; } }

// ---------- SKILL.md frontmatter ----------
/** Returns { data, body, raw, error }. Supports scalars, quoted strings, lists, one nesting level, | and > blocks. */
export function parseFrontmatter(text) {
  if (!text.startsWith('---')) return { data: null, body: text, error: 'no frontmatter (file must start with ---)' };
  const end = text.indexOf('\n---', 3);
  if (end < 0) return { data: null, body: text, error: 'frontmatter is not closed with ---' };
  const raw = text.slice(3, end).replace(/^\r?\n/, '');
  const body = text.slice(text.indexOf('\n', end + 1) + 1);
  const data = {};
  const lines = raw.split(/\r?\n/);
  let parentKey = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.match(/^ */)[0].length;
    const t = line.trim();
    if (indent > 0 && parentKey) {
      if (t.startsWith('- ')) { if (!Array.isArray(data[parentKey])) data[parentKey] = []; data[parentKey].push(unq(t.slice(2))); continue; }
      const c = t.indexOf(':');
      if (c > 0) { if (!data[parentKey] || typeof data[parentKey] !== 'object' || Array.isArray(data[parentKey])) data[parentKey] = {}; data[parentKey][t.slice(0, c).trim()] = unq(t.slice(c + 1).trim()); }
      continue;
    }
    const c = t.indexOf(':');
    if (c < 0) return { data, body, raw, error: `cannot read frontmatter line: "${t}"` };
    const key = t.slice(0, c).trim();
    let val = t.slice(c + 1).trim();
    if (val === '|' || val === '>' || val === '|-' || val === '>-') {
      const parts = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || !lines[i + 1].trim())) parts.push(lines[++i].trim());
      data[key] = val.startsWith('>') ? parts.join(' ').trim() : parts.join('\n').trim();
      parentKey = null; continue;
    }
    if (val === '') { data[key] = null; parentKey = key; continue; }
    parentKey = null;
    if (val.startsWith('[') && val.endsWith(']')) data[key] = val.slice(1, -1).split(',').map(s => unq(s.trim())).filter(Boolean);
    else data[key] = unq(val);
  }
  return { data, body, raw, error: null };
}
function unq(s) {
  if (s == null) return s;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  if (s === 'true') return true;
  if (s === 'false') return false;
  return s;
}

// ---------- Secrets ----------
export const SECRET_VALUE_PATTERNS = [
  [/\bxai-[A-Za-z0-9]{20,}/, 'xAI API key'],
  [/\bsk-(ant-|proj-)?[A-Za-z0-9_-]{20,}/, 'OpenAI/Anthropic-style API key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'Google API key'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
];
export function findSecret(text) {
  for (const [re, label] of SECRET_VALUE_PATTERNS) { const m = text.match(re); if (m) return { label, sample: m[0].slice(0, 8) + '…' }; }
  return null;
}
// File name patterns that usually hold secrets. Each has the deny-rule glob we recommend.
export const SECRET_FILES = [
  [/^\.env(\..+)?$/, '**/.env*', n => !/\.(example|sample|template|dist)$/i.test(n)],
  [/\.pem$/, '**/*.pem'],
  [/\.key$/, '**/*.key'],
  [/\.(p12|pfx|jks|keystore)$/, '**/*.{p12,pfx,jks,keystore}'],
  [/^id_(rsa|ed25519|ecdsa|dsa)$/, '**/id_*'],
  [/^credentials(\.json)?$/, '**/credentials*'],
  [/^service-account.*\.json$/, '**/service-account*.json'],
  [/^\.netrc$/, '**/.netrc'],
  [/^\.npmrc$/, '**/.npmrc', (n, text) => /_authToken|_auth=/.test(text || '')],
  [/^secrets?\.(ya?ml|json|toml)$/, '**/secrets.*'],
];
export function secretFileRule(file) {
  const n = path.basename(file);
  for (const [re, glob, extra] of SECRET_FILES) {
    if (re.test(n)) {
      if (extra && !extra(n, n === '.npmrc' ? readText(file) : null)) return null;
      return glob;
    }
  }
  return null;
}

// ---------- Reporting ----------
export class Report {
  constructor(title) { this.title = title; this.items = []; }
  add(level, where, msg, fix = '') { this.items.push({ level, where, msg, fix }); }
  error(w, m, f) { this.add('ERROR', w, m, f); }
  warn(w, m, f) { this.add('WARN', w, m, f); }
  info(w, m, f) { this.add('INFO', w, m, f); }
  ok(w, m) { this.add('OK', w, m); }
  count(level) { return this.items.filter(i => i.level === level).length; }
  print({ json = false, quiet = false } = {}) {
    if (json) { console.log(JSON.stringify({ title: this.title, items: this.items, errors: this.count('ERROR'), warnings: this.count('WARN') }, null, 2)); return; }
    console.log(`# ${this.title}\n`);
    for (const lvl of ['ERROR', 'WARN', 'INFO', 'OK']) {
      for (const i of this.items.filter(x => x.level === lvl)) {
        if (quiet && lvl === 'OK') continue;
        console.log(`${lvl.padEnd(5)} ${i.where}: ${i.msg}${i.fix ? `\n      fix: ${i.fix}` : ''}`);
      }
    }
    console.log(`\n${this.count('ERROR')} error(s), ${this.count('WARN')} warning(s)`);
  }
}

/** Parse --key value / --flag. Names in `flags` never take a value. */
export function parseArgs(argv, flags = []) {
  const args = { _: [] };
  const bool = new Set(['json', 'quiet', 'help', ...flags]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (!bool.has(k) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) args[k] = argv[++i]; else args[k] = true;
    } else args._.push(a);
  }
  return args;
}
