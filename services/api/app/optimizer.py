# Owner: Vaidick (P3 / deterministic four-plan optimizer)
from collections import defaultdict
from decimal import Decimal
from itertools import combinations
from .models import Plan, PlanStore, PlanItem


def money(value):
    return float(Decimal(str(value)).quantize(Decimal("0.01")))


def optimize(request, rows, catalog):
    quantities = defaultdict(int)
    for item in request.items:
        quantities[str(item.medicine_id)] += item.qty
    offers = defaultdict(dict)
    for row in rows:
        mid, sid = str(row["medicine_id"]), str(row["store_id"])
        if mid in quantities:
            previous = offers[sid].get(mid)
            if previous is None or row["price"] < previous["price"]:
                offers[sid][mid] = row
    mrps = {str(m["medicine_id"]): Decimal(str(m["mrp"])) for m in catalog}

    def build(kind, stores):
        grouped = defaultdict(list)
        distances = {}
        missing = []
        savings = Decimal("0")
        for mid, qty in quantities.items():
            options = [(sid, offers[sid][mid]) for sid in stores if mid in offers[sid]]
            if not options:
                missing.append(mid)
                continue
            sid, row = min(options, key=lambda pair: (pair[1]["price"], pair[1]["distance_km"], pair[0]))
            grouped[sid].append(PlanItem(medicine_id=mid, price=money(row["price"]), qty=qty))
            distances[sid] = float(row["distance_km"])
            savings += (mrps[mid]-Decimal(str(row["price"]))) * qty
        plan_stores = [PlanStore(store_id=sid, items=items, distance_km=distances[sid],
                                subtotal=money(sum(Decimal(str(i.price))*i.qty for i in items)))
                       for sid, items in sorted(grouped.items())]
        return Plan(plan_id=kind, stores=plan_stores, total=money(sum(s.subtotal for s in plan_stores)),
                    total_distance_km=round(sum(distances.values()), 3),
                    savings_vs_mrp=money(savings), missing=missing)

    ids = sorted(offers)
    cheapest = build("cheapest", ids)
    singles = [build("nearest", [sid]) for sid in ids]
    complete = [plan for plan in singles if not plan.missing]
    plans = [cheapest]
    if complete:
        plans.append(min(complete, key=lambda p: (p.total_distance_km, p.total)))
    balanced = [build("balanced", group) for size in (1, 2) for group in combinations(ids, size)]
    balanced = [p for p in balanced if not p.missing]
    if balanced:
        plans.append(min(balanced, key=lambda p: p.total + request.weights.lam*p.total_distance_km
                         + request.weights.trip_penalty*(len(p.stores)-1)))
    partial = min(singles, key=lambda p: (len(p.missing), p.total_distance_km, p.total)) if singles else build("partial", [])
    plans.append(partial.model_copy(update={"plan_id": "partial"}))
    return plans
