/**
 * scripts/template.mjs: a new site gets its own names everywhere, and later template changes
 * reach it without losing its own. Only in the template, not copied to sites.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { create, render, update } from '../scripts/template.mjs';

const ROOT = path.join(import.meta.dirname, '..');
const NAMES = { name: 'novak', host: 'web.novak.example', zone: 'novak.example' };

function setup(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'template-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const template = path.join(tmp, 'template');
  const site = path.join(tmp, 'site');
  // The working tree as a commit, so uncommitted changes are tested too.
  const files = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .toString().split('\0').filter((f) => f && fs.existsSync(path.join(ROOT, f)));
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(template, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(template, f));
  }
  const git = (...args) => execFileSync('git', ['-C', template, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args]);
  git('init', '--quiet');
  const commit = (message) => {
    git('add', '-A');
    git('commit', '--quiet', '-m', message);
  };
  commit('start');
  create(template, site, NAMES);
  const at = (root) => ({
    read: (f) => fs.readFileSync(path.join(root, f), 'utf8'),
    edit: (f, from, to) => {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      assert.ok(text.includes(from), `${f} has no ${from}`);
      fs.writeFileSync(path.join(root, f), text.replace(from, to));
    },
    has: (f) => fs.existsSync(path.join(root, f)),
    remove: (f) => fs.rmSync(path.join(root, f)),
    write: (f, text) => fs.writeFileSync(path.join(root, f), text),
  });
  return { template: at(template), site: at(site), commit, update: () => update(site, { from: template }) };
}

test('a new site has its own names, links to the documentation stay', (t) => {
  const { site } = setup(t);
  assert.match(site.read('wrangler.jsonc'), /"name": "novak",[\s\S]*"pattern": "web\.novak\.example"/);
  assert.match(site.read('www-redirect/wrangler.jsonc'), /"name": "novak-www",[\s\S]*"pattern": "www\.web\.novak\.example"/);
  assert.match(site.read('.github/workflows/deploy.yml'), /PROD_URL: https:\/\/web\.novak\.example\n/);
  assert.match(site.read('.github/workflows/link-checker.yml'), /'https:\/\/web\\\.novak\\\.example\/\(/);
  assert.match(site.read('scripts/create-deploy-token.sh'), /CF_ZONE:-novak\.example\}/);
  assert.equal(JSON.parse(site.read('package-lock.json')).name, 'novak');
  assert.ok(!site.has('tests/template.test.mjs') && !site.has('LICENSE'));
  assert.match(site.read('scripts/template.mjs'), /Radim Klaška, https:\/\/cfsite\.klaska\.net, CC BY-NC 4\.0/);

  const managed = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard']).toString().split('\0')
    .filter((f) => f && site.has(f) && !/^(site\/|README\.md|CLAUDE\.md|scripts\/template\.mjs)/.test(f));
  assert.ok(managed.length > 10);
  for (const f of managed) {
    const left = site.read(f).replace(/https:\/\/cfsite\.klaska\.net\/[a-z]/g, '').replace(/github\.com\/radimklaska\/cfsite/g, '');
    assert.doesNotMatch(left, /cfsite|(?<!radim)klaska\.net/, `${f} still has the template's name`);
  }
});

test('the script itself keeps the names it looks for', (t) => {
  const { site } = setup(t);
  assert.equal(site.read('scripts/template.mjs'), fs.readFileSync(path.join(ROOT, 'scripts/template.mjs'), 'utf8'));
});

test('an update brings the changes and keeps what the site changed', (t) => {
  const { template, site, commit, update } = setup(t);
  site.edit('.gitignore', 'node_modules/', 'node_modules/\n.env');
  site.write('site/index.html', 'own page');
  site.remove('.github/workflows/claude.yml');
  template.edit('.gitignore', 'visual-report/', 'visual-report/\ncoverage/');
  template.edit('wrangler.jsonc', '"cfsite.klaska.net"', '"cfsite.klaska.net" /* new */');
  template.edit('.github/workflows/claude.yml', 'name: Claude Code', 'name: Claude');
  template.write('site/index.html', 'template page');
  template.write('tests/new.txt', 'for cfsite.klaska.net');
  template.remove('playwright.config.mjs');
  commit('Add things');

  const r = update();
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.log, '- Add things');
  assert.match(site.read('.gitignore'), /\.env[\s\S]*coverage\//);
  assert.match(site.read('wrangler.jsonc'), /"web\.novak\.example" \/\* new \*\//);
  assert.equal(site.read('tests/new.txt'), 'for web.novak.example');
  assert.equal(site.read('site/index.html'), 'own page');
  assert.ok(!site.has('.github/workflows/claude.yml') && !site.has('playwright.config.mjs'));
  assert.deepEqual(update().changed, [], 'a second update has nothing to do');
});

test('a conflict is reported and marked', (t) => {
  const { template, site, commit, update } = setup(t);
  site.edit('wrangler.jsonc', '2026-11-15', '2026-11-16');
  template.edit('wrangler.jsonc', '2026-11-15', '2026-12-01');
  commit('New date');
  assert.deepEqual(update().conflicts, ['wrangler.jsonc (conflict markers inside)']);
  assert.match(site.read('wrangler.jsonc'), /<<<<<<< this site[\s\S]*2026-11-16[\s\S]*2026-12-01[\s\S]*>>>>>>> template now/);
});

test('render replaces names only', () => {
  const same = 'https://cfsite.klaska.net/hosting/#www https://github.com/radimklaska/cfsite radim@klaska.net';
  assert.equal(render(same, NAMES), same);
  assert.equal(render('"cfsite" www.cfsite.klaska.net on klaska.net', NAMES), '"novak" www.web.novak.example on novak.example');
});
