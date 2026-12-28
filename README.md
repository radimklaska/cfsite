# cfsite

How Radim Klaška's static sites are hosted on Cloudflare, published at
**https://cfsite.klaska.net**, and built exactly the way it describes. It is also the
template for a new site: `scripts/template.mjs new` writes one, and `template.mjs update` in
that site merges later template changes (see [New site](https://cfsite.klaska.net/new-site/)).

## Hosting

- Cloudflare Worker `cfsite`, static assets only, on the custom domain
  cfsite.klaska.net (`wrangler.jsonc`). Publishes `site/`; nothing to build.
- Worker `cfsite-www` (`www-redirect/`) on www.cfsite.klaska.net: 301 to
  cfsite.klaska.net, path and query kept. Deployed with the site.
- Cloudflare creates the DNS records and certificates on deploy. Never create a DNS record
  for either hostname by hand: the deploy refuses to replace one (error 100117).
- Content signals: everything allowed (`search=yes, ai-input=yes, ai-train=yes`), in
  `site/robots.txt` and as a `Content-Signal` header on every response (`site/_headers`).
- Markdown versions for AI agents: `site/<page>/index.md` next to every `index.html`,
  written by hand, linked from the page's `<head>`, a `Link` header (`site/_headers`) and
  `site/llms.txt`; `npm test` (`tests/markdown.test.mjs`, run by the deploy job before any
  upload) fails if one misses a page's text or links. No `Accept: text/markdown` negotiation (that would need Worker code or
  Cloudflare's Markdown for Agents, a paid-plan zone setting).
- Analytics: Cloudflare Web Analytics, added by the klaska.net zone (no tag in the code).

## Deploys and previews (`.github/workflows/deploy.yml`)

- Push to `main` (or run the workflow by hand on `main`): production, site and www
  redirect. A manual run on
  any other branch fails and deploys nothing.
- Pull request into `main` or `dev` (optional, collects changes; a push to it deploys
  nothing): a Workers Preview `pr-<N>`, a new comment per deploy with the preview
  URL, this commit's URL, the run, a QR code and Lighthouse scores; older preview comments
  are collapsed. Jobs `visual` (screenshots vs production; `tests/visual-report.mjs` makes
  the diffs page) and `lighthouse`; job `comment` writes both results into the comment.
- Pull request closed: the preview is deleted and the comments collapsed.
- Also: `link-checker.yml` (lychee), `claude-code-review.yml` and `claude.yml`.

## Secrets

- `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`: created by
  `scripts/create-deploy-token.sh cfsite` (least privilege, one year).
- `CLAUDE_CODE_OAUTH_TOKEN`: for the Claude workflows (`/install-github-app` in Claude Code).

## Local

```sh
npm ci
npx wrangler dev                                   # http://localhost:8787, with 404 + redirects
npm test                                           # Markdown versions complete, content signals agree
PREVIEW_URL=http://localhost:8787 npx playwright test   # visual test against production
```

## Licence

© 2026 Radim Klaška. Free for non-commercial use with credit, under
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (`LICENSE`).

- **Credit:** "Based on [cfsite](https://cfsite.klaska.net) by Radim Klaška, CC BY-NC 4.0", with
  both links. In a repository, the README is a good place. On a published site that reuses these
  pages or their style, put it where visitors can see it, such as the footer.
- **Commercial use** needs a separate, paid licence, for example for a company's website or for
  sites you make for customers. [Open an issue](https://github.com/radimklaska/cfsite/issues) to
  agree on it; the fee can be paid through
  [GitHub Sponsors](https://github.com/sponsors/radimklaska). A sponsorship alone is not a
  licence: it applies once Radim Klaška confirms it in writing.
- **Contributions:** you keep the copyright to your contribution. By opening a pull request you
  license it under CC BY-NC 4.0 and allow Radim Klaška to also license it to others under
  other terms, including paid ones.
