# Owner: Anjali (P1 / migration ordering)
"""Assemble owner-managed migrations into the Supabase CLI directory."""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
target = ROOT / "supabase/migrations"
target.mkdir(exist_ok=True)
sources = sorted((ROOT / "db/migrations").glob("*/*.sql"), key=lambda p: p.name)
for source in sources:
    shutil.copyfile(source, target / source.name)
print(f"Prepared {len(sources)} migrations")
