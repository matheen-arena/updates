# updates

**Cloud updates**, served at **https://updates.matheenaiops.com**: news, releases and blog posts for **AWS, Kubernetes, Argo CD, Grafana, Terraform** and cybersecurity news from **The Hacker News** on one page, refreshed every hour from 11 AM to 1 AM IST.

No server, no database, no credentials: a scheduled GitHub Actions workflow reads public feeds, builds a JSON file and publishes the static page to GitHub Pages.

---

## How it works

```
sources.json ──► scripts/fetch_feeds.py ──► site/data/updates.json ──► GitHub Pages
 (which feeds)      (runs in GitHub Actions)     (built each run, not committed)
```

| File | What it is |
| --- | --- |
| `sources.json` | The **only file you normally edit**: the topics (sidebar) and the feeds to read |
| `scripts/fetch_feeds.py` | Downloads every feed, keeps the last 45 days, removes duplicates, writes `site/data/updates.json` |
| `site/index.html`, `site/app.js`, `site/styles.css` | The page: reads `data/updates.json` in the visitor's browser and renders it |
| `site/logos/` | One logo per topic |
| `.github/workflows/update.yml` | The schedule, the build and the deploy |

What a run does:

1. Reads every feed in `sources.json` (in parallel). Each feed is retried once.
2. Keeps items from the last 45 days, newest first, at most `limit` per feed (default 40).
3. Keeps only `http(s)` links, so a feed can't inject other link types into the page.
4. Writes `site/data/updates.json` and deploys `site/` to GitHub Pages.
5. A feed that still fails is skipped for that run and shown with a red ▲ under *Sources*; everything else still publishes. The run fails only if **every** feed fails.

---

## Schedule

The workflow (`.github/workflows/update.yml`, named **Daily updates** in the Actions tab) runs:

| Trigger | When (IST) | Cron (UTC) |
| --- | --- | --- |
| **Main** | every hour, **11:11 AM → 1:11 AM** (15 runs a day) | `41 5-19 * * *` |
| **Backup** | 30 minutes after each main run, 11:41 AM → 12:41 AM | `11 6-19 * * *` |
| Push to `main` | whenever you change something in the repo | — |
| Manual | **Actions → Daily updates → Run workflow** | — |

**Why a backup?** GitHub does not guarantee scheduled runs: when its servers are busy it delays them or drops them entirely, most often around the top and the half of the hour. So the main run uses an off-peak minute (`:41` UTC), and the backup run checks the workflow's history first: if a run succeeded in the last 45 minutes it does nothing (it finishes in seconds and its build/deploy jobs show as *skipped*), otherwise it builds. The page stays fresh even when GitHub drops a main run.

**Changing the times.** Cron is in **UTC**; IST = UTC + 5:30. To run at minute `MM` IST, use minute `MM − 30` UTC (add 60 and subtract an hour if negative). Example: every hour 9 AM–11 PM IST at :11 → `41 3-17 * * *`. If you change the main cron, also change the same string in the `gate` step (`[ "$CRON" = "41 5-19 * * *" ]`) so it keeps being recognised as the main run. Avoid minutes `0` and `30` UTC.

**Checking it.** **Actions → Daily updates** lists every run with its trigger (*schedule*, *push*, *workflow_dispatch*). Open a run → **build** → **Collect feeds** to see `N items from X/Y sources` and any feed errors. Scheduled workflows also stop if a public repo has no activity for 60 days; GitHub emails a warning first, and any commit or a manual run re-enables them.

---

## Sources

| Topic | Sources |
| --- | --- |
| AWS | What's New, AWS News Blog, AWS Containers Blog |
| Kubernetes | Kubernetes Blog, kubernetes/kubernetes releases |
| Argo CD | argoproj/argo-cd releases, Argo Project blog |
| Grafana | Grafana Labs blog, releases of Grafana, Loki, Mimir, Tempo and Alloy |
| Terraform | hashicorp/terraform releases, AWS provider releases, HashiCorp blog |
| The Hacker News | Cybersecurity news from thehackernews.com (its official feed, `feeds.feedburner.com/TheHackersNews`) |

### `sources.json` format

