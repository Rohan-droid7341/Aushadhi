# Owner: Vaidik (P3 / Task F: synthetic demo offers and optimizer timing)
"""Task F: generate labelled demo offers (8 items x 50 stores) and time the optimizer.

Every price/quantity here is synthetic and labelled source='demo'. Stores come
from OSM (unverified map locations) when available, otherwise from a fixed
synthetic grid. The optimizer only ever sees these explicit rows.
"""
import argparse
import json
import math
import random
import sys
import time
from pathlib import Path

# Allow running from the repo root, not only from services/api/.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.models import Optimize  # noqa: E402
from app.optimizer import optimize  # noqa: E402

from common import OUT, money, read_csv, write_csv

LUCKNOW = (26.8467, 80.9462)
FIELDS = ["source", "store_id", "medicine_id", "price", "mrp", "qty", "availability", "distance_km"]
PLAN_SCORE = {"lam": 8.0, "trip_penalty": 15.0}


def distance_km(lat, lng, other_lat, other_lng):
    a, b = math.radians(lat), math.radians(other_lat)
    h = (math.sin((b-a)/2)**2
         + math.cos(a)*math.cos(b)*math.sin(math.radians(other_lng-lng)/2)**2)
    return 6371 * 2 * math.asin(min(1, math.sqrt(h)))


def pick_medicines(catalog, count=8):
    chosen, seen = [], set()
    for row in catalog:
        composition = json.loads(row["composition"])
        if (len(composition) != 1 or not row["strength"] or row["is_discontinued"] == "true"
                or row["form"] not in {"tablet", "capsule", "syrup"} or row["salt_key"] in seen):
            continue
        seen.add(row["salt_key"])
        chosen.append(row)
        if len(chosen) == count:
            return chosen
    raise SystemExit(f"Only {len(chosen)} eligible medicines found; need {count}")


def pick_stores(stores_path, count=50, seed=42):
    stores = read_csv(stores_path)
    pharmacies = [s for s in stores if s.get("amenity") == "pharmacy"]
    others = [s for s in stores if s.get("amenity") != "pharmacy"]
    rng = random.Random(seed)
    picked = pharmacies + rng.sample(others, max(0, count - len(pharmacies)))
    if len(picked) < count:
        # Deterministic grid fallback: never pretend real map locations exist.
        return [{"store_id": f"00000000-0000-4000-8000-{index:012d}", "lat": LUCKNOW[0] + 0.001*index,
                 "lng": LUCKNOW[1] + 0.001*index, "source": "demo"} for index in range(count)]
    return picked[:count]


def build_offers(medicines, stores, seed=7):
    rng = random.Random(seed)
    rows = []
    for medicine in medicines:
        for store in stores:
            if rng.random() > 0.75:
                continue
            mrp = float(medicine["mrp"])
            qty = rng.choice([0, 2, 5, 10, 15, 25, 40])
            rows.append({
                "source": "demo", "store_id": store["store_id"],
                "medicine_id": medicine["medicine_id"],
                "price": money(mrp * rng.uniform(0.55, 0.98)),
                "mrp": money(mrp), "qty": qty,
                "availability": "out_of_stock" if qty == 0 else "low" if qty <= 5 else "in_stock",
                "distance_km": round(distance_km(LUCKNOW[0], LUCKNOW[1],
                                                float(store["lat"]), float(store["lng"])), 4),
            })
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", default=OUT / "medicine_normalized.csv")
    parser.add_argument("--stores", default=OUT / "stores_osm.csv")
    parser.add_argument("--offers", default=OUT / "offers_demo.csv")
    parser.add_argument("--plans", default=OUT / "plans_demo.json")
    parser.add_argument("--target-seconds", type=float, default=1.5)
    args = parser.parse_args()

    medicines = pick_medicines(read_csv(args.catalog))
    stores = pick_stores(args.stores)
    offers = build_offers(medicines, stores)
    write_csv(args.offers, offers, FIELDS)

    available = [row for row in offers if row["qty"] > 0]
    request = Optimize(items=[{"medicine_id": m["medicine_id"], "qty": 1} for m in medicines],
                       lat=LUCKNOW[0], lng=LUCKNOW[1], radius_km=100)
    catalog = [{"medicine_id": m["medicine_id"], "mrp": float(m["mrp"])} for m in medicines]
    durations = []
    plans = []
    for _ in range(5):
        started = time.perf_counter()
        plans = optimize(request, available, catalog)
        durations.append(time.perf_counter() - started)
    result = {
        "items": len(medicines), "stores": len(stores), "offer_rows": len(offers),
        "available_rows": len(available),
        "optimizer_seconds": {"min": round(min(durations), 4), "median": round(sorted(durations)[2], 4),
                              "max": round(max(durations), 4)},
        "target_seconds": args.target_seconds,
        "within_target": max(durations) < args.target_seconds,
        "plan_ids": [plan.plan_id for plan in plans],
        "partial_missing": [str(mid) for mid in next(p for p in plans if p.plan_id == "partial").missing],
    }
    args.plans.write_text(json.dumps({"_owner": "Vaidik (P3 / synthetic demo offers)",
                                      "timing": result, "weights": PLAN_SCORE,
                                      "plans": [plan.model_dump(mode="json") for plan in plans]}, indent=2))
    print(json.dumps(result, indent=2))
    if not result["within_target"]:
        raise SystemExit("Optimizer exceeded the 1.5 s target")


if __name__ == "__main__":
    main()
