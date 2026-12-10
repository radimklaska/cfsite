---
title: Hosting · cfsite
description: "An assets-only Cloudflare Worker on a custom domain: configuration, www redirect, 404 page, redirects, content signals, Markdown versions, analytics, pinned tooling and the deploy token."
url: https://cfsite.klaska.net/hosting/
---

# Hosting

One Cloudflare Worker per site, serving a folder of static files on the site's own hostname, and a tiny one that redirects www to it. Configured in [wrangler.jsonc](https://github.com/radimklaska/cfsite/blob/main/wrangler.jsonc).

## An assets-only Worker

The site's Worker has no script, only [static assets](https://developers.cloudflare.com/workers/static-assets/): every request is a free static-asset request, and there is no code to break or keep up to date.

- `assets.directory` is a dedicated folder, here `site/`, or the generator's output such as `_site/`. Not the repository root, so nothing but the site gets published.
- `html_handling: "auto-trailing-slash"` gives clean URLs: `hosting/index.html` is served as `/hosting/`.

## One address, nothing on workers.dev

`routes` with `custom_domain: true` attaches the Worker to its hostname, here `cfsite.klaska.net`. On the first deploy Cloudflare creates the DNS record and the certificate itself; HTTPS works within a minute or two, and plain HTTP redirects to it.

`workers_dev: false` keeps production off the shared `*.workers.dev` domain, so the site is served from one hostname only. `preview_urls: true` still allows the per-PR previews there, and Cloudflare marks those `noindex`.

## www redirects to the hostname

A site built from this template also answers on `www.` plus its hostname, here `www.cfsite.klaska.net`, with a 301 to the same path and query on the hostname. An assets-only Worker cannot do that: `_redirects` matches paths, not hostnames. A second, tiny Worker in `www-redirect/` ([index.js](https://github.com/radimklaska/cfsite/blob/main/www-redirect/index.js), [wrangler.jsonc](https://github.com/radimklaska/cfsite/blob/main/www-redirect/wrangler.jsonc)) does it instead, with its own custom domain. Only www requests run its code, so the site's Worker stays assets-only.

It drops the leading `www.` from whatever hostname it is called on, so a new site changes only the Worker name and the route in `www-redirect/wrangler.jsonc`. The production deploy deploys it right after the site, and Cloudflare creates its DNS record and certificate the same way, also for a two-level name like this one. The deploy token needs nothing more.

## Custom 404 page

`not_found_handling: "404-page"` serves the nearest `404.html` with status 404. A single-page app would use `"single-page-application"` instead. See [a missing page](/no-such-page).

## Redirects

Optional. A `_redirects` file in the site folder holds 301s for moved URLs: exact paths first, then splats such as `/old/* https://new.example/:splat 301`. Here it only demonstrates the feature: [/new](/new) goes to the New site page. Jekyll skips files starting with `_`, so a Jekyll site needs `include: ["_redirects"]` in `_config.yml`.

## Content signals: everything allowed

[Content signals](https://contentsignals.org/) say what crawlers and AI may do with the content: `search` (a search index and results with links), `ai-input` (answers grounded in the page, agents) and `ai-train` (training models). This site allows all three, in two places that say the same thing:

- [robots.txt](https://github.com/radimklaska/cfsite/blob/main/site/robots.txt): `Content-Signal: search=yes, ai-input=yes, ai-train=yes` in the `User-agent: *` group, below the policy text that defines the signals;
- a `Content-Signal` header with the same value on every response, set in [_headers](https://github.com/radimklaska/cfsite/blob/main/site/_headers), the static assets' headers file. Cloudflare does not apply that file to the 404 page, so that one goes without.

A site that wants to keep its content out of training changes `ai-train=yes` to `no` in both files. Cloudflare's [managed robots.txt](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/) is not used: it adds its own signals (`ai-train=no`) and blocks AI crawlers, which is the opposite of what is wanted here.

## Markdown versions for agents

Every page has a Markdown copy next to it, for AI agents and other tools that read text rather than HTML: [/hosting/index.md](/hosting/index.md) for this page. It holds the page's main content without the navigation and footer, and is served as `text/markdown; charset=utf-8` (Cloudflare leaves out the charset unless `_headers` sets it). Agents find it three ways:

- `<link rel="alternate" type="text/markdown" href="/hosting/index.md">` in the page's `<head>`;
- the same link as a `Link` header on the page's response, one rule per page in [_headers](https://github.com/radimklaska/cfsite/blob/main/site/_headers);
- [/llms.txt](/llms.txt), which lists every Markdown page with a line about each, as proposed on [llmstxt.org](https://llmstxt.org/).

The Markdown files are written by hand and committed with the pages, so there is still no build step. A test makes sure none of a page's text or links is missing from its Markdown ([Checks](/checks/#markdown)).

Not done here: answering `Accept: text/markdown` with Markdown on the page's own URL. An assets-only Worker serves one file per path, so that needs either Worker code on every request, or Cloudflare's [Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/), a zone setting that converts the HTML at the edge and keeps the site's own `Content-Signal` header. It needs a paid plan (Pro and up), and its documentation does not say whether it converts responses from a Worker, so it is untried here.

## Analytics

Cloudflare Web Analytics is switched on for the whole klaska.net zone with automatic setup: the analytics script is added to every HTML page a Cloudflare-served host returns. No tag in the code, no cookies, no consent banner.

## Pinned tooling

Exact versions in [package.json](https://github.com/radimklaska/cfsite/blob/main/package.json) (wrangler, Playwright, Lighthouse, qrcode), a committed `package-lock.json` that CI installs with `npm ci`, and a fixed `compatibility_date` in each Worker's configuration. Updates are deliberate pull requests, and their previews show what changed.

Updates take only releases that are **at least 7 days old**, so a broken or hijacked release has a week to be noticed and pulled before it gets here:

```
npm install --save-dev --save-exact \
  --before="$(date -u -d '-7 days' +%Y-%m-%dT%H:%M:%SZ)" wrangler@latest
```

## Its own deploy token

Each repository gets its own Cloudflare API token, stored as the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. It can do only what a deploy needs and expires after a year:

- on the zone: Zone Read, Workers Routes Write
- on the account: Workers Scripts Write, Account Settings Read

[scripts/create-deploy-token.sh](https://github.com/radimklaska/cfsite/blob/main/scripts/create-deploy-token.sh) creates it through the API, stores both secrets and verifies the token, without ever printing it. A leaked token from one repository cannot touch DNS or any other site's settings.

## Production deploys

A push to `main` runs `wrangler deploy`, then the same for the [www redirect](#www). The workflow can also be started by hand (Actions → Deploy to Cloudflare → Run workflow) to redeploy without a commit. Only one production deploy runs at a time.

Only the default branch deploys to production. The Run workflow button lets you pick any branch; a run started from another one fails at its first step and deploys nothing, so a mis-click cannot publish an unreviewed branch. Branches get previews through pull requests.