```json
{
  "topics": [
    { "id": "thehackernews", "name": "The Hacker News", "logo": "logos/thehackernews.svg" }
  ],
  "sources": [
    {
      "id": "thehackernews",
      "topic": "thehackernews",
      "kind": "news",
      "name": "The Hacker News",
      "url": "https://feeds.feedburner.com/TheHackersNews",
      "home": "https://thehackernews.com/"
    }
  ]
}
```

**Topic fields**

| Field | Meaning |
| --- | --- |
| `id` | Short unique id, lower case (used in links like `?topic=thehackernews`) |
| `name` | Shown in the sidebar and on each item |
| `logo` | Image in `site/logos/` (SVG or PNG, square). The Hacker News currently uses a neutral shield icon (`site/logos/thehackernews.svg`); replace that file with the official logo to change it |

**Source fields**

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Short unique id |
| `topic` | yes | The `id` of a topic above |
| `kind` | yes | `news`, `release` or `blog` (drives the **News / Releases / Blogs** filter and the badge) |
| `name` | yes | Shown under *Sources* and on each item. For releases, the product name is put in front of version-only titles ("v3.2.1" → "Argo CD v3.2.1") |
| `url` | yes | The RSS or Atom feed (RSS 2.0, RSS 1.0 / RDF and Atom are supported) |
| `home` | recommended | The normal web page the sidebar links to (instead of the raw feed) |
| `limit` | no | Max items kept from this feed (default 40). AWS What's New uses 150 because it posts dozens a day |
| `summary` | no | `false` hides the feed's description (useful for feeds whose description is just a link such as "Comments") |

### Add a feed

1. Find the official feed URL (often `/feed`, `/rss`, `/atom.xml`, or `https://github.com/<owner>/<repo>/releases.atom` for GitHub releases).
2. Add an entry to `sources` with an existing `topic`.
3. Commit to `main`. The push triggers a run; check **Actions** for `N items from X/Y sources`.

### Add a topic

1. Add the logo to `site/logos/` (e.g. `site/logos/docker.svg`).
2. Add `{ "id": "docker", "name": "Docker", "logo": "logos/docker.svg" }` to `topics`.
3. Add at least one source with `"topic": "docker"`. Commit.

### Change or remove

- **Rename** a topic or source: change its `name`.
- **Remove** a feed: delete its entry from `sources`. **Remove** a topic: delete it from `topics` and delete its sources.
- **Keep more or fewer days:** change `--days 45` in the workflow's *Collect feeds* step.
- Mind the JSON: commas between entries, none after the last one. GitHub's editor highlights mistakes; a broken file makes the run fail without touching the live page.

---

## The page

- Topic menu with counts, **News / Releases / Blogs** filter, search (press `/`).
- Grouped by day; a red **New** badge marks items published since your previous visit (it stays put while you browse and reload).
- Only stable releases are shown; pre-releases (rc, beta, alpha, preview, nightly) are skipped.
- Links: `?topic=grafana` opens one topic, `?q=eks` pre-fills the search.
- Header text, colours and layout live in `site/index.html` and `site/styles.css`.

## Credentials

**None are needed or stored.** Every source is a public feed, and the deploy uses the short-lived `GITHUB_TOKEN` that GitHub Actions creates for each run (the backup check uses it read-only to look at the workflow's run history). If you ever add a source that needs an API key, save it under **Settings → Secrets and variables → Actions → New repository secret** and pass it to the script in the workflow as `${{ secrets.YOUR_SECRET }}`. Never put a key in this repo.

## One-time setup (already done)

1. **Settings → Pages → Build and deployment → Source: _GitHub Actions_.**
2. **Settings → Pages → Custom domain:** `updates.matheenaiops.com`, Save. (With GitHub Actions deploys the domain is stored here, not in a CNAME file.)
3. **Cloudflare DNS:** a `CNAME` record, name `updates`, target `matheen-arena.github.io`, **DNS only** (grey cloud).
4. **Actions → Daily updates → Run workflow** for the first build.
5. **Settings → Pages → Enforce HTTPS** once the certificate is ready.

## Run locally

```bash
python3 scripts/fetch_feeds.py          # writes site/data/updates.json
cd site && python3 -m http.server 8000  # open http://localhost:8000
```

Python 3 only; no packages to install.
