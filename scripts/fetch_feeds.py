#!/usr/bin/env python3
"""Collect the official feeds listed in sources.json into site/data/updates.json.

Standard library only, so the GitHub Actions job needs no installs and no credentials.
A feed that fails is reported in the output and skipped; the rest still publish.

Usage: python3 scripts/fetch_feeds.py [--sources sources.json] [--out site/data/updates.json] [--days 45]
"""
import argparse, concurrent.futures as cf, datetime as dt, email.utils, html, json, os, re, sys, time, urllib.error, urllib.request
import xml.etree.ElementTree as ET

UA = "matheenaiops-updates/1.0 (+https://updates.matheenaiops.com)"
ATOM = "{http://www.w3.org/2005/Atom}"
PER_SOURCE = 40          # default max items per source; override with "limit" in sources.json
RSS1 = "{http://purl.org/rss/1.0/}"
PRERELEASE = re.compile(r"(^|[^a-z])(rc|alpha|beta|pre|preview|nightly)[.\-]?\d*([^a-z]|$)|-rc\b", re.I)


def fetch(url, timeout=25, tries=2):
    """GET with one retry, so a single network blip doesn't drop a source for the day."""
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5"})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == tries - 1:
                raise
            time.sleep(3)


def safe_link(u):
    """Only http(s) links reach the page (no javascript:, data: or relative URLs)."""
    u = (u or "").strip()
    return u if re.match(r"^https?://", u, re.I) else ""


def text(s, limit=320):
    """HTML → plain text, collapsed and trimmed at a word boundary."""
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", s or "", flags=re.S | re.I)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= limit else s[:s.rfind(" ", 0, limit)].rstrip(",.;: ") + "…"


def when(s):
    if not s:
        return None
    s = s.strip()
    try:  # RFC 822 (RSS)
        d = email.utils.parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:  # ISO 8601 (Atom)
            d = dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return d.astimezone(dt.timezone.utc)


def parse(raw):
    root = ET.fromstring(raw)
    items = []
    if root.tag == ATOM + "feed":
        for e in root.findall(ATOM + "entry"):
            link = ""
            for l in e.findall(ATOM + "link"):
                if l.get("rel", "alternate") == "alternate":
                    link = l.get("href", ""); break
            summary = e.findtext(ATOM + "summary") or e.findtext(ATOM + "content") or ""
            items.append(dict(title=e.findtext(ATOM + "title") or "", link=link, summary=summary,
                              date=e.findtext(ATOM + "updated") or e.findtext(ATOM + "published")))
    elif root.tag.endswith("RDF"):  # RSS 1.0 / RDF: items live in the RSS 1.0 namespace, dates in Dublin Core
        DC = "{http://purl.org/dc/elements/1.1/}"
        for e in root.iter(RSS1 + "item"):
            items.append(dict(title=e.findtext(RSS1 + "title") or "", link=(e.findtext(RSS1 + "link") or "").strip(),
                              summary=e.findtext(RSS1 + "description") or "", date=e.findtext(DC + "date")))
    else:  # RSS 2.0
        for e in root.iter("item"):
            items.append(dict(title=e.findtext("title") or "", link=(e.findtext("link") or "").strip(),
                              summary=e.findtext("description") or "", date=e.findtext("pubDate")))
    return items


def collect(src, since):
    try:
        raw = fetch(src["url"])
        out = []
        for it in parse(raw):
            d = when(it["date"])
            link = safe_link(it["link"])
            if not d or d < since or not link:
                continue
            title = text(it["title"], 200)
            if src["kind"] == "release":  # "v3.2.1" → "Argo CD v3.2.1"
                product = re.sub(r"\s+releases?$", "", src["name"], flags=re.I)
                if not title.lower().startswith(product.lower()):
                    title = f"{product} {title}"
            out.append(dict(id=link, source=src["id"], topic=src["topic"], kind=src["kind"], title=title,
                            link=link, date=d.isoformat().replace("+00:00", "Z"),
                            summary=text(it["summary"]) if src.get("summary", True) else "",
                            prerelease=src["kind"] == "release" and bool(PRERELEASE.search(title))))
        out.sort(key=lambda x: x["date"], reverse=True)
        return src, out[:int(src.get("limit", PER_SOURCE))], None
    except Exception as e:  # noqa: BLE001 — one bad feed must not stop the others
        return src, [], f"{type(e).__name__}: {e}"[:200]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sources", default="sources.json")
    ap.add_argument("--out", default="site/data/updates.json")
    ap.add_argument("--days", type=int, default=45)
    a = ap.parse_args()
    cfg = json.load(open(a.sources))
    now = dt.datetime.now(dt.timezone.utc)
    since = now - dt.timedelta(days=a.days)
    items, status = [], []
    with cf.ThreadPoolExecutor(max_workers=8) as pool:
        for src, got, err in pool.map(lambda s: collect(s, since), cfg["sources"]):
            items += got
            status.append(dict(id=src["id"], name=src["name"], topic=src["topic"], kind=src["kind"], url=src["url"],
                                home=src.get("home") or src["url"], ok=err is None, count=len(got), error=err))
            print(f"{'OK ' if err is None else 'ERR'} {src['id']:28} {len(got):3} {err or ''}", file=sys.stderr)
    seen, unique = set(), []
    for it in sorted(items, key=lambda x: x["date"], reverse=True):
        if it["id"] not in seen:
            seen.add(it["id"]); unique.append(it)
    out = dict(generated_at=now.isoformat(timespec="seconds").replace("+00:00", "Z"), days=a.days,
               topics=cfg["topics"], sources=status, items=unique)
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    json.dump(out, open(a.out, "w"), ensure_ascii=False, separators=(",", ":"))
    ok = sum(s["ok"] for s in status)
    print(f"{len(unique)} items from {ok}/{len(status)} sources → {a.out}", file=sys.stderr)
    # Fail the job only if every source failed, so a partial outage still publishes.
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
