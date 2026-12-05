# Owner: Vaidik (P3 / Task E: Rx flags that must come from P1)
"""Task E: list salt_keys whose rx_required/schedule must be supplied by P1.

No dataset in this pipeline provides prescription status, so this script does
NOT guess. It emits one row per salt_key with empty flags and a reason, as a
work list for P1 (catalog owner).
"""
import argparse
import json

from common import OUT, read_csv, write_csv

FIELDS = ["salt_key", "rx_required", "schedule", "reason"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", default=OUT / "medicine_normalized.csv")
    parser.add_argument("--jan-aushadhi", default=OUT / "jan_aushadhi_map.csv")
    parser.add_argument("--out", default=OUT / "rx_flags_needed.csv")
    args = parser.parse_args()

    keys = set()
    for row in read_csv(args.catalog):
        if row["salt_key"]:
            keys.add(row["salt_key"])
    for row in read_csv(args.jan_aushadhi):
        if row["salt_key"]:
            keys.add(row["salt_key"])

    rows = [{"salt_key": key, "rx_required": "", "schedule": "",
             "reason": "no dataset provides Rx status; P1 must set rx_required/schedule"}
            for key in sorted(keys)]
    write_csv(args.out, rows, FIELDS)
    print(json.dumps({"salt_keys": len(rows), "guessed": 0, "out": str(args.out)}, indent=2))


if __name__ == "__main__":
    main()
