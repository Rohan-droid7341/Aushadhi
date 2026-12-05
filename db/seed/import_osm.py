# Owner: Anjali (P1 / OpenStreetMap store import, ODbL attribution)
"""Import a downloaded Overpass pharmacy JSON export; no marketplace scraping."""
import argparse
import json
import os
from pathlib import Path
import psycopg

parser = argparse.ArgumentParser()
parser.add_argument("file", type=Path)
parser.add_argument("--commit", action="store_true")
args = parser.parse_args()
rows = []
for element in json.loads(args.file.read_text()).get("elements", []):
    tags = element.get("tags", {})
    center = element.get("center", element)
    if tags.get("amenity") != "pharmacy" or not tags.get("name") or "lat" not in center:
        continue
    rows.append((tags["name"], tags.get("addr:street", "Location from OpenStreetMap"),
                 tags.get("addr:postcode", ""), tags.get("phone", ""),
                 center["lon"], center["lat"]))
print(f"{len(rows)} pharmacy locations. Source: OpenStreetMap contributors, ODbL. Verify before marking verified.")
if args.commit:
    with psycopg.connect(os.environ["DATABASE_ADMIN_URL"]) as db:
        with db.cursor() as cursor:
            cursor.executemany("insert into public.stores(name,address,pincode,phone,geog,source) "
                               "values(%s,%s,%s,%s,extensions.st_setsrid(extensions.st_makepoint(%s,%s),4326),'osm')",
                               rows)
