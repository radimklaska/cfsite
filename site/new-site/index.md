---
title: New site · cfsite
description: "Start a new static site from this repository: the script that names it, the deploy token, the first deploy, checks and later updates."
url: https://cfsite.klaska.net/new-site/
---

# New site

This repository is the template: a new site starts as a copy of it and keeps everything described here.

## Start a new site

1. Create an empty repository on GitHub and clone it.
2. In a clone of [radimklaska/cfsite](https://github.com/radimklaska/cfsite), run `node scripts/template.mjs new ../<repo> --name <worker> --host <host> --zone <zone>`. [The script](https://github.com/radimklaska/cfsite/blob/main/scripts/template.mjs) copies everything and replaces the Worker names, the hostnames and the zone. Without `--zone` the hostname is the zone. It also writes `template.json`, which later [updates](#update) need.
3. Replace what is the site's own: `site/`, `README.md` and `CLAUDE.md`. Links the checker should skip go into a `.lycheeignore` file. A site with a generator also needs the build step, `SITE_DIR` and the paths in *Check the site* in `.github/workflows/deploy.yml`.
4. `npm ci`, then `npm test`.
5. Check locally: `npx wrangler dev` serves the folder with the 404 page and the redirects, as production will.
6. Create the deploy token: `scripts/create-deploy-token.sh <repo>` (see [Hosting](/hosting/#deploy-token)).
7. Make sure the hostname and its `www.` have **no DNS record**. Do not create one: the first deploy does ([why](/gotchas/#dns)).
8. Push the first commit to `main`. The deploy attaches both hostnames, and Cloudflare creates the DNS records and the certificates.
9. Verify: `curl -sI https://<host>/` answers 200 from `server: cloudflare`, `http://` redirects to https, a missing path returns the 404 page, `https://www.<host>/` answers 301 to `https://<host>/`, and the analytics script is there: `curl -s -H 'Accept: text/html' https://<host>/ | grep -c cloudflareinsights`.
10. From now on, changes go through pull requests. Set up the Claude review secret ([Checks](/checks/#claude)), and, if the branch should only take pull requests, a ruleset on `main`.

## Get later changes of the template

Each site lives on its own, and changes made here reach it as a pull request. In the site's repository, on a new branch:

```
node scripts/template.mjs update
```

It reads from `template.json` which commit of the template the site has, and merges what changed since then into the site's files. What the site changed for itself stays, and `site/`, `README.md` and `CLAUDE.md` are never touched. When both changed the same lines, the file gets conflict markers and the script lists it; `npm test`, and so the deploy, fails until they are gone. Commit the result and open a pull request: its preview and the [visual comparison](/checks/#visual) show whether the site still looks the same.

A change to the pages themselves, such as a new header or tag, is not part of this. The site's author or its generator adds that.

## Docs in the repository

Every site's `README.md` and `CLAUDE.md` say where it is hosted, how deploys and previews work, which secrets it needs, and the DNS caveat. CLAUDE.md is what an AI assistant reads first, so the rules that matter (changes only through pull requests, versions stay pinned, never create the DNS record by hand) go there.

## Licence

Free for non-commercial use with credit, under [CC BY-NC 4.0](https://github.com/radimklaska/cfsite/blob/main/LICENSE). Commercial use, for example a company's website or sites you make for customers, needs a separate, paid licence: [open an issue](https://github.com/radimklaska/cfsite/issues) to agree on it. The fee can be paid through [GitHub Sponsors](https://github.com/sponsors/radimklaska). How to give credit is in the [README](https://github.com/radimklaska/cfsite/blob/main/README.md).

## Variants, not used here

- **A generator** (Jekyll, Hugo, …): build it in the deploy job and point `assets.directory` and `SITE_DIR` at its output.
- **Path filters** on the deploy workflow, so only changes to the site deploy. Useful when a repository is mostly something else.
