/**
 * The Markdown versions of the pages (site/<page>/index.md) and the content signals.
 * Explained on https://cfsite.klaska.net/checks/#markdown
 *
 * Every page (site/**\/index.html) must have an index.md next to it, linked from the
 * page's <head>, from a Link header in site/_headers and from site/llms.txt. The
 * Markdown must hold all of the page's <main>: the same headings, every paragraph, list
 * item, table cell and code block as text in the same order, and every link target. The
 * header, navigation, footer and forms are left out on purpose. Extra text is allowed.
 *
 * No dependencies: node --test tests/*.test.mjs (npm test). Runs in the deploy job.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SITE = path.join(import.meta.dirname, '..', 'site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');

// Every page, found on disk so a new one cannot be forgotten. 404.html is not an
// index.html, so it has no Markdown version: it is only served for missing paths.
const pages = fs
  .readdirSync(SITE, { recursive: true })
  .filter((f) => path.basename(f) === 'index.html')
  .map((f) => {
    const dir = path.dirname(f) === '.' ? '' : `${path.dirname(f).split(path.sep).join('/')}/`;
    return { html: f, md: path.join(path.dirname(f), 'index.md'), url: `/${dir}`, mdUrl: `/${dir}index.md` };
  })
  .sort((a, b) => a.url.localeCompare(b.url));

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');

// Applied to both sides: emphasis and code markers do not count, nor does wrapping.
const norm = (s) => s.replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();

const BLOCK = /<\/?(?:p|li|ul|ol|h[1-6]|pre|table|thead|tbody|tr|td|th|blockquote|div|section|dl|dt|dd)\b[^>]*>/g;

/** The text blocks, headings and link targets of a page's <main>. */
function htmlContent(html) {
  const main = html.match(/<main>([\s\S]*?)<\/main>/)?.[1].replace(/<form\b[\s\S]*?<\/form>/g, '');
  assert.ok(main, 'no <main> element');
  const headings = [...main.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h[1-6]>/g)].map(
    (m) => `${'#'.repeat(m[1])} ${norm(decode(m[2].replace(/<[^>]+>/g, '')))}`,
  );
  const hrefs = [...main.matchAll(/<a\s[^>]*\bhref="([^"]*)"/g)].map((m) => decode(m[1]));
  const blocks = decode(main.replace(/<br\b[^>]*>/g, ' ').replace(BLOCK, '\u0000').replace(/<[^>]+>/g, ''))
    .split('\u0000')
    .map(norm)
    .filter(Boolean);
  return { blocks, headings, hrefs };
}

/** The Markdown as plain text (one line), its headings and its link targets. */
function mdContent(md) {
  const hrefs = [];
  const headings = [...md.replace(/^ *```[\s\S]*?^ *```/gm, '').matchAll(/^(#{1,6}) +(.*)$/gm)].map(
    (m) => `${m[1]} ${norm(m[2].replace(/\[([^\]]*)\]\([^)\s]+\)/g, '$1'))}`,
  );
  const text = md
    .replace(/^ *```.*$/gm, '')
    .replace(/!?\[([^\]]*)\]\(([^)\s]+)\)/g, (_, t, u) => (hrefs.push(u), t))
    .replace(/<(https?:\/\/[^>\s]+)>/g, (_, u) => (hrefs.push(u), u))
    .replace(/^ *#{1,6} +/gm, '')
    .replace(/^ *(?:[-+]|\d+\.) +/gm, '')
    .replace(/^ *> ?/gm, '')
    // Tables: drop the separator row, turn the cell borders into spaces.
    .replace(/^ *\|[ :|-]*\| *$/gm, '')
    .replace(/^ *\|.*\| *$/gm, (row) => row.replace(/\|/g, ' '));
  return { text: norm(text), headings, hrefs };
}

/** The blocks not found in the text, searched in order: each one after the previous. */
function missingInOrder(blocks, text) {
  let pos = 0;
  return blocks.filter((b) => {
    const at = text.indexOf(b, pos);
    if (at === -1) return true;
    pos = at + b.length;
    return false;
  });
}

test('pages are found', () => {
  assert.ok(pages.some((p) => p.url === '/'), 'no site/index.html');
});

for (const p of pages) {
  test(`${p.url} has a complete Markdown version`, () => {
    assert.ok(fs.existsSync(path.join(SITE, p.md)), `missing site/${p.md}`);
    const html = htmlContent(read(p.html));
    const md = mdContent(read(p.md));
    assert.deepEqual(md.headings, html.headings, `headings of ${p.md} differ from ${p.html}`);
    const missing = missingInOrder(html.blocks, md.text);
    assert.deepEqual(missing, [], `text of ${p.html} missing from ${p.md} (or out of order)`);
    const missingLinks = html.hrefs.filter((h) => !md.hrefs.includes(h));
    assert.deepEqual(missingLinks, [], `links of ${p.html} missing from ${p.md}`);
  });

  test(`${p.url} links its Markdown version`, () => {
    const link = `<link rel="alternate" type="text/markdown" href="${p.mdUrl}">`;
    assert.ok(read(p.html).includes(link), `${p.html} lacks ${link}`);

    const headers = read('_headers');
    const rule = new RegExp(
      `^${p.url.replace(/[/.]/g, '\\$&')}\\n(?: +.*\\n)*? +Link: <${p.mdUrl.replace(/[/.]/g, '\\$&')}>; rel="alternate"; type="text/markdown"$`,
      'm',
    );
    assert.match(headers, rule, `site/_headers lacks the Link header for ${p.url}`);

    assert.ok(read('llms.txt').includes(`](${p.mdUrl})`), `site/llms.txt does not list ${p.mdUrl}`);
  });
}

test('Markdown and text files are served as UTF-8', () => {
  const headers = read('_headers');
  assert.match(headers, /^\/\*\.md\n +Content-Type: text\/markdown; charset=utf-8$/m);
  assert.match(headers, /^\/\*\.txt\n +Content-Type: text\/plain; charset=utf-8$/m);
});

test('robots.txt and the Content-Signal header say the same', () => {
  const robots = read('robots.txt').match(/^Content-Signal: *(.+)$/m)?.[1].trim();
  const header = read('_headers').match(/^\/\*\n(?: +.*\n)*? +Content-Signal: *(.+)$/m)?.[1].trim();
  assert.ok(robots, 'robots.txt has no Content-Signal line');
  assert.equal(header, robots, 'site/_headers /* Content-Signal differs from robots.txt');
});
