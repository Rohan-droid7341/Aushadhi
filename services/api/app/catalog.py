"""Search the bundled reference catalog independently of pharmacy inventory."""
import csv
import json
import re
import sqlite3
from pathlib import Path
from threading import Lock

from .models import CatalogMedicine

CATALOG_PATH = Path(__file__).resolve().parents[1] / "data_out" / "medicine_normalized.csv"
_lock = Lock()
_index: sqlite3.Connection | None = None
_ingredient_spellings = {"amoxycillin": "amoxicillin", "acetaminophen": "paracetamol"}


def _search_terms(text: str) -> list[str]:
    return [
        _ingredient_spellings.get(term, term)
        for term in re.findall(r"[^\W_]+", text.lower())
    ]


def _rows(path: Path):
    with path.open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source):
            brand = row["brand"].strip()
            if not brand or row["is_discontinued"].strip().lower() == "true":
                continue
            composition = json.loads(row["composition"])
            yield (
                row["medicine_id"],
                brand,
                " ".join(term for item in composition for term in _search_terms(item["salt"])),
                row["manufacturer"],
                row["strength"],
                row["form"],
                row["pack_size"],
                row["composition"],
                row["mrp"] or None,
            )


def _build_index(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute("""
                CREATE VIRTUAL TABLE medicines USING fts5(
                    medicine_id UNINDEXED, brand, ingredients, manufacturer,
                    strength, form, pack_size UNINDEXED, composition UNINDEXED,
                    mrp UNINDEXED, tokenize='unicode61'
                )
            """)
            db.executemany("INSERT INTO medicines VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", _rows(path))
    except Exception:
        db.close()
        raise
    return db


def search(query: str, limit: int) -> list[CatalogMedicine]:
    global _index
    terms = _search_terms(query)
    if sum(map(len, terms)) < 2:
        return []
    # The FTS expression contains only token text, never operators from the caller.
    expression = " AND ".join(f'"{term}"*' for term in terms)
    with _lock:
        if _index is None:
            _index = _build_index(CATALOG_PATH)
        rows = _index.execute(
            """
            SELECT medicine_id, brand, manufacturer, strength, form, pack_size, composition, mrp
            FROM medicines
            WHERE medicines MATCH ?
            AND rank MATCH 'bm25(0, 10, 5, 2, 2, 1)'
            ORDER BY rank
            LIMIT ?
            """,
            (expression, limit),
        ).fetchall()
    return [
        CatalogMedicine(
            medicine_id=row["medicine_id"],
            brand=row["brand"],
            manufacturer=row["manufacturer"],
            strength=row["strength"],
            form=row["form"],
            pack_size=row["pack_size"],
            composition=json.loads(row["composition"]),
            mrp=row["mrp"],
        )
        for row in rows
    ]
