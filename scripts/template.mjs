#!/usr/bin/env node
/**
 * Start a site from this template, and later bring the template's changes into it.
 * Explained on https://cfsite.klaska.net/new-site/#update
 *
 *   node scripts/template.mjs new <folder> --name <worker> --host <hostname> [--zone <zone>]
 *   node scripts/template.mjs update [--from <template checkout or git URL>] [--to <ref>]
 *
 * `new` (run in the template) writes a copy of the last commit with the names replaced, and
 * template.json, which remembers the names and the commit. `update` (run in the site's
 * repository) takes the template as it was at that commit and as it is now, and merges the
 * difference into the site's files, so what the site changed for itself stays. It only
 * changes the working tree: commit the result on a branch and open a pull request.
 *
 * Exit codes of `update`: 0 done or nothing to do, 2 done but some files need a decision
 * (conflict markers inside, or listed as removed from the template), 1 error.
 *
 * No dependencies besides git.
 *
 * Part of cfsite by Radim Klaška, https://cfsite.klaska.net, CC BY-NC 4.0. Commercial use needs
 * a separate licence: https://cfsite.klaska.net/new-site/#licence
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const TEMPLATE = 'https://github.com/radimklaska/cfsite';
const STATE = 'template.json';

// The site's own: `new` copies them as a starting point, `update` never touches them.
const isOwn = (f) => f.startsWith('site/') || f === 'README.md' || f === 'CLAUDE.md' || f === STATE;
// Only for the template itself. Its LICENSE would claim the site's own content too; the credit
// in the comment above goes with the script instead.
const isTemplateOnly = (f) => f === 'tests/template.test.mjs' || f === 'LICENSE';
// Holds the names it looks for, so they are not replaced in it.
const isLiteral = (f) => f === 'scripts/template.mjs';

const git = (cwd, ...args) =>
  execFileSync('git', ['-C', cwd, ...args], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

/** Replace the template's names. Links to its documentation (https://cfsite.klaska.net/...)
 *  and to its repository stay: they are where the files are explained. */
