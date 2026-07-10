#!/usr/bin/env python3
"""
Build the static data file for the IDE Zotero Data Story.

Pulls all items and collections from the Zotero group library, filters out
notes and attachments, resolves each item's pillar (via collection mapping),
shape/radius (via item type), place and coordinates (gazetteer, then
Wikidata SPARQL), and pre-computes co-authorship links. Writes the result to
data/items.json, which the client (src/data.js) fetches at runtime instead
of calling the Zotero API.

Usage:
    ZOTERO_API_KEY=xxx python scripts/build.py

Requires the ZOTERO_API_KEY environment variable (the group library is
private). Geo lookups are cached in scripts/.geo-cache.json across runs.
"""

import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

GROUP_ID = "4712864"
BASE_URL = f"https://api.zotero.org/groups/{GROUP_ID}"
OUTPUT_FILE = Path("data/items.json")
GEO_CACHE_FILE = Path("scripts/.geo-cache.json")
WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"

# Gazetteer of recurring IDE locations (same table previously in src/data.js).
GEO_COORDS = {
    "Wien": [16.37, 48.21],
    "Vienna": [16.37, 48.21],
    "Köln": [6.96, 50.94],
    "Cologne": [6.96, 50.94],
    "Berlin": [13.41, 52.52],
    "Chemnitz": [12.92, 50.83],
    "Norderstedt": [10.01, 53.70],
    "Wiesbaden": [8.24, 50.08],
    "Graz": [15.44, 47.07],
    "Wuppertal": [7.18, 51.26],
    "München": [11.58, 48.14],
    "Munich": [11.58, 48.14],
    "Boston": [-71.06, 42.36],
    "Hamburg": [9.99, 53.55],
    "Paderborn": [8.75, 51.72],
    "Rostock": [12.10, 54.09],
    "Bamberg": [10.89, 49.89],
    "Lüneburg": [10.41, 53.25],
    "Frankfurt": [8.68, 50.11],
    "Heidelberg": [8.69, 49.40],
    "Trier": [6.64, 49.75],
    "Zürich": [8.54, 47.38],
    "Bern": [7.45, 46.95],
    "Innsbruck": [11.39, 47.26],
    "Salzburg": [13.05, 47.80],
    "Passau": [13.43, 48.57],
    "Würzburg": [9.93, 49.79],
    "Leipzig": [12.37, 51.34],
    "Dresden": [13.74, 51.05],
    "Darmstadt": [8.65, 49.87],
    "Mainz": [8.27, 50.00],
    "Bonn": [7.10, 50.73],
    "Düsseldorf": [6.77, 51.23],
    "Essen": [7.01, 51.46],
}

# Top-level collection key -> pillar. Subcollections inherit their parent's
# pillar; an item with no matching collection falls back to Varia.
COLLECTION_MAP = {
    "ABQVUZ7X": {"name": "Schools", "pillar": "Schools"},
    "96BBH58W": {"name": "RIDE", "pillar": "RIDE"},
    "8JIZ6LQD": {"name": "SIDE", "pillar": "SIDE"},
    "WWEZKUJX": {"name": "Events", "pillar": "Events"},
    "8FRU4J6S": {"name": "Varia", "pillar": "Varia"},
    "4DIAPN26": {"name": "Dhd25", "pillar": "Varia"},
}

PILLAR_COLORS = {
    "Schools": "#b8860b",
    "RIDE": "#2a7a6f",
    "SIDE": "#a0522d",
    "Events": "#5b7a8a",
    "Varia": "#8d8d8d",
}

TYPE_RADIUS = {
    "book": 10,
    "journalArticle": 8,
    "conferencePaper": 7,
    "bookSection": 7,
    "presentation": 6,
    "document": 6,
    "blogPost": 5,
    "webpage": 5,
}

# 'square' = monographs, 'circle' = articles, 'triangle' = presentations/documents,
# 'diamond' = short/web forms.
TYPE_SHAPE = {
    "book": "square",
    "journalArticle": "circle",
    "conferencePaper": "circle",
    "bookSection": "circle",
    "presentation": "triangle",
    "document": "triangle",
    "blogPost": "diamond",
    "webpage": "diamond",
}


def get_api_key():
    key = os.environ.get("ZOTERO_API_KEY")
    if not key:
        sys.exit(
            "ZOTERO_API_KEY is not set. The group library is private; "
            "export a working Zotero API key before running this script, e.g.\n"
            "  ZOTERO_API_KEY=xxx python scripts/build.py"
        )
    return key


def zotero_get(path, api_key, params=None):
    params = dict(params or {})
    params["key"] = api_key
    resp = requests.get(
        f"{BASE_URL}{path}",
        params=params,
        headers={"Zotero-API-Version": "3"},
        timeout=30,
    )
    if not resp.ok:
        sys.exit(f"Zotero API error: {resp.status_code} {resp.text[:200]}")
    return resp


