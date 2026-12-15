"""Public headlines for local matching only. Never used as LLM input or for push."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import html
import re
from urllib.parse import urlsplit
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

import httpx

FEEDS = {
    "ORF": "https://rss.orf.at/news.xml",
    "ORF Wien": "https://rss.orf.at/wien.xml",
    "tagesschau": "https://www.tagesschau.de/infoservices/alle-meldungen-100~rss2.xml",
    "BBC": "https://feeds.bbci.co.uk/news/world/rss.xml",
    "NPR": "https://feeds.npr.org/1001/rss.xml",
    "CBC": "https://www.cbc.ca/webfeed/rss/rss-world",
    "Import AI": "https://importai.substack.com/feed",
    "Interconnects": "https://www.interconnects.ai/feed",
    "One Useful Thing": "https://www.oneusefulthing.org/feed",
    "OpenAI": "https://openai.com/news/rss.xml",
    "Google DeepMind": "https://deepmind.google/blog/rss.xml",
    "Google Research": "https://research.google/blog/rss/",
    "Reuters": "https://news.google.com/rss/search?q=site%3Areuters.com%20when%3A2d&hl=en-US&gl=US&ceid=US%3Aen",
}
WEEKLY = {"Import AI", "Interconnects", "One Useful Thing"}
MAX_BYTES = 4_000_000


def _url(source, value):
    try:
        p = urlsplit(value.strip())
        host = {"ORF": "orf.at", "ORF Wien": "wien.orf.at"}.get(source, urlsplit(FEEDS[source]).netloc)
        hosts = {"BBC": {"www.bbc.com", "www.bbc.co.uk"}, "NPR": {"www.npr.org"}}
        if p.scheme != "https" or p.netloc not in hosts.get(source, {host}):
            return ""
        if source == "Reuters":
            if not re.fullmatch(r"/rss/articles/[A-Za-z0-9_-]+", p.path):
                return ""
        elif not p.path.strip("/"):
            return ""
        return f"https://{p.netloc}{p.path}"
    except (ValueError, KeyError, AttributeError):
        return ""


def _row(source, link, title, day, today, summary="", credit=""):
    link = _url(source, link)
    title = " ".join(title.split())[:260]
    lifetime = 14 if source in WEEKLY else 7
    if not link or not title or not 0 <= (today - day).days < lifetime:
        return None
    identity = title.casefold() if source == "Reuters" else link
    key = hashlib.sha256((source+":"+identity).encode()).hexdigest()[:20]
    row = dict(id="int-"+key, title=title, link=link, date=day.isoformat(),
                source=source, edition="", earlier=[])
    wire = re.search(r"\b(APA|dpa|Reuters|AFP|AP|Associated Press|Canadian Press)\b",
                     f"{credit} {title} {summary}")
    if wire:
        row["wire"] = "AP" if wire[1] == "Associated Press" else wire[1]
    # Only use a complete, short sentence supplied by the broadcaster.
    if source in {"ORF", "ORF Wien", "tagesschau", "BBC", "NPR", "CBC"} and isinstance(summary, str):
        clean = " ".join(re.sub(r"<[^>]*>", " ", html.unescape(summary[:2000])).split())
        sentence = re.split(r"(?<=[.!?]) (?=[A-ZÄÖÜ])", clean, 1)[0]
        if (35 <= len(sentence) <= 220 and sentence.endswith((".", "!", "?"))
                and "http" not in sentence and not sentence.endswith("...")
                and sentence.casefold().strip(".!?") != title.casefold().strip(".!?")):
            row["fact"] = sentence
    return row


def parse_feed(source, raw, today):
    if len(raw) > MAX_BYTES or b"<!DOCTYPE" in raw.upper():
        raise ValueError("Invalid feed")
    articles = []
    root = ElementTree.fromstring(raw)
    # ORF News uses RSS 1.0 with Dublin Core dates, the other feeds use RSS 2.0.
    rdf = source == "ORF"
    prefix = "{http://purl.org/rss/1.0/}" if rdf else ""
    for item in root.findall(prefix + "item" if rdf else "./channel/item")[:100]:
        if source == "Reuters":
            agency = item.find("source")
            if (agency is None or agency.text != "Reuters" or
                    agency.get("url") not in {"https://www.reuters.com", "https://reuters.com"}):
                continue
        try:
            if rdf:
                stamp = datetime.fromisoformat(item.findtext("{http://purl.org/dc/elements/1.1/}date") or "")
            else:
                stamp = parsedate_to_datetime(item.findtext("pubDate") or "")
            if stamp.tzinfo is None:
                continue
            day = stamp.astimezone(ZoneInfo("Europe/Vienna")).date()
        except (ValueError, TypeError, OverflowError):
            continue
        title = html.unescape(item.findtext(prefix + "title") or "").removesuffix(" - Reuters")
        row = _row(source, item.findtext(prefix + "link") or "", title, day, today,
                   item.findtext(prefix + "description") or "",
                   (item.findtext("author") or "") + " " +
                   (item.findtext("{http://purl.org/dc/elements/1.1/}creator") or ""))
        if row:
            articles.append(row)
    return articles


def collect(source, today):
    try:
        with httpx.stream("GET", FEEDS[source], timeout=6, follow_redirects=False,
                          headers={"User-Agent": "AufStand/2.1 (RSS reader)"}) as response:
            response.raise_for_status()
            raw = bytearray()
            for chunk in response.iter_bytes():
                raw.extend(chunk)
                if len(raw) > MAX_BYTES:
                    raise ValueError("Feed too large")
        return parse_feed(source, bytes(raw), today)
    except (httpx.HTTPError, ElementTree.ParseError, ValueError, LookupError) as exc:
        print(f"RSS {source}: {type(exc).__name__}")
        return []


def shortlist(rows, today):
    """Deduplicate and bound public output, revalidating cached records."""
    unique = {}
    counts = dict.fromkeys(FEEDS, 0)
    for a in rows:
        try:
            row = _row(a["source"], a["link"], a["title"], date.fromisoformat(a["date"]), today,
                       a.get("fact", ""), a.get("wire", ""))
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
        if row:
            unique.setdefault(row["id"], row)
    result = []
    for row in sorted(unique.values(), key=lambda r: r["date"], reverse=True):
        source = row["source"]
        if counts[source] >= (14 if source in {"Reuters", "ORF", "ORF Wien", "tagesschau"} else 5):
            continue
        counts[source] += 1
        result.append(row)
    return result


def refresh(state):
    """Each failed source retains recent links. Never block a Presse edition on RSS errors."""
    today = datetime.now(timezone.utc).astimezone(ZoneInfo("Europe/Vienna")).date()
    try:
        with ThreadPoolExecutor(max_workers=7) as workers:
            feeds = workers.map(lambda name: collect(name, today), FEEDS)
            fresh = [article for feed in feeds for article in feed]
        state["international"] = shortlist(fresh + state.get("international", []), today)
        print(f"International: {len(fresh)} Titel aus {len({a['source'] for a in fresh})} Quellen")
    except Exception as exc:
        print(f"Internationale Titel unverändert ({type(exc).__name__})")
