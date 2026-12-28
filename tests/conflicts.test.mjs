/**
 * No conflict markers left by a template update (scripts/template.mjs update). `npm test` runs
 * before any upload, so a page with markers in it reaches neither a preview nor production.
 * Explained on https://cfsite.klaska.net/new-site/#update
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');

test('no file has conflict markers', () => {
  const files = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .toString().split('\0').filter((f) => f && fs.existsSync(path.join(ROOT, f)));
  assert.ok(files.length > 0);
  const marked = files.filter((f) => /^(?:<{7}|>{7}) /m.test(fs.readFileSync(path.join(ROOT, f), 'latin1')));
  assert.deepEqual(marked, [], 'settle these conflicts first');
});