def fetch_all_items(api_key):
    """Fetch every item in the group library, paginated."""
    items = []
    start = 0
    limit = 100
    while True:
        resp = zotero_get("/items", api_key, {"limit": limit, "start": start})
        total = int(resp.headers.get("Total-Results", "0"))
        batch = resp.json()
        items.extend(batch)
        start += limit
        if start >= total or not batch:
            break
        time.sleep(0.2)
    return items


def fetch_all_collections(api_key):
    """Fetch every collection in the group library, paginated."""
    collections = []
    start = 0
    limit = 100
    while True:
        resp = zotero_get("/collections", api_key, {"limit": limit, "start": start})
        total = int(resp.headers.get("Total-Results", "0"))
        batch = resp.json()
        collections.extend(batch)
        start += limit
        if start >= total or not batch:
            break
        time.sleep(0.2)
    return collections


def build_pillar_map(collections):
    """Map every collection key (top-level and subcollection) to a pillar."""
    sub_to_pillar = {}
    for col in collections:
        parent_key = col["data"].get("parentCollection")
        if parent_key and parent_key in COLLECTION_MAP:
            sub_to_pillar[col["key"]] = COLLECTION_MAP[parent_key]["pillar"]
        if col["key"] in COLLECTION_MAP:
            sub_to_pillar[col["key"]] = COLLECTION_MAP[col["key"]]["pillar"]
    return sub_to_pillar


def resolve_pillar(collections_of_item, sub_to_pillar):
    for col_key in collections_of_item:
        if col_key in sub_to_pillar:
            return sub_to_pillar[col_key]
    return "Varia"


def parse_zotero_date(date_str):
    """Parse a Zotero date string into an ISO date and a year, best-effort."""
    if not date_str:
        return None, None
    if re.fullmatch(r"\d{4}", date_str):
        year = int(date_str)
        return f"{year:04d}-01-01", year
    m = re.fullmatch(r"(\d{4})-(\d{2})", date_str)
    if m:
        year, month = int(m.group(1)), int(m.group(2))
        return f"{year:04d}-{month:02d}-01", year
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", date_str)
    if m:
        year = int(m.group(1))
        return date_str, year
    # Fall back to whatever Python's date parser recognizes; otherwise give up.
    try:
        dt = datetime.fromisoformat(date_str[:10])
        return dt.date().isoformat(), dt.year
    except ValueError:
        return None, None


def get_creator_name(creator):
    if creator.get("name"):
        return creator["name"]
    return " ".join(filter(None, [creator.get("firstName"), creator.get("lastName")]))


# ─── Place extraction (ported from the former scripts/geocode.py) ─────────


def extract_place(data):
    """Try to extract a raw place name from various Zotero fields."""
    place = (data.get("place") or "").strip()
    if place:
        return place

    short = data.get("shortTitle", "")
    m = re.search(r"(?:School\d+-\d+-?)(\w+)$", short)
    if m:
        return m.group(1)

    conf = (data.get("conferenceName") or "").strip()
    if conf:
        parts = re.split(r"[,;]\s*", conf)
        if len(parts) > 1:
            candidate = parts[-1].strip()
            if len(candidate) > 2 and candidate[0].isupper():
                return candidate

    publisher = (data.get("publisher") or "").strip()
    if publisher and ":" in publisher:
        candidate = publisher.split(":")[0].strip()
        if len(candidate) > 2 and candidate[0].isupper():
            return candidate

    extra = data.get("extra", "")
    m = re.search(r"(?:Place|Location|Ort):\s*(.+)", extra, re.IGNORECASE)
    if m:
        return m.group(1).strip()

    return None


def normalize_place(place):
    if not place:
        return None
    place = re.sub(r"\s*\(.*?\)\s*", "", place)
    place = re.sub(r"\s*\[.*?\]\s*", "", place)
    place = place.strip(" .,;:-")
    for sep in ["/", "&", " und ", " and ", " u. "]:
        if sep in place:
            place = place.split(sep)[0].strip()
    if "," in place:
        place = place.split(",")[0].strip()
    return place if len(place) > 1 else None


def gazetteer_lookup(place):
    """Exact, then split-on-separator, then substring match against GEO_COORDS."""
    if place in GEO_COORDS:
        return GEO_COORDS[place]
    parts = re.split(r"[,;/&]+", place)
    for part in (p.strip() for p in parts):
        if part in GEO_COORDS:
            return GEO_COORDS[part]
    for key, coords in GEO_COORDS.items():
        if key.lower() in place.lower():
            return coords
    return None


