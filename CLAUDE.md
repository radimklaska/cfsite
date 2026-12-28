# CLAUDE.md

Self-documenting site about how the klaska.net static sites run on Cloudflare
(https://cfsite.klaska.net). The content describes the repository's own setup, so a change
to the setup must update the page that explains it, and the other way round.

## Layout

- `site/` is published as-is (no build). One page per folder (`hosting/index.html` ->
  `/hosting/`), `404.html`, `_redirects`, `style.css`, `favicon.svg`, `robots.txt`.
  The header/nav/footer is repeated in every page on purpose (no build step): change all
  pages together.
- `site/_headers`: response headers (`Content-Signal` on every response). `site/robots.txt`
  carries the same content signals: change both together.
- `site/<page>/index.md`: the Markdown version of every page (its `<main>` only), written
  by hand. A page change updates its `index.md` in the same commit; a new page also needs
  the `<link rel="alternate">`, a `Link` rule in `_headers` and a line in `site/llms.txt`.
  `npm test` (`tests/markdown.test.mjs`, run by the deploy job) checks all of that.
- `wrangler.jsonc`: assets-only Worker `cfsite`, custom domain cfsite.klaska.net.
- `www-redirect/`: Worker `cfsite-www` on www.cfsite.klaska.net, 301 to the hostname
  without `www.`. Deployed by the production job after the site.
- `.github/workflows/deploy.yml`: production, previews + comment (QR, collapse), visual,
  lighthouse, cleanup. `.github/lighthouse-summary.jq`: Lighthouse job summary.
- `tests/visual.spec.mjs`: preview vs production screenshots of every page in `site/`.
  `tests/visual-report.mjs`: job summary table, comment row data and the self-contained
  diffs page (uploaded unzipped, opens in the browser).
- `scripts/template.mjs`: `new` writes a site under its own names, `update` (run in the site)
  merges later template changes into it; `tests/template.test.mjs`,
  `tests/conflicts.test.mjs` (no conflict markers left). Client sites depend on it:
  a name of this site added to any file outside `site/` must be one that `render()` replaces.
- `LICENSE`: CC BY-NC 4.0, the official text unchanged. The terms for credit, commercial use and
  contributions are in README.md and `site/new-site/`: change both together. Sites don't get a
  copy; the credit in `scripts/template.mjs` goes with them.
- `scripts/create-deploy-token.sh`: per-repo Cloudflare token -> repo secrets.

## Rules

- Changes go through pull requests. A PR that changes how pages look fails `visual` on
  purpose: open the diffs page linked in the preview comment, then merge.
- Keep every tool pinned to an exact version and commit `package-lock.json`. Updates take
  only releases at least 7 days old: `npm install --save-dev --save-exact --before="$(date -u -d '-7 days' +%Y-%m-%dT%H:%M:%SZ)" <pkg>@latest`.
- Never create a DNS record for cfsite.klaska.net or www.cfsite.klaska.net by hand: the
  deploy creates them.
- Content: plain English, minimal design, no JavaScript, no web fonts. Keep Lighthouse
  accessibility, best practices and SEO at 100.
- Links to repository files use `https://github.com/radimklaska/cfsite/blob/main/...`; the
  link checker fails if the file is not on `main` yet.
- No personal or internal details (private hosts, account IDs, tokens) in the content.
