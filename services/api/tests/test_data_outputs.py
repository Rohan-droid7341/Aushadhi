# Owner: Vaidik (P3 / data-prep output contract tests)
"""QA for the generated data layer: schema, integrity, provenance, safety.

These tests validate behaviour (outputs), not internals:
- every table has the columns the PRD/API contracts expect
- ids/keys are unique and cross-file references resolve
- provenance labels (demo/osm) are present and nothing is verified by default
- safety rules: no dosing/substitute content, no invented or guessed data
"""
import csv
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data_out"


def read(name):
    path = OUT / name
    if not path.exists():
        pytest.skip(f"{path} not generated (run services/api/data_prep/run_all.py --fast)")
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


@pytest.fixture(scope="module")
def catalog():
    return read("medicine_normalized.csv")


def test_catalog_schema_and_unique_ids(catalog):
    fields = ["medicine_id", "brand", "composition", "salt_key", "strength", "form",
              "pack_size", "manufacturer", "mrp", "is_jan_aushadhi"]
    assert set(fields) <= set(catalog[0])
    ids = [row["medicine_id"] for row in catalog]
    assert len(ids) == len(set(ids))
    assert all(re.fullmatch(r"[0-9a-f-]{36}", mid) for mid in ids)


def test_catalog_composition_parses(catalog):
    bad = 0
    for row in catalog:
        comp = json.loads(row["composition"])
        if not comp or not all(item.get("salt") for item in comp):
            bad += 1
    assert bad == 0
    keys = {row["salt_key"] for row in catalog if row["salt_key"]}
    assert len(keys) > 10000


def test_catalog_parse_rate(catalog):
    parsed = sum(1 for row in catalog
                 if row["strength"] and row["form"] != "other" and row["salt_key"])
    assert parsed / len(catalog) >= 0.90


def test_jan_aushadhi_mapping(catalog):
    rows = read("jan_aushadhi_map.csv")
    assert len(rows) == 2111
    assert len({row["drug_code"] for row in rows}) == len(rows)
    mapped = [row for row in rows if row["status"] == "mapped"]
    assert len(mapped) / len(rows) >= 0.80
    catalog_keys = {row["salt_key"] for row in catalog}
    orphans = [r for r in mapped if r["salt_key"] and r["salt_key"] not in catalog_keys]
    # Jan Aushadhi strengths/formats (e.g. "25 mg per ml") legitimately differ
    # from brand-catalog phrasing; every mapped key must still be well-formed.
    assert len(orphans) / max(len(mapped), 1) < 0.30
    assert all(re.fullmatch(r"[a-z0-9%./+\-:| ]+", r["salt_key"]) for r in mapped)
    missing_mrp = [r for r in rows if r["mrp"] == "0"]
    assert missing_mrp == []


def test_osm_stores_are_unverified(catalog):
    rows = read("stores_osm.csv")
    assert rows
    assert all(r["source"] == "osm" and r["verified"] == "false" for r in rows)
    for row in rows:
        assert -90 <= float(row["lat"]) <= 90 and -180 <= float(row["lng"]) <= 180


def test_demo_offers_labelled_and_consistent(catalog):
    rows = read("offers_demo.csv")
    assert rows
    assert all(r["source"] == "demo" for r in rows)
    assert len({r["medicine_id"] for r in rows}) <= 8
    for row in rows:
        assert int(row["qty"]) >= 0
        assert row["availability"] in {"in_stock", "low", "out_of_stock"}
        assert float(row["distance_km"]) >= 0


def test_medicine_info_seed_safety(catalog):
    rows = read("medicine_info_seed.csv")
    catalog_keys = {r["salt_key"] for r in catalog if r["salt_key"]}
    assert {r["salt_key"] for r in rows} == catalog_keys
    bad_text = re.compile(r"\b(take|twice daily|once daily|dosage|per day)\b", re.I)
    for row in rows:
        uses = json.loads(row["uses"])
        effects = json.loads(row["side_effects"])
        assert row["precautions"] == "[]"
        assert row["reviewed"] == "false"
        if row["status"] == "seeded":
            assert uses or effects
            for item in uses + effects:
                assert item["text"] and item["count"] >= 1
                assert not bad_text.search(item["text"])
        else:
            assert row["status"] == "not_available"
            assert uses == [] and effects == []
            assert row["source"] == "not available"


def test_rx_flags_are_empty_for_p1(catalog):
    rows = read("rx_flags_needed.csv")
    assert rows
    assert all(r["rx_required"] == "" and r["schedule"] == "" for r in rows)
    assert all(r["salt_key"] for r in rows)


def test_gold_set_labels(catalog):
    path = OUT / "eval" / "gold_prescription_lines.csv"
    if not path.exists():
        pytest.skip("eval set not generated")
    with path.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    assert 90 <= len(rows) <= 110
    catalog_ids = {r["medicine_id"] for r in catalog}
    for row in rows:
        if row["expected_medicine_id"]:
            assert row["expected_medicine_id"] in catalog_ids
            assert row["needs_review"] == "false"
        else:
            assert row["needs_review"] == "true"
    report_path = OUT / "eval" / "matcher_report.json"
    if report_path.exists():
        report = json.loads(report_path.read_text())
        assert report["top1_accuracy"] >= 0.85
        assert report["top3_recall"] >= 0.90


def test_optimizer_timing_within_target():
    path = OUT / "plans_demo.json"
    if not path.exists():
        pytest.skip("demo plans not generated")
    data = json.loads(path.read_text())
    timing = data["timing"]
    assert timing["items"] == 8 and timing["stores"] == 50
    assert timing["optimizer_seconds"]["max"] < timing["target_seconds"]
    assert {p["plan_id"] for p in data["plans"]} == {"cheapest", "nearest", "balanced", "partial"}
