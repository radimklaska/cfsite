---
title: "cfsite: static sites on Cloudflare"
description: How Radim Klaška's static sites are hosted on Cloudflare Workers, with PR previews and checks. The site is built the way it describes.
url: https://cfsite.klaska.net/
---

# Static sites on Cloudflare

How the klaska.net sites are hosted, previewed and checked. This site is built exactly that way, so everything described here is running underneath this page.

It is also the starting point for a new site: a script copies [the repository](https://github.com/radimklaska/cfsite) under new names ([New site](/new-site/)), the whole setup comes with it, and [later changes](/new-site/#update) can be merged in.

## Principles

1. **Static files only.** An assets-only Cloudflare Worker serves a folder of files. No server code beyond a ten-line Worker that redirects www, and no build step unless the site needs a generator.
2. **One site, one hostname.** Each site lives on its own subdomain as a Worker custom domain, and its `www.` redirects there. Production exists nowhere else.
3. **Every change goes through a pull request** with a live preview, a comment with its links, a QR code for phones and Lighthouse scores.
4. **Production is the baseline.** Visual regression compares the preview with the live site, so there are no stored screenshots to maintain.
5. **Pinned, so it behaves the same next year.** Exact versions of every tool, a committed `package-lock.json` and a fixed compatibility date.
6. **Least privilege.** Each repository has its own Cloudflare token that can only deploy Workers, and it expires after a year.
7. **Nothing left behind.** Previews are deleted when the pull request closes, and outdated comments are collapsed.
8. **The documentation lives with the code.** README and CLAUDE.md in every repository; here, the site itself.

## Where each feature is in this repository

| Feature | File |
|---|---|
| [Assets-only Worker on a custom domain](/hosting/#worker) | [wrangler.jsonc](https://github.com/radimklaska/cfsite/blob/main/wrangler.jsonc) |
| [www redirect](/hosting/#www) | [www-redirect/](https://github.com/radimklaska/cfsite/blob/main/www-redirect/wrangler.jsonc) |
| [Custom 404 page](/hosting/#not-found) | [site/404.html](https://github.com/radimklaska/cfsite/blob/main/site/404.html) |
| [Redirects](/hosting/#redirects) | [site/_redirects](https://github.com/radimklaska/cfsite/blob/main/site/_redirects) |
| [Content signals (all uses allowed)](/hosting/#content-signals) | [site/robots.txt](https://github.com/radimklaska/cfsite/blob/main/site/robots.txt), [site/_headers](https://github.com/radimklaska/cfsite/blob/main/site/_headers) |
| [Markdown versions for agents](/hosting/#markdown) | [site/llms.txt](https://github.com/radimklaska/cfsite/blob/main/site/llms.txt), [site/*/index.md](https://github.com/radimklaska/cfsite/blob/main/site/hosting/index.md) |
| [Pinned tooling](/hosting/#pinned) | [package.json](https://github.com/radimklaska/cfsite/blob/main/package.json) |
| [Per-repository deploy token](/hosting/#deploy-token) | [scripts/create-deploy-token.sh](https://github.com/radimklaska/cfsite/blob/main/scripts/create-deploy-token.sh) |
| [Production deploy, manual deploy button](/hosting/#production) | [.github/workflows/deploy.yml](https://github.com/radimklaska/cfsite/blob/main/.github/workflows/deploy.yml) |
| [Previews, PR comment, QR code, cleanup](/pull-requests/) | [.github/workflows/deploy.yml](https://github.com/radimklaska/cfsite/blob/main/.github/workflows/deploy.yml) |
| [Visual regression](/checks/#visual), [Lighthouse](/checks/#lighthouse) | [.github/workflows/deploy.yml](https://github.com/radimklaska/cfsite/blob/main/.github/workflows/deploy.yml) |
| [Lighthouse job summary](/checks/#lighthouse) | [.github/lighthouse-summary.jq](https://github.com/radimklaska/cfsite/blob/main/.github/lighthouse-summary.jq) |
| [Screenshot comparison and diffs page](/checks/#visual) | [tests/visual.spec.mjs](https://github.com/radimklaska/cfsite/blob/main/tests/visual.spec.mjs), [tests/visual-report.mjs](https://github.com/radimklaska/cfsite/blob/main/tests/visual-report.mjs) |
| [Markdown completeness test](/checks/#markdown) | [tests/markdown.test.mjs](https://github.com/radimklaska/cfsite/blob/main/tests/markdown.test.mjs) |
| [Link checker](/checks/#links) | [.github/workflows/link-checker.yml](https://github.com/radimklaska/cfsite/blob/main/.github/workflows/link-checker.yml) |
| [Claude code review](/checks/#claude) | [.github/workflows/claude-code-review.yml](https://github.com/radimklaska/cfsite/blob/main/.github/workflows/claude-code-review.yml) |
| [New site from the template, later updates](/new-site/) | [scripts/template.mjs](https://github.com/radimklaska/cfsite/blob/main/scripts/template.mjs) |
| [Docs in the repository](/new-site/#docs) | [README.md](https://github.com/radimklaska/cfsite/blob/main/README.md), [CLAUDE.md](https://github.com/radimklaska/cfsite/blob/main/CLAUDE.md) |

Try it: [/new](/new) is a redirect to the New site page, and [a missing page](/no-such-page) shows the custom 404.
