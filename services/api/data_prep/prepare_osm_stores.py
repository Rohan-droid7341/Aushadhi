# Owner: Vaidik (P3 / Task 4: OSM stores for optimizer and map tests)
"""Save Lucknow OSM pharmacies/hospitals as unverified, OSM-sourced stores.

Raw Overpass JSON is read-only. Nothing is verified: verified=false and
source='osm' so the UI can label these as unconfirmed map data.
"""
import argparse
import json

from common import OUT, RAW, medicine_id, normalize, write_csv

FIELDS = ["store_id", "name", "amenity", "address", "city", "pincode", "phone", "hours",
          "lat", "lng", "source", "verified", "osm_type", "osm_id"]


def coordinates(element):
    if "lat" in element and "lon" in element:
        return element["lat"], element["lon"]
    center = element.get("center") or {}
    return center.get("lat"), center.get("lon")


def build(elements):
    stores = []
    for element in elements:
        tags = element.get("tags") or {}
        lat, lon = coordinates(element)
        if lat is None or lon is None:
            continue
        address = tags.get("addr:full") or " ".join(
            part for part in (tags.get("addr:housenumber"), tags.get("addr:street"),
                              tags.get("addr:suburb"), tags.get("addr:city")) if part)
        stores.append({
            "store_id": medicine_id("osm", f"{element['type']}/{element['id']}"),
            "name": normalize(tags.get("name") or f"Unnamed {tags.get('amenity', 'store')}"),
            "amenity": tags.get("amenity", ""),
            "address": normalize(address),
            "city": normalize(tags.get("addr:city") or "Lucknow"),
            "pincode": tags.get("addr:postcode", ""),
            "phone": tags.get("phone") or tags.get("contact:phone", ""),
            "hours": normalize(tags.get("opening_hours", "")),
            "lat": lat, "lng": lon, "source": "osm", "verified": "false",
            "osm_type": element["type"], "osm_id": element["id"],
        })
    return stores


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", default=RAW / "osm_lucknow_pharmacies.json")
    parser.add_argument("--out", default=OUT / "stores_osm.csv")
    args = parser.parse_args()
    data = json.loads(open(args.raw, encoding="utf-8").read())
    stores = build(data["elements"])
    write_csv(args.out, stores, FIELDS)
    print(json.dumps({"osm_elements": len(data["elements"]), "stores": len(stores),
                      "with_coordinates": len(stores), "out": str(args.out)}, indent=2))


if __name__ == "__main__":
    main()
