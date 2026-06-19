import feedparser
import requests
from flask import Flask, jsonify, render_template
from datetime import datetime, timezone
import html
import re

app = Flask(__name__)

BQ_FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

CATEGORY_PATTERNS = {
    "Feature": ["feature", "new", "launch", "added", "introduce", "support for"],
    "Fix": ["fix", "bug", "issue", "resolve", "correct", "patch"],
    "Breaking": ["breaking", "deprecated", "removed", "discontinue", "end of support"],
    "Announcement": ["announce", "preview", "generally available", "ga", "public preview"],
    "Security": ["security", "cve", "vulnerability"],
    "Performance": ["performance", "speed", "latency", "throughput", "faster"],
}


def detect_category(text: str) -> str:
    text_lower = text.lower()
    for category, keywords in CATEGORY_PATTERNS.items():
        if any(kw in text_lower for kw in keywords):
            return category
    return "Update"


def strip_html(text: str) -> str:
    """Strip HTML tags and return plain text, truncated."""
    clean = re.sub(r"<[^>]+>", " ", text)
    clean = html.unescape(clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def parse_date(entry) -> str:
    """Return an ISO 8601 date string from a feed entry."""
    if hasattr(entry, "published_parsed") and entry.published_parsed:
        dt = datetime(*entry.published_parsed[:6], tzinfo=timezone.utc)
        return dt.isoformat()
    if hasattr(entry, "updated_parsed") and entry.updated_parsed:
        dt = datetime(*entry.updated_parsed[:6], tzinfo=timezone.utc)
        return dt.isoformat()
    return datetime.now(timezone.utc).isoformat()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/releases")
def get_releases():
    try:
        resp = requests.get(BQ_FEED_URL, timeout=15)
        resp.raise_for_status()
        feed = feedparser.parse(resp.content)
    except requests.exceptions.RequestException as exc:
        return jsonify({"error": f"Network error: {str(exc)}"}), 502
    except Exception as exc:
        return jsonify({"error": f"Failed to parse feed: {str(exc)}"}), 500

    releases = []
    for entry in feed.entries:
        summary_html = getattr(entry, "summary", "") or getattr(entry, "description", "") or ""
        plain_summary = strip_html(summary_html)
        title = getattr(entry, "title", "Untitled Update")
        category = detect_category(f"{title} {plain_summary}")

        releases.append(
            {
                "id": getattr(entry, "id", entry.get("link", "")),
                "title": title,
                "summary_html": summary_html,
                "summary_plain": plain_summary[:300] + ("…" if len(plain_summary) > 300 else ""),
                "published": parse_date(entry),
                "link": getattr(entry, "link", ""),
                "category": category,
            }
        )

    return jsonify(
        {
            "releases": releases,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "total": len(releases),
        }
    )


if __name__ == "__main__":
    app.run(debug=True, port=5000)
