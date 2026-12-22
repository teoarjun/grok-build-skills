#!/usr/bin/env node
// Lint one or more Agent Skills for Grok Build, and check they stay portable to
// Claude Code and OpenAI Codex. Read-only.
// Usage: node check_skill.mjs <skill-dir|SKILL.md> [...more] [--json] [--quiet]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILTIN_COMMANDS, GROK_KEYS, OTHER_KNOWN_KEYS, parseFrontmatter, readText, findSecret, walk, Report, parseArgs } from './lib/common.mjs';

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const TOKEN_CAP = 25000;          // Grok inlines at most the first 25,000 tokens of a skill body
const DESC_MAX = 1024;            // Agent Skills spec / Claude Code limit

/** Lint a skill directory. Adds findings to `r`, returns the parsed name (or null). */
export function lintSkill(target, r) {
  let dir = target, file = target;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) file = path.join(target, 'SKILL.md');
  else dir = path.dirname(target);
  const where = path.relative(process.cwd(), file) || file;
  const text = readText(file);
  if (text == null) { r.error(where, 'SKILL.md not found', 'Every skill is a folder with a SKILL.md file inside.'); return null; }

  const { data, body, error } = parseFrontmatter(text);
  if (error) { r.error(where, error, 'Start the file with a --- block that has name: and description:'); return null; }

  // name
  const dirName = path.basename(path.resolve(dir));
  const name = data.name ?? null;
  if (!name) r.warn(where, `no "name"; Grok uses the folder name "${dirName}", Claude Code and Codex need the field`, `add: name: ${dirName}`);
  else if (!NAME_RE.test(String(name))) r.error(where, `name "${name}" must be lowercase letters, digits and hyphens, 1-64 chars, not starting or ending with "-"`, `name: ${String(name).toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').slice(0, 64)}`);
  else if (name !== dirName) r.warn(where, `name "${name}" differs from folder "${dirName}"; some agents expect them to match`, `rename the folder to ${name}`);
  const effective = (name && NAME_RE.test(String(name))) ? String(name) : dirName;
  if (BUILTIN_COMMANDS.has(effective)) r.warn(where, `"/${effective}" is a Grok Build built-in command; your skill only runs as /user:${effective}, /repo:${effective} or /local:${effective}`, 'pick another name if you want the bare slash command');

  // description
  const desc = data.description;
  if (!desc || !String(desc).trim()) r.error(where, 'no "description"; Grok falls back to the first paragraph, but Claude Code and Codex require it and auto-invocation depends on it', 'description: <what it does>. Use when <trigger phrases>.');
  else {
    const d = String(desc);
    if (d.length > DESC_MAX) r.error(where, `description is ${d.length} chars; the Agent Skills limit is ${DESC_MAX}`, 'shorten it; move detail into the body');
    if (d.length < 40) r.warn(where, 'description is very short; Grok matches prompts against it to decide when to run the skill', 'name the task and the phrases that should trigger it');
    if (!/\buse (it )?(when|for|to)\b|\bwhen the user\b|\btrigger/i.test(d) && !data['when-to-use']) r.warn(where, 'description does not say when to use the skill', 'add "Use when ..." or a when-to-use: field');
    if (/[<>]/.test(d)) r.warn(where, 'description contains < or >; some loaders reject XML-like text here', 'remove angle brackets');
  }

  // keys
  for (const k of Object.keys(data)) {
    if (GROK_KEYS.has(k)) continue;
    if (OTHER_KNOWN_KEYS.has(k)) r.info(where, `"${k}" is not a Grok Build field; Grok ignores it`);
    else if (/_/.test(k) && GROK_KEYS.has(k.replace(/_/g, '-'))) r.error(where, `"${k}" uses underscores; Grok Build expects kebab-case "${k.replace(/_/g, '-')}"`, `rename to ${k.replace(/_/g, '-')}`);
    else r.warn(where, `unknown frontmatter key "${k}"`, 'Grok fields: ' + [...GROK_KEYS].join(', '));
  }
  for (const k of ['user-invocable', 'disable-model-invocation']) {
    if (k in data && typeof data[k] !== 'boolean') r.error(where, `${k} must be true or false, got "${data[k]}"`);
  }
  if (data['user-invocable'] === false && data['disable-model-invocation'] === true) r.error(where, 'user-invocable: false and disable-model-invocation: true together make the skill impossible to run');
  if (data.metadata && typeof data.metadata !== 'object') r.warn(where, 'metadata should be a map of string keys and values');

  // body
  const tokens = Math.ceil(body.length / 4);
  const lines = body.split('\n').length;
  if (tokens > TOKEN_CAP) r.error(where, `body is about ${tokens} tokens; Grok Build inlines only the first ${TOKEN_CAP}`, 'move long material into references/ and tell the agent which file to read');
  else if (lines > 500) r.warn(where, `body is ${lines} lines; keep SKILL.md short and move detail into references/`);
  if (!body.trim()) r.error(where, 'body is empty; the body is the instructions the agent follows');
  if (/(^|\s)(\/Users\/|\/home\/[a-z]|C:\\Users\\)/.test(body)) r.warn(where, 'body has a personal absolute path; it will break on other machines', 'use paths relative to the skill folder');

  // relative links and script references must exist
  const refs = new Set();
  for (const m of body.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) if (!/^[a-z]+:/i.test(m[1])) refs.add(m[1]);
  for (const m of body.matchAll(/(?:^|[\s`(])((?:scripts|references|assets)\/[A-Za-z0-9._\/-]+)/g)) refs.add(m[1].replace(/[.,:;]+$/, ''));
  for (const ref of refs) {
    if (!fs.existsSync(path.join(dir, ref))) r.error(where, `links to "${ref}", which does not exist in the skill folder`);
  }

  // secrets anywhere in the skill
  for (const f of walk(dir, { maxDepth: 4 })) {
    if (/\.(png|jpe?g|gif|zip|ico|woff2?)$/i.test(f) || /\/tests?\//.test(f)) continue;
    const t = readText(f); if (!t || t.length > 2_000_000) continue;
    const s = findSecret(t);
    if (s) r.error(path.relative(process.cwd(), f), `looks like a ${s.label} (${s.sample}); skills get shared, never put secrets in them`, 'read secrets from an environment variable at run time');
  }
  r.ok(where, `name "${effective}" checked`);
  return effective;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = parseArgs(process.argv.slice(2));
  if (!args._.length || args.help) {
    console.log('Usage: node check_skill.mjs <skill-dir|SKILL.md> [...] [--json] [--quiet]');
    process.exit(args.help ? 0 : 2);
  }
  const r = new Report('Grok Build skill check');
  const seen = new Map();
  for (const t of args._) {
    const n = lintSkill(t, r);
    if (n) { if (seen.has(n)) r.warn(t, `duplicate skill name "${n}" (also ${seen.get(n)}); the higher-priority location wins`); seen.set(n, t); }
  }
  r.print({ json: args.json, quiet: args.quiet });
  process.exitCode = r.count('ERROR') ? 1 : 0;
}
