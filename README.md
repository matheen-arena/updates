# updates

**Cloud updates**, served at **https://updates.matheenaiops.com**: news, releases and blog posts for **AWS, Kubernetes, Argo CD, Grafana and Terraform** on one page, refreshed every hour from 1 PM to 1 AM IST.

## How it works

```
sources.json ──► scripts/fetch_feeds.py ──► site/data/updates.json ──► GitHub Pages
 (official feeds)     (hourly, in GitHub Actions)       (built, not committed)
```

- `.github/workflows/update.yml` runs **every hour from 1:00 PM to 1:00 AM IST** (cron `30 7-19 * * *`, in UTC; GitHub can start scheduled runs a few minutes late), on every push to `main`, and on demand (**Actions → Daily updates → Run workflow**).
- It reads the official RSS/Atom feeds in `sources.json`, keeps the last 45 days, and deploys `site/` to GitHub Pages.
- Each feed is retried once; a feed that still fails is skipped for that day and shown with a red ▲ under *Sources*. Everything else still publishes.
- Only `http(s)` links are kept, so a feed can't inject other link types into the page.

## Credentials

**None are needed or stored.** Every source is a public feed, and the deploy uses the short-lived `GITHUB_TOKEN` that GitHub Actions creates for each run. If you ever add a source that needs an API key, save it under **Settings → Secrets and variables → Actions → New repository secret** and pass it to the script in the workflow as `${{ secrets.YOUR_SECRET }}`. Never put a key in this repo.

## Sources

| Topic | Sources |
| --- | --- |
| AWS | What's New, AWS News Blog, AWS Containers Blog |
| Kubernetes | Kubernetes Blog, kubernetes/kubernetes releases |
| Argo CD | argoproj/argo-cd releases, Argo Project blog |
| Grafana | Grafana Labs blog, releases of Grafana, Loki, Mimir, Tempo and Alloy |
| Terraform | hashicorp/terraform releases, AWS provider releases, HashiCorp blog |

To add one, append an entry to `sources` in `sources.json` (`topic` = an existing topic id, `kind` = `news`, `release` or `blog`, `home` = the web page the sidebar links to, optional `limit` = max items kept, default 40; AWS What's New uses 150 because it posts dozens a day). To add a topic, add it to `topics` with a logo in `site/logos/`.

## The page

- Topic menu with counts, **News / Releases / Blogs** filter, search (press `/`).
- Grouped by day; a red **New** badge marks items published since your previous visit (it stays put while you browse and reload), and *Only new since my last visit* hides the rest.
- Only stable releases are shown; pre-releases (rc, beta, alpha) are skipped.
- Links: `?topic=grafana` opens one topic, `?q=eks` pre-fills the search.

## One-time setup

1. **Settings → Pages → Build and deployment → Source: _GitHub Actions_.**
2. **Settings → Pages → Custom domain:** `updates.matheenaiops.com`, Save. (With GitHub Actions deploys the domain is stored here, not in a CNAME file.)
3. **Cloudflare DNS:** add a `CNAME` record, name `updates`, target `matheen-arena.github.io`, **DNS only** (grey cloud).
4. **Actions → Daily updates → Run workflow** for the first build.
5. Back in **Settings → Pages**, tick **Enforce HTTPS** once the certificate is ready.

## Run locally

```bash
python3 scripts/fetch_feeds.py          # writes site/data/updates.json
cd site && python3 -m http.server 8000  # open http://localhost:8000
```