def sparql_query(query):
    try:
        resp = requests.get(
            WIKIDATA_SPARQL,
            params={"query": query, "format": "json"},
            headers={
                "User-Agent": "IDE-Zotero-Vis-Build/1.0",
                "Accept": "application/sparql-results+json",
            },
            timeout=10,
        )
        resp.raise_for_status()
        results = resp.json().get("results", {}).get("bindings", [])
        if not results:
            return None
        coord_str = results[0]["coord"]["value"]
        m = re.search(r"Point\(([^ ]+) ([^ ]+)\)", coord_str)
        if m:
            return [float(m.group(1)), float(m.group(2))]
    except requests.RequestException as e:
        print(f"  SPARQL error for query: {e}")
    return None


def geocode_wikidata(place_name):
    query = (
        'SELECT ?place ?placeLabel ?coord WHERE { '
        f'?place rdfs:label "{place_name}"@de . '
        "?place wdt:P625 ?coord . "
        'SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". } '
        "} LIMIT 1"
    )
    coords = sparql_query(query)
    if coords:
        return coords
    query_en = (
        'SELECT ?place ?placeLabel ?coord WHERE { '
        f'?place rdfs:label "{place_name}"@en . '
        "?place wdt:P625 ?coord . "
        'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,de". } '
        "} LIMIT 1"
    )
    return sparql_query(query_en)


def resolve_coords(place, geo_cache):
    """Gazetteer first, then Wikidata SPARQL with a persistent on-disk cache."""
    if not place:
        return None
    coords = gazetteer_lookup(place)
    if coords:
        return coords
    if place in geo_cache:
        return geo_cache[place]
    coords = geocode_wikidata(place)
    geo_cache[place] = coords
    if coords:
        print(f"  Wikidata: {place} -> [{coords[0]:.2f}, {coords[1]:.2f}]")
    time.sleep(0.5)  # be nice to the Wikidata endpoint
    return coords


def build_coauthorship_links(items):
    """One link per pair of creators who share an item, excluding 'IDE'."""
    links = []
    seen = set()
    for item in items:
        creators = [c for c in item["creators"] if c != "IDE"]
        for i in range(len(creators)):
            for j in range(i + 1, len(creators)):
                key = "|||".join(sorted([creators[i], creators[j]]))
                if key not in seen:
                    seen.add(key)
                    links.append({"source": creators[i], "target": creators[j]})
    return links


def main():
    api_key = get_api_key()

    print("Fetching Zotero items and collections...")
    raw_items = fetch_all_items(api_key)
    collections = fetch_all_collections(api_key)
    sub_to_pillar = build_pillar_map(collections)

    filtered = [
        item for item in raw_items
        if item["data"].get("itemType") not in ("note", "attachment")
    ]
    print(f"  {len(raw_items)} raw items, {len(filtered)} after filtering notes/attachments")

    geo_cache = {}
    if GEO_CACHE_FILE.exists():
        geo_cache = json.loads(GEO_CACHE_FILE.read_text(encoding="utf-8"))

    enriched = []
    resolved_places = 0
    for item in filtered:
        data = item["data"]
        item_type = data.get("itemType")
        date_iso, year = parse_zotero_date(data.get("date"))

        raw_place = extract_place(data)
        place = normalize_place(raw_place)
        coords = resolve_coords(place, geo_cache)
        if coords:
            resolved_places += 1

        collections_of_item = data.get("collections") or []
        pillar = resolve_pillar(collections_of_item, sub_to_pillar)

        enriched.append({
            "id": item["key"],
            "title": data.get("title") or "(Untitled)",
            "type": item_type,
            "shape": TYPE_SHAPE.get(item_type, "circle"),
            "date": date_iso,
            "dateStr": data.get("date") or "",
            "year": year,
            "place": place,
            "coords": coords,
            "pillar": pillar,
            "color": PILLAR_COLORS.get(pillar, PILLAR_COLORS["Varia"]),
            "radius": TYPE_RADIUS.get(item_type, 5),
            "creators": [get_creator_name(c) for c in data.get("creators") or []],
            "url": data.get("url") or None,
            "abstract": data.get("abstractNote") or None,
            "collections": collections_of_item,
        })

    enriched.sort(key=lambda it: (it["date"] is None, it["date"] or ""))

    links = build_coauthorship_links(enriched)

    meta = {
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "library": f"groups/{GROUP_ID}",
        "itemCount": len(enriched),
        "geoResolved": resolved_places,
    }

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(
        json.dumps({"items": enriched, "links": links, "meta": meta}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    GEO_CACHE_FILE.write_text(
        json.dumps(geo_cache, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print(f"\nWritten to {OUTPUT_FILE}")
    print(f"  Items: {len(enriched)}")
    print(f"  Places resolved: {resolved_places}/{len(enriched)} ({resolved_places / len(enriched) * 100:.1f}%)")
    print(f"  Co-authorship links: {len(links)}")


if __name__ == "__main__":
    main()
