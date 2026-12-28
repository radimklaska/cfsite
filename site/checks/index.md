---
title: Checks · cfsite
description: Visual regression against production, Lighthouse scores, a link checker, a Markdown completeness test and Claude code review on every pull request.
url: https://cfsite.klaska.net/checks/
---

# Checks

What runs on every pull request besides the preview, and what to do when one of them goes red.

## Visual regression

The `visual` job opens every page on the preview and on production in Playwright, takes full-page screenshots at a fixed viewport and compares them with pixelmatch ([tests/visual.spec.mjs](https://github.com/radimklaska/cfsite/blob/main/tests/visual.spec.mjs)). There are no stored baseline images: production is the baseline.

A page fails on either of two limits: more than 0.2 % of its pixels differ (broad changes such as layout or colours), or more than 10 pixels differ within any 16×16 square (pixelmatch's `windowSize`). The second one catches compact changes that are a tiny share of a long page: one changed character is enough. Identical renders score 0, since both sides are rendered by the same browser in the same run.

- A pull request that changes how a page looks fails it **on purpose**. The preview comment says which pages differ and by how much, and links a single page that shows the preview, production and the difference side by side ([tests/visual-report.mjs](https://github.com/radimklaska/cfsite/blob/main/tests/visual-report.mjs)). It is uploaded unzipped, so it opens straight in the browser. If the change is what you wanted, merge anyway.
- The job summary lists every page with its share of differing pixels and the change in page height.
- Every `index.html` under `site/` is compared, plus a missing page for the 404.
- Parts that differ on every load (dates, live data) are masked by selector rather than by raising the tolerance. For pages that render live API data, fetch each response once and replay it to both sides, and freeze the clock.

Variant, not used here: on a site where pull requests are mostly content edits, run the comparison only when the toolchain changes (templates, styles, dependencies), since content edits change pages on purpose.

## Lighthouse

The `lighthouse` job runs Lighthouse on the preview's home page and writes the scores into that deploy's preview comment, with two links:

- the job summary on GitHub, with the scores, the main speed metrics and every audit below 90, per category ([lighthouse-summary.jq](https://github.com/radimklaska/cfsite/blob/main/.github/lighthouse-summary.jq));
- the full HTML report, uploaded as a single unzipped file, so it opens in the browser.

Details that make the numbers usable:

- Mobile, Lighthouse's default. Three runs; the run with the median performance score is reported, because a single run's performance score can swing by 50 points on a CI runner.
- The `is-crawlable` audit is skipped: previews are `noindex` on purpose, and it would cost a third of the SEO score on every pull request.
- Informational only: no thresholds, it never blocks a merge. Compare pull requests with each other; CI runners score performance lower than a laptop.

## Link checker

[link-checker.yml](https://github.com/radimklaska/cfsite/blob/main/.github/workflows/link-checker.yml) runs [lychee](https://lychee.cli.rs/) over the published folder on pull requests, every Monday and by hand. Links that cannot work by design (this site links to a missing page on purpose) and sites that block CI runners are excluded, each with a comment saying why. Links to private repositories always fail: they look like 404s from outside. Links to this repository's own files are checked against the pull request's files (`--remap`), so a new file can be linked in the same pull request. The site's own absolute URLs, such as the `url:` line of each [Markdown version](/hosting/#markdown), are checked against `site/` the same way, so a new page passes before it is deployed.

## Markdown versions

[tests/markdown.test.mjs](https://github.com/radimklaska/cfsite/blob/main/tests/markdown.test.mjs) makes sure the hand-written [Markdown versions](/hosting/#markdown) keep up with the pages. It runs in the deploy job before anything is uploaded, so an incomplete Markdown page stops both the preview and the production deploy. Locally: `npm test`.

- Every page (each `index.html` under `site/`, found on disk, so a new page cannot be forgotten) has an `index.md`, linked from its `<head>`, from a `Link` rule in `_headers` and from `llms.txt`.
- The Markdown holds all of the page's `<main>`: the same headings at the same levels, every paragraph, list item, table cell and code block in the same order, and every link target. Emphasis, code marks and line wrapping do not count. The navigation, footer and forms are left out on purpose, and extra text is allowed.
- `robots.txt` and the `Content-Signal` header in `_headers` say the same.

No dependencies: Node's own test runner, and the pages are simple enough to read with regular expressions.

## Claude code review

`claude-code-review.yml` reviews every pull request automatically, and `claude.yml` answers `@claude` mentions in issues and pull requests. Both need the secret `CLAUDE_CODE_OAUTH_TOKEN`, set up with `/install-github-app` in Claude Code.
