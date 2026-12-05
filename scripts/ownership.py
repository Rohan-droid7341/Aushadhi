# Owner: Shared — Anjali (P1 / generated-file ownership metadata)
"""Restore ownership metadata for tool-managed files without invalid JSON/comments."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for app, owner in (("customer", "Rohan (P2 / customer application)"), ("shop", "Vinayak (P4 / shop portal)")):
    file = ROOT / "apps" / app / "next-env.d.ts"
    if file.exists():
        text = file.read_text()
        if not text.startswith("// Owner:"):
            file.write_text(f"// Owner: {owner}\n" + text)
lock = ROOT / "package-lock.json"
if lock.exists():
    data = json.loads(lock.read_text())
    data.pop("_owner", None)
    lock.write_text(json.dumps({"_owner": "Shared — Anjali (P1 / dependency lock)", **data}, indent=2) + "\n")