export function render(text, { name, host, zone }) {
  const escaped = (s) => s.replace(/\./g, '\\.');
  return text
    .replaceAll('cfsite\\.klaska\\.net', () => escaped(host))
    .replace(/(?<!https:\/\/)cfsite\.klaska\.net/g, () => host)
    .replace(/https:\/\/cfsite\.klaska\.net(?!\/[a-z#])/g, () => `https://${host}`)
    .replace(/(["'`])cfsite(-www)?\1/g, (_, q, www = '') => `${q}${name}${www}${q}`)
    .replace(/(?<![\w.\\@])klaska\.net/g, () => zone);
}

/** The template's files at a commit: Map of path -> {mode, data}, names replaced. */
function filesAt(repo, commit, values) {
  const files = new Map();
  for (const line of git(repo, 'ls-tree', '-r', '-z', commit).toString().split('\0').filter(Boolean)) {
    const [meta, file] = line.split('\t');
    if (isTemplateOnly(file)) continue;
    const [mode, , object] = meta.split(' ');
    let data = git(repo, 'cat-file', 'blob', object);
    if (!isOwn(file) && !isLiteral(file) && !data.includes(0)) data = Buffer.from(render(data.toString('utf8'), values));
    files.set(file, { mode, data });
  }
  return files;
}

function write(root, file, { mode, data }) {
  const to = path.join(root, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
  fs.chmodSync(to, mode === '100755' ? 0o755 : 0o644);
}

const writeState = (root, state) =>
  fs.writeFileSync(path.join(root, STATE), `${JSON.stringify(state, null, 2)}\n`);

export function create(template, folder, { name, host, zone }) {
  const hostname = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;
  // Previews are at pr-<N>-<name>.<account>.workers.dev, and a DNS label holds 63 characters.
  if (!/^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/.test(name ?? '')) throw new Error(`--name: lowercase letters, digits and hyphens, at most 50 (got ${name})`);
  if (!hostname.test(host ?? '') || host.startsWith('www.')) throw new Error(`--host: a lowercase hostname without www (got ${host})`);
  zone ??= host;
  if (host !== zone && !host.endsWith(`.${zone}`)) throw new Error(`--host ${host} is not in --zone ${zone}`);
  if (fs.existsSync(folder) && fs.readdirSync(folder).some((f) => f !== '.git')) throw new Error(`${folder} is not empty`);

  const commit = git(template, 'rev-parse', 'HEAD').toString().trim();
  for (const [file, entry] of filesAt(template, commit, { name, host, zone })) write(folder, file, entry);
  writeState(folder, { template: TEMPLATE, commit, name, host, zone });
  return commit;
}

/** Merge the template's changes since template.json's commit into `site`. */
export function update(site, { from, to } = {}) {
  const statePath = path.join(site, STATE);
  if (!fs.existsSync(statePath)) throw new Error(`no ${STATE}: this repository was not started with "template.mjs new"`);
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'template-'));
  try {
    const repo = path.join(tmp, 'template');
    execFileSync('git', ['clone', '--quiet', '--no-checkout', '--', from ?? state.template, repo], { stdio: ['ignore', 'pipe', 'pipe'] });
    const next = git(repo, 'rev-parse', '--verify', '--end-of-options', `${to ?? 'HEAD'}^{commit}`).toString().trim();
    const result = { from: state.commit, to: next, changed: [], conflicts: [], log: '' };
    if (next === state.commit) return result;
    result.log = git(repo, 'log', '--no-merges', '--format=- %s', `${state.commit}..${next}`).toString().trim();

    const before = filesAt(repo, state.commit, state);
    const after = filesAt(repo, next, state);
    for (const file of [...new Set([...before.keys(), ...after.keys()])].sort()) {
      if (isOwn(file)) continue;
      const a = before.get(file);
      const b = after.get(file);
      if (a && b && a.mode === b.mode && a.data.equals(b.data)) continue;
      const target = path.join(site, file);
      const mine = fs.existsSync(target) ? fs.readFileSync(target) : null;

      if (!b) {
        if (mine === null) continue;
        if (mine.equals(a.data)) {
          fs.rmSync(target);
          result.changed.push(file);
        } else {
          result.conflicts.push(`${file} (removed from the template, changed here: delete it or keep it)`);
        }
      } else if (mine === null) {
        if (a) continue; // the site deleted it on purpose
        write(site, file, b);
        result.changed.push(file);
      } else if (mine.equals(b.data) || (a && mine.equals(a.data))) {
        write(site, file, b);
        result.changed.push(file);
      } else {
        const side = (n, data) => {
          fs.writeFileSync(path.join(tmp, n), data);
          return path.join(tmp, n);
        };
        const merged = spawnSync('git', ['merge-file', '-p', '-L', 'this site', '-L', 'template before', '-L', 'template now',
          side('mine', mine), side('before', a?.data ?? ''), side('after', b.data)], { maxBuffer: 64 * 1024 * 1024 });
        // The exit status is the number of conflicts; 128 and up (or none) is a failure, such as a binary file.
        if (merged.status === null || merged.status >= 128) {
          result.conflicts.push(`${file} (cannot be merged, left as it was)`);
          continue;
        }
        write(site, file, { mode: b.mode, data: merged.stdout });
        result.changed.push(file);
        if (merged.status > 0) result.conflicts.push(`${file} (conflict markers inside)`);
      }
    }
    writeState(site, { ...state, commit: next });
    return result;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: Object.fromEntries(['name', 'host', 'zone', 'from', 'to'].map((o) => [o, { type: 'string' }])),
  });
  const [command, folder] = positionals;
  const here = path.join(import.meta.dirname, '..');
  if (command === 'new' && folder) {
    const commit = create(here, path.resolve(folder), values);
    console.log(`${folder}: a copy of the template at ${commit.slice(0, 7)}. Next: replace site/, README.md and CLAUDE.md.`);
    return 0;
  }
  if (command === 'update' && !folder) {
    const r = update(here, values);
    if (r.from === r.to) {
      console.log(`Up to date with the template (${r.to.slice(0, 7)}).`);
      return 0;
    }
    console.log(`Template ${r.from.slice(0, 7)} -> ${r.to.slice(0, 7)}:\n${r.log}\n\nChanged files:`);
    console.log(r.changed.map((f) => `- ${f}`).join('\n') || '- none besides template.json');
    if (r.conflicts.length) console.log(`\nNeeds a decision:\n${r.conflicts.map((f) => `- ${f}`).join('\n')}`);
    return r.conflicts.length ? 2 : 0;
  }
  console.error('usage: template.mjs new <folder> --name <worker> --host <hostname> [--zone <zone>]\n       template.mjs update [--from <template>] [--to <ref>]');
  return 1;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(err.stderr?.toString().trim() || err.message);
    process.exitCode = 1;
  }
}
